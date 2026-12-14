-- =========================================================
-- MAVÉLIR — Migração 15: Fornecedores mais completos (só o admin vê)
--  * registro de contato: último contato, andamento e histórico
--  * condições comerciais: pedido mínimo, prazo, pagamento, cidade, envio
--  * nota de 1 a 5 estrelas e favorito
-- As permissões continuam as da migração 14 (só admin).
-- =========================================================

alter table public.fornecedores
  add column if not exists ultimo_contato  date,
  add column if not exists contato_status  text,
  add column if not exists contatos        jsonb not null default '[]'::jsonb,  -- [{data, status, nota}]
  add column if not exists pedido_minimo   text,
  add column if not exists prazo_entrega   text,
  add column if not exists pagamento       text,
  add column if not exists cidade          text,
  add column if not exists envio           text,
  add column if not exists nota            smallint,
  add column if not exists favorito        boolean not null default false;

alter table public.fornecedores drop constraint if exists fornecedores_contato_status_check;
alter table public.fornecedores add constraint fornecedores_contato_status_check
  check (contato_status is null or contato_status in ('pedi_catalogo','aguardando','recebi_orcamento','sem_resposta'));

alter table public.fornecedores drop constraint if exists fornecedores_envio_check;
alter table public.fornecedores add constraint fornecedores_envio_check
  check (envio is null or envio in ('envia','retirada','ambos'));

alter table public.fornecedores drop constraint if exists fornecedores_nota_check;
alter table public.fornecedores add constraint fornecedores_nota_check
  check (nota is null or nota between 1 and 5);
