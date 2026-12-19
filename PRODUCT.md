# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: PWA em React 19 + Vite + TypeScript + Tailwind v4, offline-first com IndexedDB (Dexie) e fila de envio, backend Supabase (Postgres com RLS, Auth, Storage, Edge Functions se precisar), hospedado no GitHub Pages. Tudo no plano gratuito: é uma exigência do dono. Mesmo stack que ele já usa em outro app, escolhido porque ele pediu Supabase com RLS e GitHub Pages.

## Users

Rodrigo e a esposa, um casal no Brasil, com um acervo de 200 a 1.000 livros espalhados pela casa. Usam no celular, em pé diante da estante, com o livro na mão, ou no sofá lembrando "com quem está aquele livro?". Os dois cadastram, mudam de lugar, emprestam e marcam leitura; o acervo é da casa, não de uma pessoa.

Momentos reais:
- Cadastrar uma prateleira inteira de uma vez (escaneia um livro atrás do outro).
- Procurar um livro: "temos esse?", "onde ele está?".
- Emprestar a um amigo e, semanas depois, saber com quem está e cobrar pelo WhatsApp.
- Na livraria ou sebo, conferir se já têm o livro.

## Product Purpose

Saber, a qualquer momento, quais livros a casa tem, onde cada um está (cômodo › estante › prateleira) e com quem está quando emprestado. Sucesso: nenhum livro "sumido", nenhum livro comprado em dobro, e cadastrar um livro leva segundos.

## Positioning

Um catálogo da casa, não uma rede social de leitura: o centro é o objeto físico e o lugar dele na casa (cômodo, estante, prateleira) e as mãos por onde ele passou. Feito para duas pessoas que dividem a mesma estante.

## Operating Context

- Celular na mão, uma das mãos segurando o livro; câmera para código de barras e foto da capa.
- Livros brasileiros e estrangeiros; muitos com ISBN, alguns antigos sem.
- Às vezes sem internet boa (fundo da casa, sebo): precisa funcionar offline e sincronizar depois.
- Empréstimos são combinados pelo WhatsApp.

## Capabilities and Constraints

- **Cadastro:** leitura de código de barras (ISBN) pela câmera; busca por título ou autor; foto da capa que encontra as informações do livro e guarda a foto como capa do exemplar. Cadastro manual para livros sem ISBN. Modo em série para cadastrar prateleira por prateleira.
- **Localização:** cômodo › estante › prateleira, com navegação por estante.
- **Empréstimos:** com quem está, desde quando, histórico de quem já pegou cada livro; botão para cobrar pelo WhatsApp com mensagem pronta.
- **Leitura:** status (quero ler, lendo, lido) por pessoa; notas e avaliação.
- **Compartilhado:** os dois veem e editam o mesmo acervo; sincroniza entre aparelhos; offline-first.
- **Grátis:** Supabase plano Free (500 MB de banco, 1 GB de Storage, por isso fotos comprimidas), APIs de livros gratuitas (BrasilAPI ISBN, Google Books, Open Library), sem serviços pagos de IA.
- **Login:** código de 6 números por e-mail (link não funciona no app instalado do iPhone); no plano grátis exige SMTP próprio (Gmail com senha de app).
- **Independente** do app "Nós": nada compartilhado (projeto Supabase, repo e site próprios).
- Não decidido: lista de desejos (não pedida), prazo de devolução (não pedido).

## Brand Commitments

Nome: **Prateleira**. Interface em português do Brasil, tom direto e caseiro.

## Evidence on Hand

Nenhum conteúdo real ainda; os livros vêm do cadastro dos próprios usuários. Não inventar acervo, números ou depoimentos.

## Product Principles

1. O livro físico e o lugar dele vêm primeiro: toda tela responde "onde está?".
2. Cadastrar tem que ser mais rápido que deixar para depois: câmera em um toque, em série, sem formulários longos.
3. Emprestar não pode virar esquecimento: quem está com o livro fica sempre visível até ele voltar.
4. Dos dois, igual para os dois: nada é "meu" na interface, exceto o status de leitura.
5. Funciona na estante, sem internet.

## Accessibility & Inclusion

WCAG 2.2 AA: contraste, alvos de toque de pelo menos 44px, uso com uma mão, respeito a movimento reduzido e ao modo escuro do sistema.
