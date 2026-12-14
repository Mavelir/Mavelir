-- =========================================================
-- MAVÉLIR — Migração 10: avaliações de clientes (texto, fotos e vídeos)
-- Só quem comprou o produto (pedido pago) pode avaliar.
-- Toda avaliação entra como "pendente" e só aparece no site depois que o admin aprova.
-- =========================================================

create table if not exists public.avaliacoes (
  id            bigint generated always as identity primary key,
  produto_id    bigint not null references public.produtos(id) on delete cascade,
  cliente_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome_exibicao text not null check (char_length(nome_exibicao) between 2 and 40),
  nota          smallint not null check (nota between 1 and 5),
  texto         text not null check (char_length(texto) between 10 and 1500),
  tamanho       text check (char_length(tamanho) <= 12),
  cor           text check (char_length(cor) <= 30),
  altura_cm     smallint check (altura_cm between 120 and 210),
  biotipo       text check (char_length(biotipo) <= 30),
  caimento      text check (caimento in ('pequeno', 'certo', 'grande')),
  midias        jsonb not null default '[]'::jsonb check (jsonb_typeof(midias) = 'array' and jsonb_array_length(midias) <= 6),
  status        text not null default 'pendente' check (status in ('pendente', 'aprovada', 'recusada')),
  criado_em     timestamptz not null default now(),
  unique (produto_id, cliente_id)
);
create index if not exists avaliacoes_produto_idx on public.avaliacoes (produto_id, status);

-- A cliente comprou este produto? (pedido pago, em preparo, enviado ou entregue)
create or replace function public.comprou_produto(prod bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.itens_pedido i
    join public.pedidos p on p.id = i.pedido_id
    where i.produto_id = prod
      and p.cliente_id = auth.uid()
      and p.status in ('pago', 'preparando', 'enviado', 'entregue')
  );
$$;
revoke all on function public.comprou_produto(bigint) from public;
grant execute on function public.comprou_produto(bigint) to authenticated;

-- Quem não é admin sempre envia como pendente e em nome próprio
create or replace function public.avaliacao_nova()
returns trigger
language plpgsql
as $$
begin
  if not public.eh_admin() then
    new.status := 'pendente';
    new.cliente_id := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists avaliacao_nova on public.avaliacoes;
create trigger avaliacao_nova before insert on public.avaliacoes
  for each row execute function public.avaliacao_nova();

alter table public.avaliacoes enable row level security;

drop policy if exists "todos veem avaliacoes aprovadas" on public.avaliacoes;
create policy "todos veem avaliacoes aprovadas" on public.avaliacoes
  for select using (status = 'aprovada' or cliente_id = auth.uid() or public.eh_admin());

drop policy if exists "quem comprou avalia" on public.avaliacoes;
create policy "quem comprou avalia" on public.avaliacoes
  for insert to authenticated
  with check (cliente_id = auth.uid() and public.comprou_produto(produto_id));

drop policy if exists "admin gerencia avaliacoes" on public.avaliacoes;
create policy "admin gerencia avaliacoes" on public.avaliacoes
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- Visitantes veem tudo, menos o identificador da cliente
revoke all on public.avaliacoes from anon;
grant select (id, produto_id, nome_exibicao, nota, texto, tamanho, cor, altura_cm, biotipo, caimento, midias, status, criado_em)
  on public.avaliacoes to anon;
grant select, insert, update, delete on public.avaliacoes to authenticated;

-- ---------- Pasta das fotos e vídeos das avaliações ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avaliacoes', 'avaliacoes', true, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = true, file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'];

-- Cada cliente só envia arquivos para a própria pasta (pasta = id da cliente)
drop policy if exists "cliente envia midia da avaliacao" on storage.objects;
create policy "cliente envia midia da avaliacao" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avaliacoes' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "dona ou admin apaga midia da avaliacao" on storage.objects;
create policy "dona ou admin apaga midia da avaliacao" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avaliacoes' and ((storage.foldername(name))[1] = auth.uid()::text or public.eh_admin()));
