-- =========================================================
-- MAVÉLIR — Migração 5: admin pode excluir pedidos
-- Os itens do pedido são apagados junto (on delete cascade).
-- Clientes continuam sem poder apagar nada.
-- =========================================================

drop policy if exists "admin exclui pedidos" on public.pedidos;
create policy "admin exclui pedidos" on public.pedidos
  for delete using (public.eh_admin());

grant delete on public.pedidos to authenticated;
