import type { Acervo, Ficha } from './ganchos'
import type { Livro } from './tipos'
import { normalizar } from './texto'

/** Chave da coleção: ignora maiúsculas, acentos e espaços a mais ("Harry  Potter" = "harry potter"). */
export const chaveColecao = (c: string | null | undefined) => (c ? normalizar(c).replace(/\s+/g, ' ').trim() : '')

/**
 * A coleção do livro: a preenchida no cadastro ou, se não houver, a que vem no próprio título
 * ("9 - Rangers - Ordem dos Arqueiros: Halt em Perigo" = Rangers - Ordem dos Arqueiros, vol. 9).
 */
export function colecaoDe(l: Pick<Livro, 'titulo' | 'colecao' | 'volume'>): { nome: string; volume: number | null; deduzida: boolean } | null {
  const nome = l.colecao?.trim().replace(/\s+/g, ' ')
  if (nome) return { nome, volume: l.volume ?? null, deduzida: false }
  const m = l.titulo.match(/^\s*(\d{1,4})\s*[-–—.)]\s*([^:]+?)\s*(?::|$)/)
  if (!m || m[2].trim().length < 3 || !/\p{L}/u.test(m[2])) return null
  return { nome: m[2].trim(), volume: Number(m[1]), deduzida: true }
}

const volumeDe = (f: Ficha) => colecaoDe(f.livro)?.volume ?? 1e9

/** Volume primeiro (sem número vai para o fim), depois título. */
export const porVolume = (a: Ficha, b: Ficha) => volumeDe(a) - volumeDe(b) || a.livro.titulo.localeCompare(b.livro.titulo, 'pt-BR')

/** Chave da coleção do livro (vazia se não faz parte de uma). */
export const chaveDe = (f: Ficha) => chaveColecao(colecaoDe(f.livro)?.nome)

/**
 * Mantém a ordem da lista, mas junta os volumes de cada coleção no lugar do primeiro que aparece,
 * em ordem crescente de volume.
 */
export function juntarColecoes(lista: Ficha[]): Ficha[] {
  const grupos = new Map<string, Ficha[]>()
  for (const f of lista) {
    const k = chaveDe(f)
    if (k) grupos.set(k, [...(grupos.get(k) ?? []), f])
  }
  const feitos = new Set<string>()
  const r: Ficha[] = []
  for (const f of lista) {
    const k = chaveDe(f)
    if (!k) r.push(f)
    else if (!feitos.has(k)) {
      feitos.add(k)
      r.push(...grupos.get(k)!.sort(porVolume))
    }
  }
  return r
}

export interface Colecao {
  chave: string
  nome: string
  livros: Ficha[]
}

/** As coleções de uma lista de livros, cada uma com os volumes em ordem; as coleções em ordem alfabética. */
export function agruparColecoes(fichas: Ficha[]): Colecao[] {
  const grupos = new Map<string, { chave: string; livros: Ficha[]; grafias: Map<string, number> }>()
  for (const f of fichas) {
    const c = colecaoDe(f.livro)
    const chave = chaveColecao(c?.nome)
    if (!c || !chave) continue
    const g = grupos.get(chave) ?? { chave, livros: [] as Ficha[], grafias: new Map<string, number>() }
    g.grafias.set(c.nome, (g.grafias.get(c.nome) ?? 0) + 1)
    g.livros.push(f)
    grupos.set(chave, g)
  }
  return [...grupos.values()]
    .map((g) => ({ chave: g.chave, nome: grafiaPreferida(g.grafias), livros: g.livros.sort(porVolume) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** A grafia mais usada; no empate, a que tem mais maiúsculas ("As Crônicas de Nárnia" ganha de "as crônicas de nárnia"). */
function grafiaPreferida(grafias: Map<string, number>) {
  const maiusculas = (s: string) => s.replace(/[^\p{Lu}]/gu, '').length
  return [...grafias].sort((a, b) => b[1] - a[1] || maiusculas(b[0]) - maiusculas(a[0]))[0][0]
}

/** Se a coleção digitada já existe na casa (com outra grafia), usa a grafia de lá. */
export function grafiaDaCasa(digitada: string, existentes: string[]) {
  const chave = chaveColecao(digitada)
  return existentes.find((c) => chaveColecao(c) === chave) ?? digitada
}

/** Os nomes de coleção já usados na casa, para sugerir no formulário. */
export const nomesDeColecoes = (acervo: Acervo | undefined) => (acervo ? agruparColecoes([...acervo.fichas, ...acervo.desejos]).map((c) => c.nome) : [])

/** Os livros da mesma coleção (inclui o próprio e os da lista de desejos), em ordem de volume. */
export function mesmaColecao(acervo: Acervo, livro: Pick<Livro, 'titulo' | 'colecao' | 'volume'>): Ficha[] {
  const chave = chaveColecao(colecaoDe(livro)?.nome)
  if (!chave) return []
  return [...acervo.porId.values()].filter((f) => !f.livro.deleted && chaveDe(f) === chave).sort(porVolume)
}

/** "Harry Potter · vol. 3" */
export const rotuloColecao = (l: { colecao?: string | null; volume?: number | null }) => (l.colecao ? [l.colecao, l.volume != null ? `vol. ${l.volume}` : null].filter(Boolean).join(' · ') : '')

/** Na grade, o número vem antes para não sumir quando o nome é longo: "vol. 3 · Harry Potter". */
export const rotuloCurtoColecao = (l: { colecao?: string | null; volume?: number | null }) => (l.colecao ? [l.volume != null ? `vol. ${l.volume}` : null, l.colecao].filter(Boolean).join(' · ') : '')
