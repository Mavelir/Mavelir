-- =========================================================
-- MAVÉLIR — Banco de dados (Supabase)
-- Como usar: no painel do Supabase, abra "SQL Editor",
-- cole TODO este arquivo e clique em "Run". Rode uma vez só.
-- =========================================================

-- ---------- Clientes (perfil de cada conta) ----------
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text,
  email text,
  telefone text,
  data_nascimento date,
  aceita_promocoes boolean not null default false,
  cep text,
  rua text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  estado text,
  criado_em timestamptz not null default now()
);

-- ---------- Administradoras (quem pode ver o painel) ----------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

-- Diz se a pessoa logada é administradora
create or replace function public.eh_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Cria o perfil automaticamente quando uma cliente se cadastra
create or replace function public.novo_perfil()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email, telefone, aceita_promocoes)
  values (
    new.id,
    new.raw_user_meta_data ->> 'nome',
    new.email,
    new.raw_user_meta_data ->> 'telefone',
    coalesce((new.raw_user_meta_data ->> 'aceita_promocoes')::boolean, false)
  );
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.novo_perfil();

-- ---------- Produtos (preços oficiais, usados na cobrança) ----------
create table public.produtos (
  id integer primary key,
  nome text not null,
  preco numeric(10, 2) not null check (preco > 0),
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now()
);

-- ---------- Pedidos ----------
create table public.pedidos (
  id bigint generated always as identity primary key,
  codigo text not null unique default ('MAV-' || upper(substr(md5(random()::text), 1, 7))),
  cliente_id uuid references public.perfis (id) on delete set null,
  nome_cliente text,
  email text,
  telefone text,
  endereco jsonb,
  canal text not null default 'site' check (canal in ('site', 'whatsapp')),
  status text not null default 'aguardando_pagamento'
    check (status in ('aguardando_pagamento', 'pago', 'enviado', 'entregue', 'cancelado')),
  subtotal numeric(10, 2) not null default 0,
  frete numeric(10, 2) not null default 0,
  total numeric(10, 2) not null default 0,
  forma_pagamento text,
  parcelas integer,
  valor_pago numeric(10, 2),
  pago_em timestamptz,
  pagamento_id text,          -- id do pagamento no Mercado Pago
  pix_copia_cola text,        -- código Pix enquanto espera o pagamento
  pix_qr_base64 text,
  pix_expira timestamptz,
  link_pagamento text,        -- (antigo, InfinitePay)
  recibo_url text,
  transacao_nsu text,         -- (antigo, InfinitePay)
  invoice_slug text,          -- (antigo, InfinitePay)
  observacoes text,
  criado_em timestamptz not null default now()
);
create index pedidos_cliente_idx on public.pedidos (cliente_id);
create index pedidos_status_idx on public.pedidos (status);

create table public.itens_pedido (
  id bigint generated always as identity primary key,
  pedido_id bigint not null references public.pedidos (id) on delete cascade,
  produto_id integer,
  nome text not null,
  tamanho text,
  quantidade integer not null check (quantidade > 0),
  preco_unitario numeric(10, 2) not null
);
create index itens_pedido_pedido_idx on public.itens_pedido (pedido_id);

-- ---------- Resumo das clientes (para o painel) ----------
create view public.resumo_clientes
with (security_invoker = true) as
select
  p.*,
  count(pe.id) filter (where pe.status in ('pago', 'enviado', 'entregue')) as compras,
  coalesce(sum(pe.total) filter (where pe.status in ('pago', 'enviado', 'entregue')), 0) as total_gasto,
  max(pe.criado_em) filter (where pe.status in ('pago', 'enviado', 'entregue')) as ultima_compra
from public.perfis p
left join public.pedidos pe on pe.cliente_id = p.id
group by p.id;

-- =========================================================
-- Segurança: cada cliente vê só os próprios dados;
-- administradoras veem tudo.
-- =========================================================
alter table public.perfis enable row level security;
alter table public.admins enable row level security;
alter table public.produtos enable row level security;
alter table public.pedidos enable row level security;
alter table public.itens_pedido enable row level security;

create policy "ver perfil" on public.perfis
  for select using (id = auth.uid() or public.eh_admin());
create policy "editar perfil" on public.perfis
  for update using (id = auth.uid() or public.eh_admin())
  with check (id = auth.uid() or public.eh_admin());

create policy "ver produtos" on public.produtos
  for select using (true);
create policy "admin gerencia produtos" on public.produtos
  for all using (public.eh_admin()) with check (public.eh_admin());

-- Pedidos são criados só pelo servidor (função "pagamentos"),
-- com os preços oficiais. Clientes só podem ler os seus.
create policy "ver pedidos" on public.pedidos
  for select using (cliente_id = auth.uid() or public.eh_admin());
create policy "admin atualiza pedidos" on public.pedidos
  for update using (public.eh_admin()) with check (public.eh_admin());

create policy "ver itens" on public.itens_pedido
  for select using (
    exists (
      select 1 from public.pedidos p
      where p.id = pedido_id and (p.cliente_id = auth.uid() or public.eh_admin())
    )
  );

-- A tabela "admins" não tem regras de acesso: só dá para
-- mexer nela pelo SQL Editor (assim ninguém se promove sozinho).

grant execute on function public.eh_admin() to anon, authenticated;
grant select on public.produtos to anon, authenticated;
grant insert, update, delete on public.produtos to authenticated;
grant select, update on public.perfis to authenticated;
grant select, update on public.pedidos to authenticated;
grant select on public.itens_pedido to authenticated;
grant select on public.resumo_clientes to authenticated;

-- A função de pagamento (servidor) usa a chave secreta (papel service_role)
-- e precisa ler e gravar perfis, produtos e pedidos.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.perfis, public.admins, public.produtos, public.pedidos, public.itens_pedido to service_role;
grant select on public.resumo_clientes to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =========================================================
-- Produtos iniciais (os mesmos de js/produtos.js).
-- Depois, use o botão "Sincronizar produtos" no painel
-- sempre que mudar preços no site.
-- =========================================================
insert into public.produtos (id, nome, preco) values
  (1, 'Vestido Midi Lírio', 289.90),
  (2, 'Vestido Longo Aurora', 349.90),
  (3, 'Blusa de Seda Camélia', 159.90),
  (4, 'Camisa de Linho Areia', 179.90),
  (5, 'Calça Pantalona Verona', 219.90),
  (6, 'Saia Midi Plissada Rosé', 189.90),
  (7, 'Conjunto Alfaiataria Noir', 399.90),
  (8, 'Body Canelado Essencial', 99.90),
  (9, 'Bolsa Tiracolo Siena', 259.90),
  (10, 'Brinco Argola Dourada', 79.90),
  (11, 'Colar de Pérolas Delicado', 119.90),
  (12, 'Lenço de Seda Estampado', 89.90),
  (13, 'Óculos de Sol Riviera', 149.90),
  (14, 'Cinto de Couro Fivela Dourada', 109.90);
