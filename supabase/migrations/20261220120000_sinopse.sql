-- Resumo do livro (BrasilAPI ou Wikipédia, editável)
alter table public.livros add column if not exists sinopse text check (char_length(sinopse) <= 2000);
