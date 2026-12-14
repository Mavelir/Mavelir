-- =========================================================
-- MAVÉLIR — Migração 16: Marketing (só o admin vê os números)
--  * marketing_campanhas: anúncios e posts (Instagram, Facebook, TikTok…),
--    com gasto, visualizações, cliques, hashtags e palavras-chave.
--  * marketing_visitas: visitas que chegaram por link rastreado (utm).
--    Qualquer visitante registra; só o admin lê.
--  * marketing_origens: de qual campanha veio cada pedido (pelo código).
--    Qualquer cliente registra; só o admin lê.
-- Os IDs dos pixels ficam em loja_config (são públicos por natureza).
-- =========================================================

create table if not exists public.marketing_campanhas (
  id            bigint generated always as identity primary key,
  nome          text not null check (char_length(nome) between 1 and 120),
  slug          text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),   -- vai no link (utm_campaign)
  rede          text not null default 'instagram'
                check (rede in ('instagram','facebook','tiktok','whatsapp','influenciadora','outro')),
  tipo          text not null default 'anuncio' check (tipo in ('anuncio','organico','parceria')),
  inicio        date,
  fim           date,
  gasto         numeric(10,2) not null default 0 check (gasto >= 0),
  visualizacoes integer not null default 0 check (visualizacoes >= 0),
  alcance       integer not null default 0 check (alcance >= 0),
  cliques       integer not null default 0 check (cliques >= 0),
  interacoes    integer not null default 0 check (interacoes >= 0),      -- curtidas + comentários + salvamentos
  hashtags      text[] not null default '{}',
  palavras      text[] not null default '{}',
  observacoes   text,
  ativa         boolean not null default true,
  criado_em     timestamptz not null default now()
);

create table if not exists public.marketing_visitas (
  id         bigint generated always as identity primary key,
  campanha   text not null check (char_length(campanha) between 1 and 60),
  origem     text check (char_length(origem) <= 40),
  meio       text check (char_length(meio) <= 40),
  conteudo   text check (char_length(conteudo) <= 80),
  sessao     text check (char_length(sessao) <= 40),
  criado_em  timestamptz not null default now()
);
create index if not exists marketing_visitas_campanha_idx on public.marketing_visitas (campanha, criado_em);

create table if not exists public.marketing_origens (
  codigo     text primary key check (char_length(codigo) between 3 and 40),  -- código do pedido (MAV-…)
  campanha   text check (char_length(campanha) <= 60),
  origem     text check (char_length(origem) <= 40),
  meio       text check (char_length(meio) <= 40),
  conteudo   text check (char_length(conteudo) <= 80),
  criado_em  timestamptz not null default now()
);

alter table public.marketing_campanhas enable row level security;
alter table public.marketing_visitas enable row level security;
alter table public.marketing_origens enable row level security;

drop policy if exists "admin cuida das campanhas" on public.marketing_campanhas;
create policy "admin cuida das campanhas" on public.marketing_campanhas
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

drop policy if exists "visitante registra visita" on public.marketing_visitas;
create policy "visitante registra visita" on public.marketing_visitas
  for insert to anon, authenticated with check (true);
drop policy if exists "admin le visitas" on public.marketing_visitas;
create policy "admin le visitas" on public.marketing_visitas
  for select to authenticated using (public.eh_admin());

drop policy if exists "cliente registra origem" on public.marketing_origens;
create policy "cliente registra origem" on public.marketing_origens
  for insert to anon, authenticated with check (true);
drop policy if exists "admin le origens" on public.marketing_origens;
create policy "admin le origens" on public.marketing_origens
  for select to authenticated using (public.eh_admin());

revoke all on public.marketing_campanhas, public.marketing_visitas, public.marketing_origens from anon;
grant insert on public.marketing_visitas, public.marketing_origens to anon;
grant select, insert, update, delete on public.marketing_campanhas to authenticated;
grant select, insert on public.marketing_visitas, public.marketing_origens to authenticated;
