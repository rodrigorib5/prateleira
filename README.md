# prateleira

Os livros da casa: quais vocês têm, onde estão (cômodo › estante › prateleira) e com quem estão.
Um app para o casal, instalável no celular (PWA), que funciona sem internet e sincroniza entre os dois aparelhos.

## O que faz

- **Cadastrar livro** de quatro jeitos:
  - lendo o código de barras com a câmera;
  - por foto (acha o código de barras na foto ou lê o título da capa, e guarda a foto como capa do exemplar de vocês);
  - por busca de título ou autor;
  - à mão.
  A barra "vai para" define a prateleira de uma leva inteira. O modo "em série" salva sozinho a cada código lido.
- **Acervo** com busca sem acento: por título, autor, ISBN ou pessoa que pegou emprestado. Filtros por empréstimo, leitura e cômodo.
- **Casa**: as estantes desenhadas com as lombadas. Um livro emprestado aparece como vão tracejado laranja no lugar dele.
- **Empréstimos** com histórico. O botão "cobrar" abre o WhatsApp com a mensagem pronta.
- **Leitura** de cada pessoa (quero ler / lendo / lido), estrelas e nota.
- **Exportar CSV** do acervo (na aba nós).

Os dados de livros vêm da [BrasilAPI](https://brasilapi.com.br/) (ISBN) e da [Open Library](https://openlibrary.org/) (busca e capas). A leitura da capa usa o Tesseract, que roda no próprio celular.

## Custo zero

- Site: GitHub Pages.
- Banco, login e fotos: Supabase no plano grátis.
  - Todas as tabelas e o depósito de capas têm RLS: cada casa só enxerga o que é dela.
  - Cada casa tem no máximo duas pessoas, que entram por código de convite.
- O workflow `manter-supabase-ativo` consulta o banco uma vez por dia, para o plano grátis não pausar o projeto.

## Rodar localmente

```bash
npm install
supabase start                       # Supabase local nas portas 553xx
# .env.local com VITE_SUPABASE_URL=http://127.0.0.1:55321 e VITE_SUPABASE_KEY=<publishable local>
npm run dev                          # http://localhost:5190/prateleira/
```

Teste de ponta a ponta, que simula o casal em dois celulares:

```bash
npm run build && npx vite preview --port 5191 &
APP=http://localhost:5191/prateleira/ node scripts/teste-local.mjs /tmp/capturas
```

## Publicar

```bash
scripts/publicar-supabase.sh <ref-do-projeto>   # migrations, config de login, variáveis do GitHub e deploy
```

O login é por e-mail e senha, e não depende de e-mail chegar. Para também mandar código por e-mail pelo Gmail, rode `scripts/ligar-email-gmail.sh`. Ele pede uma senha de app do Google, que você digita no seu terminal.
