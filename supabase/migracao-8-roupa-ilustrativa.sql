-- =========================================================
-- MAVÉLIR — Migração 8: roupa ilustrativa (recorte da foto) para a boneca do guia de medidas
-- Guarda { url, chin, base, cx, largura, altura } gerado no painel
-- =========================================================
alter table public.produtos add column if not exists roupa_ilustrativa jsonb;
