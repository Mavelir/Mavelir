-- =========================================================
-- MAVÉLIR — Migração 13: configurações da loja editáveis no painel
--  * loja_config: vitrine (banner, barra de avisos, menu, destaques),
--    frete, pagamento, contato e modo manutenção. Todos leem; só o admin altera.
--  * paginas: textos de Nossa história, Trocas, Guia de medidas e Perguntas frequentes.
--  * pedidos: forma de entrega e desconto do Pix.
--  * cupons: opção de frete grátis.
-- Nenhuma chave secreta fica aqui: o token do Mercado Pago continua só nos Secrets.
-- =========================================================

create table if not exists public.loja_config (
  id            smallint primary key default 1 check (id = 1),
  dados         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
insert into public.loja_config (id) values (1) on conflict (id) do nothing;

alter table public.loja_config enable row level security;
drop policy if exists "todos leem a configuracao da loja" on public.loja_config;
create policy "todos leem a configuracao da loja" on public.loja_config for select using (true);
drop policy if exists "admin altera a configuracao da loja" on public.loja_config;
create policy "admin altera a configuracao da loja" on public.loja_config
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select on public.loja_config to anon, authenticated;
grant insert, update on public.loja_config to authenticated;

create table if not exists public.paginas (
  slug          text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  titulo        text not null,
  conteudo      text not null default '',
  atualizado_em timestamptz not null default now()
);
alter table public.paginas enable row level security;
drop policy if exists "todos leem as paginas" on public.paginas;
create policy "todos leem as paginas" on public.paginas for select using (true);
drop policy if exists "admin altera as paginas" on public.paginas;
create policy "admin altera as paginas" on public.paginas
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select on public.paginas to anon, authenticated;
grant insert, update, delete on public.paginas to authenticated;

insert into public.paginas (slug, titulo, conteudo) values
('nossa-historia', 'Feita para mulheres reais',
'A MAVÉLIR nasceu do desejo de unir sofisticação e praticidade. Selecionamos cada peça com atenção ao tecido, ao caimento e aos detalhes, para que você se sinta bem em qualquer ocasião.

- **Tecidos selecionados** com toque macio e durabilidade
- **Atendimento personalizado** pelo WhatsApp
- **Envio para todo o Brasil** com embalagem especial'),
('trocas', 'Trocas e devoluções',
'## Primeira troca grátis
Você tem até 30 dias, a partir do recebimento, para pedir a troca. A primeira troca é por nossa conta.

## Como pedir
- Fale com a gente pelo WhatsApp com o número do pedido
- A peça precisa estar sem uso, com etiqueta e na embalagem original

## Devolução
Se preferir devolver, avise em até 7 dias após o recebimento e devolvemos o valor pago.'),
('guia-medidas', 'Guia de medidas',
'Meça com uma fita métrica, sem apertar.

- **Busto:** na parte mais cheia do busto
- **Cintura:** na parte mais fina do tronco
- **Quadril:** na parte mais larga do quadril

Ficou em dúvida entre dois tamanhos? Fale com a gente pelo WhatsApp que ajudamos você a escolher.'),
('faq', 'Perguntas frequentes',
'## Qual o prazo de envio?
Enviamos em até 2 dias úteis após a confirmação do pagamento.

## Quais as formas de pagamento?
Pix e cartão de crédito, em até 3x sem juros.

## Posso trocar se não servir?
Sim! A primeira troca é grátis em até 30 dias.')
on conflict (slug) do nothing;

alter table public.pedidos add column if not exists entrega text;
alter table public.pedidos add column if not exists desconto_pix numeric(10,2) not null default 0;
alter table public.cupons add column if not exists frete_gratis boolean not null default false;
