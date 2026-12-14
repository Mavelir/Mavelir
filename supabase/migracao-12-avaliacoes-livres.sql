-- =========================================================
-- MAVÉLIR — Migração 12: avaliações liberadas para qualquer cliente logada
-- Não precisa ter comprado. Quem comprou ganha o selo "Compra verificada".
-- Continua tudo passando pela aprovação no painel.
-- =========================================================

alter table public.avaliacoes add column if not exists compra_verificada boolean not null default false;

-- Ao enviar: status pendente, em nome próprio, e marca se comprou mesmo
create or replace function public.avaliacao_nova()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_admin() then
    new.status := 'pendente';
    new.cliente_id := auth.uid();
  end if;
  new.compra_verificada := exists (
    select 1
    from public.itens_pedido i
    join public.pedidos p on p.id = i.pedido_id
    where i.produto_id = new.produto_id
      and p.cliente_id = new.cliente_id
      and p.status in ('pago', 'preparando', 'enviado', 'entregue')
  );
  return new;
end;
$$;

drop policy if exists "quem comprou avalia" on public.avaliacoes;
drop policy if exists "cliente logada avalia" on public.avaliacoes;
create policy "cliente logada avalia" on public.avaliacoes
  for insert to authenticated
  with check (cliente_id = auth.uid());

grant select (compra_verificada) on public.avaliacoes to anon;
