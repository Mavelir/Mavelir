-- =========================================================
-- MAVÉLIR — Atualização 3: Vélir Chat (assistente com IA)
-- Conta quantas mensagens cada visitante manda por dia, para
-- evitar abuso e gasto alto com a IA. Rode uma vez no SQL Editor.
-- =========================================================

create table if not exists public.chat_uso (
  chave text not null,          -- id da cliente ou um código anônimo do visitante (nunca o IP puro)
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  mensagens integer not null default 0,
  primary key (chave, dia)
);

-- Ninguém do site lê ou escreve aqui: só a função do servidor
alter table public.chat_uso enable row level security;

-- Soma 1 mensagem e diz se ainda está dentro dos limites
-- (por visitante e no total do dia)
create or replace function public.chat_contar(p_chave text, p_limite integer, p_limite_total integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  usadas integer;
  total integer;
begin
  select coalesce(sum(mensagens), 0) into total from public.chat_uso where dia = hoje;
  if total >= p_limite_total then
    return false;
  end if;
  insert into public.chat_uso (chave, dia, mensagens) values (p_chave, hoje, 1)
  on conflict (chave, dia) do update set mensagens = public.chat_uso.mensagens + 1
  returning mensagens into usadas;
  return usadas <= p_limite;
end;
$$;

revoke all on function public.chat_contar(text, integer, integer) from public, anon, authenticated;
grant execute on function public.chat_contar(text, integer, integer) to service_role;
grant select, insert, update, delete on public.chat_uso to service_role;

-- Apaga contagens com mais de 30 dias (rode quando quiser)
-- delete from public.chat_uso where dia < current_date - 30;
