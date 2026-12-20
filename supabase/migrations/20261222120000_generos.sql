-- Gêneros do livro (lista fixa em português, até 3), vindos das bases de livros ou da IA.
alter table public.livros add column if not exists generos text[] not null default '{}';
alter table public.livros add constraint livros_generos_poucos check (cardinality(generos) <= 5);
