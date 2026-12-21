-- Casa com mais de duas pessoas (até 8): cada uma com sua vaga (slot), sua cor e sua leitura.
alter table public.members drop constraint if exists members_slot_check;
alter table public.members add constraint members_slot_check check (slot between 1 and 8);
alter table public.leituras drop constraint if exists leituras_slot_check;
alter table public.leituras add constraint leituras_slot_check check (slot between 1 and 8);
alter table public.leituras drop constraint if exists leituras_id_check;
alter table public.leituras add constraint leituras_id_check check (id ~ '^[0-9a-f-]{36}:[1-8]$');

-- Entrar com o código: pega a primeira vaga livre; recusa quando as 8 estão ocupadas.
create or replace function public.join_household(p_code text, p_name text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.households;
  vaga smallint;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'already_member';
  end if;
  select * into h from public.households where invite_code = upper(trim(p_code)) for update;
  if not found then raise exception 'invalid_code'; end if;
  select min(s)::smallint into vaga from generate_series(1, 8) s
   where not exists (select 1 from public.members m where m.household_id = h.id and m.slot = s);
  if vaga is null then raise exception 'household_full'; end if;
  insert into public.members (user_id, household_id, slot, display_name) values (auth.uid(), h.id, vaga, trim(p_name));
  return h;
end;
$$;

-- Trocar o código de convite: o antigo deixa de valer (quem já entrou continua).
create or replace function public.new_invite_code()
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.households;
  code text;
begin
  if public.my_household() is null then raise exception 'not_member'; end if;
  loop
    code := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
             from generate_series(1, 6));
    exit when not exists (select 1 from public.households where invite_code = code);
  end loop;
  update public.households set invite_code = code where id = public.my_household() returning * into h;
  return h;
end;
$$;

revoke execute on function public.new_invite_code() from anon, public;
grant execute on function public.new_invite_code() to authenticated;
