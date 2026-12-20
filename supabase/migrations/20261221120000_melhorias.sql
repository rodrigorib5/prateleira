-- Tradução separada da autoria, lista de desejos, dia em que terminou a leitura,
-- data de cadastro vinda do aparelho (cadastro offline) e avisos de empréstimo esquecido.

alter table public.livros add column if not exists traducao text[] not null default '{}';
alter table public.livros add column if not exists desejo boolean not null default false;
alter table public.leituras add column if not exists lido_em date;

-- created_at: no cadastro vale o do aparelho (o livro pode ter sido cadastrado sem internet),
-- desde que não seja no futuro; depois disso ninguém muda. created_by também fica fixo.
create or replace function public.touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  elsif new.created_at is null or new.created_at > now() then
    new.created_at := now();
  end if;
  return new;
end;
$$;

-- Aparelhos que querem aviso de empréstimo esquecido (Web Push).
create table public.avisos_inscricoes (
  endpoint text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  dias smallint not null default 30 check (dias between 7 and 365),
  created_at timestamptz not null default now()
);
create index avisos_inscricoes_household on public.avisos_inscricoes (household_id);
alter table public.avisos_inscricoes enable row level security;
create policy "minhas inscrições" on public.avisos_inscricoes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and household_id = public.my_household());

-- O que já foi avisado, para não repetir todo dia (só a função de avisos mexe).
create table public.avisos_enviados (
  endpoint text not null references public.avisos_inscricoes (endpoint) on delete cascade,
  emprestimo_id uuid not null references public.emprestimos (id) on delete cascade,
  enviado_em timestamptz not null default now(),
  primary key (endpoint, emprestimo_id)
);
alter table public.avisos_enviados enable row level security;
