# prateleira

Os livros da casa: quais vocês têm, onde estão (cômodo › estante › prateleira) e com quem estão.
Um app para quem mora junto, instalável no celular (PWA), que funciona sem internet e sincroniza entre os aparelhos da casa.

## O que faz

- **Cadastrar livro** de cinco jeitos:
  - lendo o código de barras com a câmera (com plano B: uma foto do código pela câmera do celular);
  - por foto da capa: acha o código de barras na foto ou a IA lê título e autoria, e a foto vira a capa do exemplar de vocês;
  - por foto da estante: a IA lê as lombadas de uma prateleira inteira e você confere a lista antes de salvar;
  - por busca de título ou autor;
  - à mão. O botão "ler da contracapa" transcreve o resumo impresso e completa autoria e tradução.

  A barra "vai para" define a prateleira de uma leva inteira. O modo "em série" salva sozinho a cada código lido.
  O botão "quero ter" manda o livro para a **lista de desejos** (sem lugar na casa); quando ele chegar, "chegou: guardar" o põe na estante.
- **Acervo** com busca sem acento, inclusive por voz: título, autor, ISBN ou pessoa que pegou emprestado.
  Filtros por empréstimo, leitura, cômodo, novos da semana e lista de desejos; ordem por cadastro, título ou sobrenome do autor.
- **Ficha do livro**: autoria e tradução separadas, resumo, data de cadastro e quem cadastrou, capa ampliada ao tocar.
  Arrastar o dedo para os lados (ou as setas do topo) passa para o livro anterior ou o próximo da lista de onde a ficha foi aberta.
- **Casa**: as estantes desenhadas com as lombadas. Um livro emprestado aparece como vão tracejado laranja no lugar dele.
- **Empréstimos** com histórico. O botão "cobrar" abre o WhatsApp com a mensagem pronta.
  Cada celular pode ligar o **aviso de empréstimo esquecido** (notificação depois de 2 semanas, 1 ou 2 meses).
- **Leitura** de cada pessoa (quero ler / lendo / lido), estrelas e nota, e a **retrospectiva do ano** na aba nós.
- **Exportar CSV** do acervo (na aba nós).

## De onde vêm os dados

- [BrasilAPI](https://brasilapi.com.br/) (ISBN de editoras brasileiras), [Google Books](https://developers.google.com/books) e [Open Library](https://openlibrary.org/): título, autoria, editora, páginas, resumo e capa. Uma base completa o que falta na outra.
- Wikipédia em português: resumo, quando as bases não têm.
- **Gemini** (modelos lite, pela função `ler-capa`): lê a capa, a contracapa e as lombadas. A chave fica só no servidor, e cada casa tem um limite diário de leituras (`IA_LIMITE_DIA`, padrão 40).
- Sem internet ou sem cota da IA, a leitura da capa cai no Tesseract, que roda no próprio celular.

## Custo zero

- Site: GitHub Pages.
- Banco, login, fotos e funções: Supabase no plano grátis.
  - Todas as tabelas e o depósito de capas têm RLS: cada casa só enxerga o que é dela.
  - Cada casa tem até 8 pessoas, que entram pelo código de convite (o código pode ser trocado na aba "nós"); cada pessoa tem sua cor e sua leitura.
- Robôs do GitHub Actions:
  - `manter-supabase-ativo` consulta o banco uma vez por dia, para o plano grátis não pausar o projeto;
  - `avisar-emprestimos` chama, às 9h de Brasília, a função que manda os avisos de empréstimo esquecido.

## Configuração

Variáveis do GitHub (públicas, entram no site): `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`, `VITE_GOOGLE_BOOKS_KEY` (chave restrita ao site e à Books API) e `VITE_VAPID_PUBLICA` (chave pública dos avisos).

Segredo do GitHub: `AVISOS_SEGREDO`, o mesmo valor do segredo de mesmo nome no Supabase.

Segredos do Supabase (`supabase secrets set`):

| segredo | para quê |
| --- | --- |
| `GEMINI_API_KEY` | leitura de capa, contracapa e lombadas |
| `IA_LIMITE_DIA` | opcional: leituras por casa por dia (padrão 40, no máximo 100) |
| `VAPID_CHAVES` | par de chaves VAPID (JWK) dos avisos |
| `AVISOS_SEGREDO` | o robô diário prova que é ele |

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
supabase functions deploy ler-capa avisar-emprestimos
```

O login é por e-mail e senha, e não depende de e-mail chegar. Para também mandar código por e-mail pelo Gmail, rode `scripts/ligar-email-gmail.sh`. Ele pede uma senha de app do Google, que você digita no seu terminal.
