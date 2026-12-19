-- Uso diário da IA (Gemini) por casa: protege a cota grátis da chave.
create table public.ia_uso (
  household_id uuid not null references public.households (id) on delete cascade,
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  n integer not null default 0,
  primary key (household_id, dia)
);
alter table public.ia_uso enable row level security;
-- sem políticas: só a função abaixo mexe

-- Conta mais um uso da casa de quem chama; devolve false se passou do limite do dia.
create or replace function public.usar_ia(p_limite integer default 40)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  lar uuid := public.my_household();
  total integer;
begin
  if lar is null then
    return false;
  end if;
  insert into public.ia_uso as u (household_id, dia, n)
  values (lar, (now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (household_id, dia) do update set n = u.n + 1
  returning n into total;
  return total <= least(greatest(p_limite, 1), 100);
end;
$$;
revoke all on function public.usar_ia(integer) from public, anon;
grant execute on function public.usar_ia(integer) to authenticated;
