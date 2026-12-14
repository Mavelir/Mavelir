-- =========================================================
-- MAVÉLIR — Migração 9: dados internos do produto (para o Bling / nota fiscal)
-- Ficam numa tabela separada que SÓ o admin lê e altera: nada disso aparece no site.
-- =========================================================
create table if not exists public.produtos_internos (
  produto_id     bigint primary key references public.produtos(id) on delete cascade,
  sku            text unique,
  ncm            text check (ncm is null or ncm ~ '^[0-9]{8}$'),
  cest           text,
  tecido         text,          -- malha / plano
  material       text,          -- algodao / sintetico / artificial / seda / la / outro
  composicao     text,          -- ex.: 95% viscose, 5% elastano
  peso_g         integer check (peso_g is null or peso_g >= 0),
  altura_cm      numeric(6,1),
  largura_cm     numeric(6,1),
  comprimento_cm numeric(6,1),
  gtin           text,
  origem         smallint not null default 0,   -- 0 = nacional
  unidade        text not null default 'UN',
  custo          numeric(10,2),
  observacoes    text,
  atualizado_em  timestamptz not null default now()
);

alter table public.produtos_internos enable row level security;

drop policy if exists "admin gerencia dados internos" on public.produtos_internos;
create policy "admin gerencia dados internos" on public.produtos_internos
  for all using (public.eh_admin()) with check (public.eh_admin());

revoke all on public.produtos_internos from anon;
grant select, insert, update, delete on public.produtos_internos to authenticated;
