-- =========================================================
-- MAVÉLIR — Migração 14: Gastos & Orçamentos (só o admin vê)
--  * fornecedores: lista de fornecedores (roupas, sapatos, makes, acessórios…),
--    com Instagram, contatos, situação e data da próxima compra.
--  * gastos: gastos do mês e orçamentos (com itens, prints e data de compra).
--  * custos_fixos: plataformas e contas que se repetem todo mês.
--  * bucket "financeiro" (PRIVADO): prints e comprovantes.
-- =========================================================

create table if not exists public.fornecedores (
  id             bigint generated always as identity primary key,
  nome           text not null check (char_length(nome) between 1 and 120),
  instagram      text,
  tipo           text not null default 'roupas'
                 check (tipo in ('roupas','sapatos','acessorios','maquiagem','embalagens','servicos','outros')),
  estilo         text,
  whatsapp       text,
  whatsapp2      text,
  site           text,
  produtos       text,
  situacao       text not null default 'avaliar' check (situacao in ('escolhido','avaliar','dispensado')),
  proxima_compra date,
  observacoes    text,
  origem         text,
  criado_em      timestamptz not null default now()
);
create unique index if not exists fornecedores_instagram_unico
  on public.fornecedores (lower(instagram)) where instagram is not null;

create table if not exists public.custos_fixos (
  id             bigint generated always as identity primary key,
  nome           text not null check (char_length(nome) between 1 and 120),
  categoria      text not null default 'plataforma',
  valor          numeric(10,2) not null default 0 check (valor >= 0),
  dia_vencimento smallint check (dia_vencimento between 1 and 31),
  ativo          boolean not null default true,
  observacoes    text,
  criado_em      timestamptz not null default now()
);

create table if not exists public.gastos (
  id             bigint generated always as identity primary key,
  tipo           text not null default 'gasto' check (tipo in ('gasto','orcamento')),
  titulo         text not null check (char_length(titulo) between 1 and 160),
  categoria      text not null default 'mercadoria'
                 check (categoria in ('mercadoria','plataforma','frete_embalagem','marketing','taxas','outros')),
  fornecedor_id  bigint references public.fornecedores(id) on delete set null,
  quantidade     numeric(10,2) not null default 1 check (quantidade > 0),
  valor          numeric(10,2) not null default 0 check (valor >= 0),   -- valor total
  itens          jsonb not null default '[]'::jsonb,                    -- [{nome, qtd, unitario}]
  status         text not null default 'pago'
                 check (status in ('pago','a_pagar','pendente','analise','aprovado','recusado','convertido')),
  data           date not null default (now() at time zone 'America/Sao_Paulo')::date,
  data_compra    date,                                                  -- orçamento: quando comprar
  imagens        jsonb not null default '[]'::jsonb,                    -- caminhos no bucket financeiro
  observacoes    text,
  custo_fixo_id  bigint references public.custos_fixos(id) on delete set null,
  origem_id      bigint references public.gastos(id) on delete set null, -- gasto criado a partir do orçamento
  criado_em      timestamptz not null default now()
);
create index if not exists gastos_data_idx on public.gastos (data);
create index if not exists gastos_fornecedor_idx on public.gastos (fornecedor_id);

alter table public.fornecedores enable row level security;
alter table public.custos_fixos enable row level security;
alter table public.gastos enable row level security;

drop policy if exists "admin cuida dos fornecedores" on public.fornecedores;
create policy "admin cuida dos fornecedores" on public.fornecedores
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists "admin cuida dos custos fixos" on public.custos_fixos;
create policy "admin cuida dos custos fixos" on public.custos_fixos
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists "admin cuida dos gastos" on public.gastos;
create policy "admin cuida dos gastos" on public.gastos
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

revoke all on public.fornecedores, public.custos_fixos, public.gastos from anon;
grant select, insert, update, delete on public.fornecedores, public.custos_fixos, public.gastos to authenticated;

-- Prints e comprovantes: bucket privado (só o admin abre, por link temporário)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('financeiro', 'financeiro', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admin ve arquivos financeiros" on storage.objects;
create policy "admin ve arquivos financeiros" on storage.objects
  for select to authenticated using (bucket_id = 'financeiro' and public.eh_admin());
drop policy if exists "admin envia arquivos financeiros" on storage.objects;
create policy "admin envia arquivos financeiros" on storage.objects
  for insert to authenticated with check (bucket_id = 'financeiro' and public.eh_admin());
drop policy if exists "admin apaga arquivos financeiros" on storage.objects;
create policy "admin apaga arquivos financeiros" on storage.objects
  for delete to authenticated using (bucket_id = 'financeiro' and public.eh_admin());
