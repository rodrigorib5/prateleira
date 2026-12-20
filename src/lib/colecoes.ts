import type { Acervo, Ficha } from './ganchos'
import { normalizar } from './texto'

/** Chave da coleção: ignora maiúsculas, acentos e espaços a mais ("Harry  Potter" = "harry potter"). */
export const chaveColecao = (c: string | null | undefined) => (c ? normalizar(c).replace(/\s+/g, ' ').trim() : '')

/** Volume primeiro (sem número vai para o fim), depois título. */
export const porVolume = (a: Ficha, b: Ficha) => (a.livro.volume ?? 1e9) - (b.livro.volume ?? 1e9) || a.livro.titulo.localeCompare(b.livro.titulo, 'pt-BR')

export interface Colecao {
  chave: string
  nome: string
  livros: Ficha[]
}

/** As coleções de uma lista de livros, cada uma com os volumes em ordem; as coleções em ordem alfabética. */
export function agruparColecoes(fichas: Ficha[]): Colecao[] {
  const grupos = new Map<string, { chave: string; livros: Ficha[]; grafias: Map<string, number> }>()
  for (const f of fichas) {
    const chave = chaveColecao(f.livro.colecao)
    if (!chave) continue
    const g = grupos.get(chave) ?? { chave, livros: [] as Ficha[], grafias: new Map<string, number>() }
    const nome = f.livro.colecao!.trim().replace(/\s+/g, ' ')
    g.grafias.set(nome, (g.grafias.get(nome) ?? 0) + 1)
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
export function mesmaColecao(acervo: Acervo, colecao: string | null | undefined): Ficha[] {
  const chave = chaveColecao(colecao)
  if (!chave) return []
  return [...acervo.porId.values()].filter((f) => !f.livro.deleted && chaveColecao(f.livro.colecao) === chave).sort(porVolume)
}

/** "Harry Potter · vol. 3" */
export const rotuloColecao = (l: { colecao?: string | null; volume?: number | null }) => (l.colecao ? [l.colecao, l.volume != null ? `vol. ${l.volume}` : null].filter(Boolean).join(' · ') : '')

/** Na grade, o número vem antes para não sumir quando o nome é longo: "vol. 3 · Harry Potter". */
export const rotuloCurtoColecao = (l: { colecao?: string | null; volume?: number | null }) => (l.colecao ? [l.volume != null ? `vol. ${l.volume}` : null, l.colecao].filter(Boolean).join(' · ') : '')
