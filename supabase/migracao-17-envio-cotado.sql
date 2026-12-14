-- =========================================================
-- MAVÉLIR — Migração 17: frete cotado nas plataformas
-- Guarda no pedido o frete que a cliente escolheu no checkout
-- (plataforma, transportadora, serviço, preço e prazo), para
-- você emitir a etiqueta igual no Melhor Envio / SuperFrete / Bling.
-- =========================================================
alter table public.pedidos add column if not exists envio jsonb;
