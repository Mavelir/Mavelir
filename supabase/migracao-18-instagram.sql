-- =========================================================
-- MAVÉLIR — Migração 18: conexão com o Instagram
-- Guarda a chave renovada e a cópia das últimas postagens.
-- Ninguém do site lê esta tabela direto: só a função "instagram"
-- (com a chave de servidor). Por isso RLS ligado e nenhuma regra.
-- =========================================================
create table if not exists public.instagram_conexao (
  id          int primary key default 1 check (id = 1),
  token       text,
  origem      text,
  renovado_em timestamptz,
  usuario     text,
  posts       jsonb,
  buscado_em  timestamptz,
  erro        text
);
alter table public.instagram_conexao enable row level security;
revoke all on public.instagram_conexao from anon, authenticated;
