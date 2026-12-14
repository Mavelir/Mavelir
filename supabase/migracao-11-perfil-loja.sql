-- =========================================================
-- MAVÉLIR — Migração 11: perfil da loja (dados da empresa)
-- Uma linha só, visível e editável apenas pelo admin.
-- =========================================================

create table if not exists public.loja_perfil (
  id                 smallint primary key default 1 check (id = 1),
  nome_fantasia      text default 'MAVÉLIR',
  razao_social       text,
  cnpj               text,
  inscricao_estadual text,
  responsavel        text,
  email              text,
  telefone           text,
  whatsapp           text,
  instagram          text,
  site               text,
  cep                text,
  endereco           text,
  numero             text,
  complemento        text,
  bairro             text,
  cidade             text,
  uf                 text check (uf is null or uf ~ '^[A-Z]{2}$'),
  horario            text,
  sobre              text,
  atualizado_em      timestamptz not null default now()
);

insert into public.loja_perfil (id) values (1) on conflict (id) do nothing;

alter table public.loja_perfil enable row level security;

drop policy if exists "admin gerencia perfil da loja" on public.loja_perfil;
create policy "admin gerencia perfil da loja" on public.loja_perfil
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

revoke all on public.loja_perfil from anon;
grant select, insert, update on public.loja_perfil to authenticated;
