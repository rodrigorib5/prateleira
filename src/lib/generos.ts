// Gêneros: uma lista fixa em português, para filtrar, buscar e indicar.
// As bases trazem categorias soltas (em inglês, às vezes em português); aqui elas viram estes nomes.

import { GENEROS } from '../../supabase/functions/_shared/generos'

export { GENEROS }

export type Genero = (typeof GENEROS)[number]

// [padrão, gênero]: em cada categoria vale a primeira regra que bate (a ordem importa:
// "Science Fiction" é ficção científica, não ciência; "Juvenile Fiction / Fantasy" é infantil).
// "romance" em português quer dizer qualquer romance, por isso só o inglês conta como romântico.
const REGRAS: [RegExp, Genero][] = [
  [/comic|graphic novel|manga|quadrinho|\bhqs?\b|mang[aá]/i, 'quadrinhos'],
  [/juvenile|children|infantil|crian[cç]as/i, 'infantil'],
  [/young adult|juvenil|adolescen/i, 'juvenil'],
  [/science fiction|fic[cç][aã]o cient|sci-?fi|dystopi|distopi|space opera/i, 'ficção científica'],
  [/fantasy|fantasia|\bmagic\b|wizard/i, 'fantasia'],
  [/horror|terror|ghost stor|vampire/i, 'terror'],
  [/mystery|detective|crime|thriller|suspense|policial|mist[eé]rio|espionage|\bspy\b/i, 'policial e suspense'],
  [/historical fiction|fiction \/ historical|fic[cç][aã]o hist[oó]rica|romance hist[oó]rico/i, 'ficção histórica'],
  [/fiction \/ romance|romance fiction|love stories|romantic|hist[oó]rias? de amor/i, 'romance romântico'],
  [/adventure|aventura/i, 'aventura'],
  [/brazilian (fiction|literature|poetry)|literatura brasileira/i, 'literatura brasileira'],
  [/\bclassics?\b|cl[aá]ssicos?\b/i, 'clássicos'],
  [/short stories|\bcontos\b|cr[oô]nicas/i, 'contos'],
  [/poetry|poesia|\bpoemas?\b|\bpoems\b/i, 'poesia'],
  [/humor|humour|comedy|com[eé]dia/i, 'humor'],
  [/biography|autobiography|memoir|mem[oó]rias|biografia/i, 'biografia e memórias'],
  [/^\s*history\b|^\s*hist[oó]ria\b/i, 'história'],
  [/political science|politics|pol[ií]tica|social science|sociolog|ci[eê]ncias sociais/i, 'política e sociedade'],
  [/^\s*science\b|\bci[eê]ncias?\b|physics|f[ií]sica|biolog|astronom|mathemat|matem[aá]tica/i, 'ciência'],
  [/philosophy|filosofia/i, 'filosofia'],
  [/psychology|psicologia/i, 'psicologia'],
  [/literary criticism|\bessays\b|ensaios?\b|cr[ií]tica liter/i, 'ensaios'],
  [/self-help|autoajuda|auto-ajuda|desenvolvimento pessoal|personal growth/i, 'autoajuda'],
  [/business|neg[oó]cios|management|finance|empreendedor|marketing/i, 'negócios'],
  [/religion|religi[aã]o|spiritual|espiritualidade|\bbible\b|b[ií]blia|theology|teologia/i, 'religião e espiritualidade'],
  [/health|sa[uú]de|fitness|nutri[cç]/i, 'saúde'],
  [/^\s*education|educa[cç][aã]o|pedagogia|teaching/i, 'educação'],
  [/cooking|culin[aá]ria|receitas|gastronomia/i, 'culinária'],
  [/^\s*art\b|\barte\b|design|photography|fotografia|architecture|arquitetura|^\s*music|m[uú]sica/i, 'arte e design'],
  [/^\s*travel|viagens?\b|turismo/i, 'viagem'],
]

/** Categorias soltas das bases → até 3 gêneros da lista. "Fiction" sozinho não diz nada e fica de fora. */
export function deCategorias(categorias: string[] | undefined): string[] {
  const achados: string[] = []
  for (const c of categorias ?? []) {
    const regra = REGRAS.find(([padrao]) => padrao.test(c))
    if (regra && !achados.includes(regra[1])) achados.push(regra[1])
    if (achados.length >= 3) break
  }
  return achados.slice(0, 3)
}

/** Só nomes da lista (a IA ou alguém digitando pode escrever outra coisa). */
export function soDaLista(lista: unknown): string[] {
  if (!Array.isArray(lista)) return []
  const validos = new Set<string>(GENEROS)
  return [...new Set(lista.map((g) => String(g).trim().toLowerCase()).filter((g) => validos.has(g)))].slice(0, 3)
}
