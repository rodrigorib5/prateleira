-- Prateleira: o acervo de livros de uma casa (no máximo duas pessoas)

create table public.households (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  slot smallint not null check (slot in (1, 2)),
  display_name text not null check (char_length(display_name) between 1 and 40),
  updated_at timestamptz not null default now(),
  unique (household_id, slot)
);

-- Lar do usuário atual (security definer evita recursão nas políticas de members)
create or replace function public.my_household()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select household_id from public.members where user_id = auth.uid()
$$;

-- Cômodo › estante › prateleira, numa árvore só
create table public.lugares (
  id uuid primary key,
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  tipo text not null check (tipo in ('comodo', 'estante', 'prateleira')),
  pai_id uuid references public.lugares (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 60),
  ordem integer not null default 0,
  deleted boolean not null default false,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((tipo = 'comodo') = (pai_id is null))
);
create index lugares_household_updated on public.lugares (household_id, updated_at);

create table public.livros (
  id uuid primary key,
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  isbn text check (isbn ~ '^[0-9X]{10,13}$'),
  titulo text not null check (char_length(titulo) between 1 and 300),
  subtitulo text check (char_length(subtitulo) <= 300),
  autores text[] not null default '{}',
  editora text check (char_length(editora) <= 120),
  ano smallint check (ano between 1400 and 2200),
  paginas integer check (paginas between 1 and 20000),
  altura_cm numeric(4, 1) check (altura_cm between 5 and 80),
  capa_url text check (capa_url ~ '^https://'),
  capa_foto boolean not null default false, -- foto própria em storage: capas/<lar>/<livro>.webp
  lugar_id uuid references public.lugares (id) on delete set null,
  notas text check (char_length(notas) <= 4000),
  deleted boolean not null default false,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index livros_household_updated on public.livros (household_id, updated_at);

create table public.emprestimos (
  id uuid primary key,
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  livro_id uuid not null references public.livros (id) on delete cascade,
  pessoa text not null check (char_length(pessoa) between 1 and 80),
  telefone text check (telefone ~ '^[0-9+() -]{8,20}$'),
  emprestado_em date not null default current_date,
  devolvido_em date,
  deleted boolean not null default false,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (devolvido_em is null or devolvido_em >= emprestado_em)
);
create index emprestimos_household_updated on public.emprestimos (household_id, updated_at);

-- Leitura de cada pessoa: id = '<livro>:<slot>' para os dois aparelhos convergirem na mesma linha
create table public.leituras (
  id text primary key check (id ~ '^[0-9a-f-]{36}:[12]$'),
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  livro_id uuid not null references public.livros (id) on delete cascade,
  slot smallint not null check (slot in (1, 2)),
  status text check (status in ('quero', 'lendo', 'lido')),
  estrelas smallint check (estrelas between 1 and 5),
  nota text check (char_length(nota) <= 4000),
  deleted boolean not null default false,
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (id = livro_id::text || ':' || slot::text)
);
create index leituras_household_updated on public.leituras (household_id, updated_at);

-- updated_at / updated_by sempre carimbados pelo servidor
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
  return new;
end;
$$;

create trigger lugares_touch before insert or update on public.lugares for each row execute function public.touch();
create trigger livros_touch before insert or update on public.livros for each row execute function public.touch();
create trigger emprestimos_touch before insert or update on public.emprestimos for each row execute function public.touch();
create trigger leituras_touch before insert or update on public.leituras for each row execute function public.touch();

create or replace function public.touch_member()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
create trigger members_touch before update on public.members for each row execute function public.touch_member();

-- Referências só dentro do mesmo lar (RLS não cobre chave estrangeira).
-- Uma função por tabela: PL/pgSQL não deixa ler campo que a linha não tem.
create or replace function public.lugar_mesmo_lar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.pai_id is not null and not exists (select 1 from public.lugares where id = new.pai_id and household_id = new.household_id) then
    raise exception 'lugar_de_outro_lar';
  end if;
  return new;
end;
$$;

create or replace function public.livro_mesmo_lar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.lugar_id is not null and not exists (select 1 from public.lugares where id = new.lugar_id and household_id = new.household_id) then
    raise exception 'lugar_de_outro_lar';
  end if;
  return new;
end;
$$;

create or replace function public.ref_livro_mesmo_lar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.livros where id = new.livro_id and household_id = new.household_id) then
    raise exception 'livro_de_outro_lar';
  end if;
  return new;
end;
$$;

create trigger lugares_mesmo_lar before insert or update on public.lugares for each row execute function public.lugar_mesmo_lar();
create trigger livros_mesmo_lar before insert or update on public.livros for each row execute function public.livro_mesmo_lar();
create trigger emprestimos_mesmo_lar before insert or update on public.emprestimos for each row execute function public.ref_livro_mesmo_lar();
create trigger leituras_mesmo_lar before insert or update on public.leituras for each row execute function public.ref_livro_mesmo_lar();

-- Cada pessoa só mexe na própria leitura
create or replace function public.minha_leitura()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and new.slot <> (select slot from public.members where user_id = auth.uid()) then
    raise exception 'leitura_de_outra_pessoa';
  end if;
  return new;
end;
$$;
create trigger leituras_minha before insert or update on public.leituras for each row execute function public.minha_leitura();

-- RLS
alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.lugares enable row level security;
alter table public.livros enable row level security;
alter table public.emprestimos enable row level security;
alter table public.leituras enable row level security;

create policy "ver meu lar" on public.households for select to authenticated using (id = public.my_household());

create policy "ver membros do meu lar" on public.members for select to authenticated using (household_id = public.my_household());
create policy "editar meu nome" on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and household_id = public.my_household());

create policy "lugares do lar" on public.lugares for all to authenticated
  using (household_id = public.my_household()) with check (household_id = public.my_household());
create policy "livros do lar" on public.livros for all to authenticated
  using (household_id = public.my_household()) with check (household_id = public.my_household());
create policy "emprestimos do lar" on public.emprestimos for all to authenticated
  using (household_id = public.my_household()) with check (household_id = public.my_household());
create policy "leituras do lar" on public.leituras for all to authenticated
  using (household_id = public.my_household()) with check (household_id = public.my_household());

-- Criar lar (primeira pessoa) e entrar com código (segunda pessoa)
create or replace function public.create_household(p_name text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.households;
  code text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'already_member';
  end if;
  loop
    -- sem 0/O/1/I para não confundir ao digitar
    code := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
             from generate_series(1, 6));
    exit when not exists (select 1 from public.households where invite_code = code);
  end loop;
  insert into public.households (invite_code) values (code) returning * into h;
  insert into public.members (user_id, household_id, slot, display_name) values (auth.uid(), h.id, 1, trim(p_name));
  return h;
end;
$$;

create or replace function public.join_household(p_code text, p_name text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.households;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'already_member';
  end if;
  select * into h from public.households where invite_code = upper(trim(p_code)) for update;
  if not found then raise exception 'invalid_code'; end if;
  if (select count(*) from public.members where household_id = h.id) >= 2 then
    raise exception 'household_full';
  end if;
  insert into public.members (user_id, household_id, slot, display_name) values (auth.uid(), h.id, 2, trim(p_name));
  return h;
end;
$$;

revoke execute on function public.create_household(text) from anon, public;
revoke execute on function public.join_household(text, text) from anon, public;
revoke execute on function public.my_household() from anon, public;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;
grant execute on function public.my_household() to authenticated;

-- Fotos das capas: bucket privado, uma pasta por lar
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('capas', 'capas', false, 524288, array['image/webp', 'image/jpeg']);

create policy "capas do lar: ler" on storage.objects for select to authenticated
  using (bucket_id = 'capas' and (storage.foldername(name))[1] = public.my_household()::text);
create policy "capas do lar: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'capas' and (storage.foldername(name))[1] = public.my_household()::text);
create policy "capas do lar: trocar" on storage.objects for update to authenticated
  using (bucket_id = 'capas' and (storage.foldername(name))[1] = public.my_household()::text);
create policy "capas do lar: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'capas' and (storage.foldername(name))[1] = public.my_household()::text);

-- Tempo real
alter publication supabase_realtime add table public.lugares, public.livros, public.emprestimos, public.leituras, public.members;
