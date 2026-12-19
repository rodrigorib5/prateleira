---
name: Prateleira
description: O acervo de livros da casa, composto como poesia concreta brasileira.
colors:
  papel: "#f5f5f2"
  folha: "#ffffff"
  tinta: "#121212"
  tinta-2: "#57574f"
  filete: "#d6d6d0"
  bloco: "#121212"
  bloco-tinta: "#f5f5f2"
  bloco-2: "#2a2a28"
  v1-cobalto: "#2347d6"
  v2-verde: "#0b8048"
  fora: "#f2622a"
  fora-tinta: "#b23d0c"
  erro: "#b3261e"
  foco: "#2347d6"
typography:
  display:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1
  body:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "\"tnum\" 1"
  action:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.4
  label:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
  meta:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.375
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.papel}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    height: "56px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    height: "56px"
    padding: "0 16px"
  chip-filter:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.none}"
    height: "36px"
    padding: "0 12px"
  chip-filter-active:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.papel}"
  input-field:
    backgroundColor: "{colors.folha}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.none}"
    height: "48px"
    padding: "0 12px"
  header-band:
    backgroundColor: "{colors.bloco}"
    textColor: "{colors.bloco-tinta}"
    typography: "{typography.headline}"
    padding: "0 16px 16px"
  search-field:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.none}"
    height: "56px"
    padding: "0 48px"
  nav-bar:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta-2}"
    height: "64px"
  nav-cadastrar:
    backgroundColor: "{colors.tinta}"
    textColor: "{colors.papel}"
    rounded: "{rounded.none}"
    size: "56px"
  loan-block:
    backgroundColor: "{colors.fora}"
    textColor: "#121212"
    rounded: "{rounded.none}"
    padding: "16px"
  book-cover:
    backgroundColor: "{colors.folha}"
    rounded: "{rounded.none}"
---

# Design System: Prateleira

## Overview

**Creative North Star: "Poesia Concreta da Estante"**

O acervo da casa é composto como um poema concreto brasileiro (Noigandres, poetamenos): tipo, grade e cor fazem todo o trabalho. Papel branco frio, tinta preta, uma única família tipográfica em poucos tamanhos fixos, títulos em minúsculas, números tabulares. Não há ornamento: a hierarquia vem de tamanho, peso e filete. Cada tela abre com um bloco preto de cabeçalho e assenta o resto sobre papel, separado por filetes grossos de 2px.

Cor é voz, não decoração. Cobalto é a pessoa 1, verde é a pessoa 2, laranja é "fora de casa". Estado é forma antes de ser cor: o livro emprestado vira uma vaga tracejada na prateleira, o empréstimo devolvido fica riscado (nada some, cancela), o que ainda não foi enviado leva um quadradinho tracejado. Todo livro carrega a mesma mobília fixa: capa, título, autor, endereço em escada, estado.

A categoria é recusada de propósito: nada de estante de madeira, couro, papel envelhecido, creme ou serifa de biblioteca antiga, e nada de feed de rede social de leitura.

**Key Characteristics:**
- Papel frio (#f5f5f2, nunca creme) com tinta quase preta; bloco preto de cabeçalho em toda aba.
- Uma família só, Jost, em minúsculas; hierarquia por tamanho e peso.
- Cantos retos em tudo; filetes de 1px (divisão) e 2px (seção).
- Capa concreta gerada para todo livro sem foto, sempre por baixo da imagem real.
- Endereço em escada (cômodo › estante › prateleira) como resposta fixa a "onde está?".

## Colors

Monocromático frio com três vozes saturadas que só aparecem quando significam algo.

### Primary
- **Tinta** (#121212): texto, botão principal, filtro ativo, filetes de seção (2px), capa concreta "negativo".
- **Bloco** (#121212 claro / #000000 escuro): faixa de cabeçalho das abas e do cadastro. No escuro é preto puro para se destacar do papel levantado.

### Secondary (vozes)
- **Cobalto, pessoa 1** (#2347d6): identidade da pessoa 1 (nome na leitura, marcador "lendo" na capa, estrelas, botão de status ativo). Também é o anel de foco e o cursor dos campos.
- **Verde, pessoa 2** (#0b8048): mesma função para a pessoa 2.

### Tertiary (estado)
- **Fora** (#f2622a): emprestado. Bloco de empréstimo na ficha, faixa "com bia" na capa, contorno tracejado da vaga na estante, contador da barra inferior, filete da pessoa em Emprestados. Texto sobre ele é sempre #121212 nos dois modos.
- **Fora-tinta** (#b23d0c): laranja legível como texto sobre papel (vaga tracejada, atraso acima de 60 dias).

### Neutral
- **Papel** (#f5f5f2): fundo de tudo. No escuro, #1a1a18 (levantado para o cabeçalho #000 ler como faixa).
- **Folha** (#ffffff): campos, capa concreta clara, caixa da estante.
- **Tinta-2** (#57574f): metadados, autor, endereço não final, rótulos de campo.
- **Filete** (#d6d6d0): divisórias de lista e bordas de folha.
- **Erro** (#b3261e): só mensagens de erro de formulário.
- **Bloco segundo** (#2a2a28): campos sobre o bloco preto nas telas de entrar e boas-vindas.

### Named Rules
**The Voice Rule.** Cor só aparece como voz de uma pessoa (cobalto, verde) ou como estado "fora" (laranja). Se uma cor não responde "de quem?" ou "está fora?", ela não entra.

**The Cold Paper Rule.** O fundo é branco frio. Creme, bege ou qualquer tom quente de papel é proibido: é a estética de biblioteca antiga que o produto recusa.

## Typography

**Fonte única:** Jost (linhagem Futura), auto-hospedada, peso variável 100–900, com fallback `ui-sans-serif, system-ui, sans-serif`. Números tabulares no corpo inteiro (`font-variant-numeric: tabular-nums`).

### Hierarchy
- **Display** (600, 40px, 0.95, -0.03em): estados vazios em três linhas empilhadas, última palavra em 300 ("nenhum / livro / ainda", "tudo / em casa."). Variante 34px nos vazios de Casa e Emprestados; 56px (-0.035em) só na marca da tela de entrar.
- **Headline** (600, 26px, 1, -0.02em): nome da aba no bloco preto, título do livro na ficha (26px, 1.05, -0.015em), nome do cômodo (28px), nome de quem está com o livro (26–28px).
- **Title** (600, 22px, 1): títulos de seção na ficha ("onde está" implícito, "leitura", "já passou por"), sempre sobre filete de 2px. Título de folha 19px.
- **Body** (400, 16px, 1.4): texto corrido; 17px nos campos e botões de ação; 18px no campo de busca.
- **Label** (600, 13px): rótulo de campo de formulário, em tinta-2.
- **Meta** (400, 12–14px): autor e endereço sob a capa (12px), contagens (14px), barra inferior (12px, 500).

### Named Rules
**The Lowercase Rule.** Títulos, nomes de lugar, nomes de pessoa e rótulos de interface vão em minúsculas. Exceção: o título do livro e o nome do autor como cadastrados, que mantêm a grafia original.

**The Fixed Sizes Rule.** Uma face, poucos tamanhos fixos em px (12, 13, 14, 15, 16, 17, 19, 22, 26, 28, 34, 40). Hierarquia por tamanho e peso, nunca por cor ou caixa-alta.

## Layout

Mobile-first em coluna única, largura máxima de 640px centralizada (barra inferior e ficha), margem lateral de 16px. Ritmo de 4px: gaps de 4, 6, 8, 12, 16, 24px. O acervo é uma grade de 3 colunas (4 a partir de 640px) com gap horizontal de 12px e vertical de 24px. Seções se separam por 24–32px e começam num filete de 2px em tinta. Barra inferior fixa de 64px com área segura; cabeçalho respeita `safe-area-inset-top` (mínimo 12px). Alvos de toque de 44px no mínimo; ações principais com 48–56px.

Breakpoint único: 640px (grade de 4 colunas; folha vira diálogo centralizado de 480px com borda).

## Elevation & Depth

Plano. Profundidade vem de tom (bloco preto sobre papel, folha branca sobre papel) e de filetes, não de sombra. A única sombra é ambiente e serve a dois elementos que flutuam sobre o conteúdo: o botão "+" da barra inferior e o aviso "salvo" do cadastro em série.

**Shadow Vocabulary**
- **flutuante** (`0 6px 16px rgb(0 0 0 / 0.25)`): botão "+" central e aviso de salvo. Nada mais.

**The Flat Paper Rule.** Cartões, capas, folhas e campos não têm sombra. Se algo precisa se destacar, ganha filete ou bloco preto.

## Shapes

Cantos retos em tudo (0px), inclusive campos de formulário (`border-radius: 0` global em inputs) e o checkbox quadrado. Bordas são feitas com `ring` de 1px em tinta a 15–30% de opacidade; filete de 2px em tinta abre cada seção; a prateleira em Casa é uma linha de 3px. Tracejado é linguagem de estado: vaga de emprestado (2px laranja), item pendente de envio (1px tinta). Riscado (`line-through`) marca empréstimo devolvido.

## Components

### Botões
Blocos retos, sem raio, texto em minúsculas.
- **Principal:** fundo tinta, texto papel, 56px de altura (48px em ações secundárias de tela), 17px semibold. Desabilitado em 40% de opacidade.
- **Secundário:** contorno de 1px tinta (inset), fundo transparente, mesmas medidas, 500.
- **Sobre o bloco preto:** inverte (fundo bloco-tinta, texto bloco) ou contorno bloco-tinta a 30–40%.
- **Link de texto:** sublinhado com offset de 4px ("ordem: recentes", "mudar", "mais dados").

### Filtros (chips)
36px de altura, 12px de padding, contorno tinta a 20%; ativo vira bloco tinta com texto papel. Linha horizontal rolável sem barra, fixa sob o cabeçalho com filete inferior.

### Campos
Fundo folha, 48px, anel de 1px tinta a 25%, foco em anel de 2px cobalto. Rótulo acima em 13px semibold tinta-2. 16px mínimo no texto (evita zoom no iOS).

### Navegação inferior
Quatro abas com ícone Lucide de traço (22px, traço 1.75 inativo, 2.25 ativo) e rótulo de 12px; a ativa ganha tinta e uma barra de 3px no topo. No centro, o "+" é um bloco preto quadrado de 56px que sobe 20px acima da barra. Contador de emprestados em bloco laranja reto.

### Cabeçalho em bloco
Faixa preta em toda aba: nome da aba em headline minúsculo, sinal de sincronia ("em dia", "enviando", "offline · N a enviar") à direita, contagem em 14–15px a 80%. No acervo carrega o campo de busca branco de 56px.

### Capa concreta (assinatura)
SVG 120×180 gerado a partir do id do livro, em um de quatro arranjos estáveis: pilha (branco, uma palavra por linha), negativo (preto), grade (primeira palavra letra a letra em células de 20 unidades, colunas equilibradas) e eco (a palavra mais longa repetida em pesos 800→200). Base comum: filete de 1px e autor em 10 unidades (nome inteiro até 22 caracteres, senão sobrenome). `textRendering: geometricPrecision`. A capa concreta fica sempre por baixo; a foto ou capa da editora só aparece depois de carregar de verdade (largura natural ≥10px), em fade de 300ms. Nunca retângulo vazio nem ícone de imagem quebrada.

### Item do acervo
Capa 2:3 + título (14px 500, até 2 linhas) + autor (12px tinta-2) + endereço compacto. Emprestado: capa a 40%, contorno tracejado laranja de 2px, faixa "com fulano" na base da capa, sem endereço. Lendo: quadrado de 10px na cor da pessoa no canto superior esquerdo.

### Endereço em escada
Completo (ficha): cada nível um degrau de 1.1em à direita com cantoneira em L, último nível em semibold. Compacto (listas, "vai para"): duas linhas, o caminho até a estante truncado pelo começo e a prateleira em semibold, nunca cortada.

### Lombadas (Casa)
Altura e largura proporcionais a altura_cm e páginas; título vertical em minúsculas; alternância estável entre lombada preta e branca. Emprestado deixa a vaga: retângulo tracejado laranja com "com fulano" em fora-tinta. A prateleira é uma linha de 3px em tinta.

### Bloco de empréstimo
Na ficha, o "onde está" vira um bloco laranja cheio: "com fulano" em 28px semibold, desde quando, e duas ações (devolver em preto cheio, cobrar no WhatsApp em contorno de 2px). O lugar em casa aparece abaixo em 13px. Histórico ("já passou por") em lista riscada, nunca apagada.

### Folha inferior
`<dialog>` nativo que sobe de baixo (300ms, curva de saída), filete superior de 2px tinta, fundo papel, até 92dvh, título em 19px minúsculo e fechar de 44px. A partir de 640px vira caixa centralizada de 480px com borda de 2px.

### Scanner
Vídeo 4:3 em bloco preto com mira de 2px bloco-tinta e linha laranja de leitura; legenda de estado na base. Falha de câmera colapsa para uma linha de texto sobre filete de 2px. Fica montado mas escondido enquanto um livro está em revisão.

## Do's and Don'ts

### Do:
- **Do** abrir toda aba com o bloco preto (#121212, #000000 no escuro) e o nome da aba em minúsculas a 26px.
- **Do** usar cobalto (#2347d6) e verde (#0b8048) só para a pessoa 1 e a pessoa 2, e laranja (#f2622a) só para emprestado.
- **Do** expressar estado por forma além de cor: tracejado para vaga e pendente, riscado para devolvido.
- **Do** mostrar o endereço em escada em toda ficha e item de lista; o último degrau (prateleira) nunca é cortado.
- **Do** deixar a capa concreta por baixo de toda imagem de capa até a imagem carregar de verdade.
- **Do** abrir seções com filete de 2px em tinta e título de 22px semibold.
- **Do** compor estados vazios como poema: display de 34–40px em linhas empilhadas, última palavra em 300.
- **Do** manter cantos retos (0px) em botões, campos, chips, folhas e checkboxes.

### Don't:
- **Don't** usar fundo creme, bege, madeira, couro, papel envelhecido ou serifa de biblioteca.
- **Don't** usar cor decorativa, gradiente ou ilustração; nenhuma cor fora das vozes e do estado.
- **Don't** pôr rótulo pequeno em caixa-alta ou espaçado acima de títulos (eyebrow/kicker); a hierarquia é tamanho e peso.
- **Don't** usar sombra em cartões, capas, campos ou folhas; a sombra `0 6px 16px rgb(0 0 0 / 0.25)` é só do "+" e do aviso de salvo.
- **Don't** arredondar cantos nem usar pílulas.
- **Don't** apagar histórico de empréstimo; ele fica riscado.
- **Don't** mostrar retângulo vazio ou ícone de imagem quebrada no lugar de uma capa.
- **Don't** adicionar uma segunda família tipográfica.
