-- =========================================================
-- MAVÉLIR — Migração 6: produtos completos (gerenciados pelo painel)
-- - Descrição, medidas, categoria, cores, fotos, tamanhos e estoque
-- - Novo produto ganha número (id) sozinho
-- - Estoque baixa sozinho quando o pedido vira "pago"
--   e volta se um pedido pago for cancelado
-- - Pasta pública "produtos" para as fotos (só o admin envia)
-- =========================================================

-- ---------- Novos campos ----------
alter table public.produtos
  add column if not exists preco_antigo numeric(10, 2),
  add column if not exists grupo text not null default 'roupas',
  add column if not exists categoria text not null default 'vestidos',
  add column if not exists descricao text not null default '',
  add column if not exists medidas text not null default '',
  add column if not exists tamanhos text[] not null default '{}',
  add column if not exists estoque jsonb not null default '{}'::jsonb,   -- {"P": 3, "M": 0}
  add column if not exists cores jsonb not null default '[]'::jsonb,     -- [{"nome": "Vinho", "hex": "#641f35"}]
  add column if not exists imagens text[] not null default '{}',
  add column if not exists tom text not null default '#d7b99f',
  add column if not exists novo boolean not null default false,
  add column if not exists ordem integer not null default 100,
  add column if not exists criado_em timestamptz not null default now();

alter table public.produtos drop constraint if exists produtos_grupo_check;
alter table public.produtos add constraint produtos_grupo_check check (grupo in ('roupas', 'acessorios'));

-- ---------- Número automático para produtos novos ----------
create sequence if not exists public.produtos_id_seq owned by public.produtos.id;
select setval('public.produtos_id_seq', greatest((select coalesce(max(id), 0) from public.produtos), 100));
alter table public.produtos alter column id set default nextval('public.produtos_id_seq');
grant usage, select on sequence public.produtos_id_seq to authenticated;

-- ---------- Atualiza o "atualizado_em" sozinho ----------
create or replace function public.produto_atualizado()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists ao_atualizar_produto on public.produtos;
create trigger ao_atualizar_produto before update on public.produtos
  for each row execute function public.produto_atualizado();

-- ---------- Estoque: baixa quando paga, devolve quando cancela ----------
create or replace function public.mexer_estoque(p_pedido bigint, p_sinal integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  i record;
begin
  for i in select produto_id, tamanho, quantidade from public.itens_pedido where pedido_id = p_pedido loop
    update public.produtos
       set estoque = jsonb_set(
             estoque,
             array[coalesce(i.tamanho, '')],
             to_jsonb(greatest(coalesce((estoque ->> coalesce(i.tamanho, ''))::int, 0) + p_sinal * i.quantidade, 0))
           )
     where id = i.produto_id
       and estoque ? coalesce(i.tamanho, '');
  end loop;
end $$;
revoke all on function public.mexer_estoque(bigint, integer) from public, anon, authenticated;

create or replace function public.estoque_do_pedido()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pagos text[] := array['pago', 'preparando', 'enviado', 'entregue'];
  era_pago boolean := old.status = any(pagos);
  ficou_pago boolean := new.status = any(pagos);
begin
  if new.status is distinct from old.status then
    if ficou_pago and not era_pago then
      perform public.mexer_estoque(new.id, -1);   -- vendeu: tira do estoque
    elsif era_pago and new.status = 'cancelado' then
      perform public.mexer_estoque(new.id, 1);    -- cancelou depois de pago: devolve
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ao_pagar_mexe_estoque on public.pedidos;
create trigger ao_pagar_mexe_estoque after update on public.pedidos
  for each row execute function public.estoque_do_pedido();

-- ---------- Pasta de fotos dos produtos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "admin envia fotos de produtos" on storage.objects;
create policy "admin envia fotos de produtos" on storage.objects
  for insert to authenticated with check (bucket_id = 'produtos' and public.eh_admin());
drop policy if exists "admin altera fotos de produtos" on storage.objects;
create policy "admin altera fotos de produtos" on storage.objects
  for update to authenticated using (bucket_id = 'produtos' and public.eh_admin());
drop policy if exists "admin apaga fotos de produtos" on storage.objects;
create policy "admin apaga fotos de produtos" on storage.objects
  for delete to authenticated using (bucket_id = 'produtos' and public.eh_admin());

-- ---------- Preenche os produtos que já existiam (os do js/produtos.js) ----------
-- Estoque inicial: 10 de cada tamanho (ajuste no painel).
insert into public.produtos (id, nome, preco, preco_antigo, grupo, categoria, tamanhos, estoque, tom, novo, descricao, ordem, ativo) values
  (1,  'Vestido Midi Lírio', 289.90, null, 'roupas', 'vestidos', '{PP,P,M,G,GG}', '{"PP":10,"P":10,"M":10,"G":10,"GG":10}', '#c9a99a', true,  'Vestido midi em viscose fluida, com decote V e amarração na cintura. Leve e elegante para o dia a dia ou ocasiões especiais.', 1, true),
  (2,  'Vestido Longo Aurora', 349.90, null, 'roupas', 'vestidos', '{P,M,G}', '{"P":10,"M":10,"G":10}', '#b98f86', true,  'Vestido longo com alças finas e fenda lateral. Tecido acetinado com caimento impecável.', 2, true),
  (3,  'Blusa de Seda Camélia', 159.90, null, 'roupas', 'blusas', '{PP,P,M,G}', '{"PP":10,"P":10,"M":10,"G":10}', '#d8c2b0', false, 'Blusa com toque de seda e mangas bufantes. Combina com alfaiataria e jeans.', 3, true),
  (4,  'Camisa de Linho Areia', 179.90, 219.90, 'roupas', 'blusas', '{P,M,G,GG}', '{"P":10,"M":10,"G":10,"GG":10}', '#cdbba4', false, 'Camisa oversized em linho natural, fresca e versátil. Perfeita para dias quentes.', 4, true),
  (5,  'Calça Pantalona Verona', 219.90, null, 'roupas', 'calcas-saias', '{36,38,40,42,44}', '{"36":10,"38":10,"40":10,"42":10,"44":10}', '#a8968a', false, 'Pantalona de cintura alta em alfaiataria leve. Alonga a silhueta com muito conforto.', 5, true),
  (6,  'Saia Midi Plissada Rosé', 189.90, null, 'roupas', 'calcas-saias', '{P,M,G}', '{"P":10,"M":10,"G":10}', '#cfa3a3', true,  'Saia plissada com movimento delicado e cós elástico. Feminina e atemporal.', 6, true),
  (7,  'Conjunto Alfaiataria Noir', 399.90, 469.90, 'roupas', 'conjuntos', '{P,M,G}', '{"P":10,"M":10,"G":10}', '#6f6460', false, 'Blazer e calça reta em alfaiataria preta. Sofisticação para o trabalho e para a noite.', 7, true),
  (8,  'Body Canelado Essencial', 99.90, null, 'roupas', 'blusas', '{P,M,G}', '{"P":10,"M":10,"G":10}', '#e0cfc0', false, 'Body canelado de manga longa, básico indispensável para compor looks.', 8, true),
  (9,  'Bolsa Tiracolo Siena', 259.90, null, 'acessorios', 'bolsas', '{Único}', '{"Único":10}', '#a97c5f', true,  'Bolsa estruturada com alça regulável e fecho dourado. Cabe o essencial com estilo.', 9, true),
  (10, 'Brinco Argola Dourada', 79.90, null, 'acessorios', 'bijuterias', '{Único}', '{"Único":10}', '#c8a96e', false, 'Argolas médias banhadas a ouro 18k. Leves e confortáveis para usar o dia todo.', 10, true),
  (11, 'Colar de Pérolas Delicado', 119.90, null, 'acessorios', 'bijuterias', '{Único}', '{"Único":10}', '#ddd0c2', false, 'Colar com pérolas sintéticas e fecho dourado. O toque clássico que eleva qualquer look.', 11, true),
  (12, 'Lenço de Seda Estampado', 89.90, 109.90, 'acessorios', 'complementos', '{Único}', '{"Único":10}', '#c79a8c', false, 'Lenço em toque de seda com estampa exclusiva. Use no pescoço, no cabelo ou na bolsa.', 12, true),
  (13, 'Óculos de Sol Riviera', 149.90, null, 'acessorios', 'complementos', '{Único}', '{"Único":10}', '#8d776b', false, 'Óculos com armação gatinho e proteção UV400. Charme retrô para dias de sol.', 13, true),
  (14, 'Cinto de Couro Fivela Dourada', 109.90, null, 'acessorios', 'complementos', '{P,M,G}', '{"P":10,"M":10,"G":10}', '#7d5a45', false, 'Cinto em couro legítimo com fivela dourada minimalista.', 14, true),
  (99, 'Peça teste (R$ 1)', 1.00, null, 'acessorios', 'complementos', '{Único}', '{"Único":100}', '#d7b99f', true, 'Produto apenas para testar o pagamento online. Não é enviado.', 99, true)
on conflict (id) do update set
  preco_antigo = excluded.preco_antigo, grupo = excluded.grupo, categoria = excluded.categoria,
  tamanhos = excluded.tamanhos, estoque = excluded.estoque, tom = excluded.tom, novo = excluded.novo,
  descricao = excluded.descricao, ordem = excluded.ordem
where public.produtos.tamanhos = '{}';   -- só preenche quem ainda não foi editado no painel
