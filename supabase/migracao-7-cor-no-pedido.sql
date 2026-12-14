-- =========================================================
-- MAVÉLIR — Migração 7: guarda a cor escolhida em cada item do pedido
-- (rodar ANTES de publicar a nova versão da função "pagamentos")
-- =========================================================
alter table public.itens_pedido add column if not exists cor text;
