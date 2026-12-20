-- Coleções e séries: cada livro continua individual (capa, lugar, leitura, empréstimo),
-- e ganha o nome da coleção e o número do volume para aparecer junto dos outros.
alter table public.livros add column if not exists colecao text;
alter table public.livros add column if not exists volume integer;
alter table public.livros add constraint livros_colecao_tamanho check (colecao is null or char_length(colecao) between 1 and 120);
alter table public.livros add constraint livros_volume_faixa check (volume is null or volume between 0 and 9999);
