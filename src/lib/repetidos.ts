import { colecaoDe } from './colecoes'
import type { Ficha } from './ganchos'
import { isbn13, normalizar } from './texto'
import type { Livro } from './tipos'

export type Comparavel = Pick<Livro, 'titulo' | 'subtitulo' | 'autores' | 'isbn' | 'colecao' | 'volume'>

const isbnDe = (l: Comparavel) => (l.isbn ? (isbn13(l.isbn) ?? l.isbn) : null)

/** Só letras e números, sem acento e sem o artigo do começo: "O Hobbit!" = "hobbit". */
const limpar = (s: string) =>
  normalizar(s)
    .replace(/&/g, ' e ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(o|a|os|as|um|uma|the|an)\s+(?=\S)/, '')

/** "(edição de bolso)", "2ª edição", "capa dura": dizem qual é o exemplar, não qual é o livro. */
const EDICAO = /\b(edicao|edition|ed|capa dura|capa comum|brochura|bolso)\b/

/** Separa o nome do livro do que vem depois ("Sapiens: uma breve história" ou o subtítulo). */
function partes(l: Comparavel) {
  const titulo = l.titulo.replace(/^\s*\d{1,3}\s*[-–—.)]\s*(?=\S)/, '') // "9 - Rangers": o número é o volume
  const corte = titulo.search(/:|\(|\s[-–—]\s/)
  const nome = corte > 0 ? titulo.slice(0, corte) : titulo
  const resto = [corte > 0 ? titulo.slice(corte) : '', l.subtitulo ?? ''].map(limpar).filter((r) => r && !EDICAO.test(r))
  return { nome: limpar(nome), resto: resto.join(' '), inteiro: [limpar(nome), ...resto].join(' ') }
}

/** Começo de cada nome dos autores: junta "Tolkien, J. R. R." com "J.R.R. Tolkien" e "Dostoiévski" com "Dostoyevsky". */
const nomes = (l: Comparavel) =>
  new Set(
    limpar(l.autores.join(' '))
      .split(' ')
      .filter((p) => p.length >= 3)
      .map((p) => p.slice(0, 4)),
  )

/** No máximo uma letra trocada, a mais ou a menos. */
function quaseIgual(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const [x, y] = [a.slice(i), b.slice(i)]
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y
}

/** Mesmo título com um erro de digitação numa palavra comprida (número e palavra curta não contam: "parte 1" e "parte 2"). */
function erroDeDigitacao(a: string, b: string) {
  const [x, y] = [a.split(' '), b.split(' ')]
  if (x.length !== y.length) return false
  const dif = x.flatMap((p, i) => (p === y[i] ? [] : [[p, y[i]]]))
  return dif.length === 1 && dif[0].every((p) => p.length >= 5 && !/\d/.test(p)) && quaseIgual(dif[0][0], dif[0][1])
}

/**
 * É o mesmo livro? 'isbn' = com certeza; 'titulo' = parece ser (outra edição, sem ISBN, grafia um pouco diferente).
 * Na dúvida diz que sim: o app pergunta, e quem cadastra decide.
 */
export function mesmoLivro(a: Comparavel, b: Comparavel): 'isbn' | 'titulo' | null {
  const ia = isbnDe(a)
  if (ia && ia === isbnDe(b)) return 'isbn'

  const va = a.volume ?? colecaoDe(a)?.volume
  const vb = b.volume ?? colecaoDe(b)?.volume
  if (va != null && vb != null && va !== vb) return null

  const na = nomes(a)
  const nb = nomes(b)
  const autoriaConhecida = na.size > 0 && nb.size > 0
  if (autoriaConhecida && ![...na].some((n) => nb.has(n))) return null

  const pa = partes(a)
  const pb = partes(b)
  if (!pa.nome || !pb.nome) return null
  if (pa.inteiro === pb.inteiro) return 'titulo'
  if (pa.nome === pb.nome && (pa.resto.startsWith(pb.resto) || pb.resto.startsWith(pa.resto))) return 'titulo'
  return autoriaConhecida && erroDeDigitacao(pa.inteiro, pb.inteiro) ? 'titulo' : null
}

/** Os livros da casa (e da lista de desejos) que são, ou parecem ser, este. Primeiro os de mesmo ISBN. */
export function repetidos(d: Comparavel, fichas: Ficha[]): { ficha: Ficha; por: 'isbn' | 'titulo' }[] {
  return fichas
    .flatMap((ficha) => {
      const por = mesmoLivro(d, ficha.livro)
      return por ? [{ ficha, por }] : []
    })
    .sort((a, b) => Number(b.por === 'isbn') - Number(a.por === 'isbn') || Number(!!a.ficha.livro.desejo) - Number(!!b.ficha.livro.desejo))
}
