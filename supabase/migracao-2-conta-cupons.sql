-- =========================================================
-- MAVÉLIR — Atualização 2: acompanhamento do pedido e cupons
-- Para quem já rodou o schema.sql antes. Rode uma vez no SQL Editor.
-- (Quem for instalar do zero: o schema.sql já tem tudo isto.)
-- =========================================================

-- ---------- Novas etapas do pedido ----------
alter table public.pedidos drop constraint if exists pedidos_status_check;
alter table public.pedidos add constraint pedidos_status_check
  check (status in ('aguardando_pagamento', 'pago', 'preparando', 'enviado', 'entregue', 'cancelado'));

alter table public.pedidos
  add column if not exists preparando_em timestamptz,
  add column if not exists enviado_em timestamptz,
  add column if not exists entregue_em timestamptz,
  add column if not exists cancelado_em timestamptz,
  add column if not exists codigo_rastreio text,
  add column if not exists link_rastreio text,
  add column if not exists cupom text,
  add column if not exists desconto numeric(10, 2) not null default 0;

-- Anota sozinho a data de cada etapa quando o status muda
create or replace function public.datas_do_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if new.status in ('pago', 'preparando', 'enviado', 'entregue') and new.pago_em is null then
      new.pago_em := now();
    end if;
    if new.status in ('preparando', 'enviado', 'entregue') and new.preparando_em is null then
      new.preparando_em := now();
    end if;
    if new.status in ('enviado', 'entregue') and new.enviado_em is null then
      new.enviado_em := now();
    end if;
    if new.status = 'entregue' and new.entregue_em is null then
      new.entregue_em := now();
    end if;
    if new.status = 'cancelado' and new.cancelado_em is null then
      new.cancelado_em := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists ao_mudar_status on public.pedidos;
create trigger ao_mudar_status
  before update on public.pedidos
  for each row execute function public.datas_do_status();

-- ---------- Cupons ----------
create table if not exists public.cupons (
  codigo text primary key check (codigo = upper(codigo) and length(codigo) between 3 and 30),
  descricao text,
  tipo text not null default 'percentual' check (tipo in ('percentual', 'valor')),
  valor numeric(10, 2) not null check (valor > 0),
  minimo numeric(10, 2) not null default 0,       -- valor mínimo em produtos
  validade date,                                  -- vazio = sem prazo
  ativo boolean not null default true,
  visivel boolean not null default true,          -- aparece em "Meus cupons" para todas as clientes
  uma_vez_por_cliente boolean not null default true,
  limite_usos integer,                            -- vazio = sem limite
  criado_em timestamptz not null default now(),
  check (tipo <> 'percentual' or valor <= 90)
);

alter table public.cupons enable row level security;

drop policy if exists "ver cupons" on public.cupons;
create policy "ver cupons" on public.cupons
  for select using (
    public.eh_admin()
    or (auth.uid() is not null and ativo and visivel and (validade is null or validade >= current_date))
  );
drop policy if exists "admin gerencia cupons" on public.cupons;
create policy "admin gerencia cupons" on public.cupons
  for all using (public.eh_admin()) with check (public.eh_admin());

grant select on public.cupons to authenticated;
grant insert, update, delete on public.cupons to authenticated;
grant select, insert, update, delete on public.cupons to service_role;

-- ---------- Resumo das clientes passa a contar "preparando" ----------
create or replace view public.resumo_clientes
with (security_invoker = true) as
select
  p.*,
  count(pe.id) filter (where pe.status in ('pago', 'preparando', 'enviado', 'entregue')) as compras,
  coalesce(sum(pe.total) filter (where pe.status in ('pago', 'preparando', 'enviado', 'entregue')), 0) as total_gasto,
  max(pe.criado_em) filter (where pe.status in ('pago', 'preparando', 'enviado', 'entregue')) as ultima_compra
from public.perfis p
left join public.pedidos pe on pe.cliente_id = p.id
group by p.id;

-- ---------- Limpa pedidos do site com Pix vencido ----------
update public.pedidos
   set status = 'cancelado'
 where status = 'aguardando_pagamento'
   and canal = 'site'
   and ((pix_expira is not null and pix_expira < now())
        or (pix_expira is null and criado_em < now() - interval '2 hours'));
