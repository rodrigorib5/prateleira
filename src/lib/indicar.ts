import { banco } from './banco'
import { porTexto, type Achado } from './busca-livro'
import { soDaLista } from './generos'
import { salvar } from './sincronia'
import type { Acervo } from './ganchos'
import { supabase } from './supabase'
import { normalizar } from './texto'
import type { Slot } from './tipos'

/** Frase que é pergunta ou pedido, e não um título ou autor: vai para a IA ao confirmar a busca. */
export function parecePergunta(t: string) {
  const s = t.trim().toLowerCase()
  if (s.endsWith('?')) return true
  if (s.split(/\s+/).length >= 4) return true
  return /^(onde|cad[eê]|qual|quais|que livro|tem algum|temos|quero|queria|gostaria|me indica|indica|sugere|sugest|recomenda|algum livro|um livro|livro (que|de|sobre|com|para|pra))\b/.test(s)
}

export interface Indicacoes {
  /** true = era para achar um livro de casa, não uma indicação */
  procura: boolean
  resposta: string
  /** livros que já estão em casa */
  daCasa: { id: string; motivo: string }[]
  /** livros de fora; achado = dados conferidos nas bases (sem eles, a sugestão não aparece) */
  paraConhecer: { titulo: string; autor: string; motivo: string; achado: Achado }[]
}

const chave = (t: string) =>
  normalizar(t)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** O livro sugerido está mesmo nesta lista? Mesmo sobrenome de autor e título que bate (inteiro, antes dos dois-pontos ou depois). */
function conferir(titulo: string, autor: string, lista: Achado[]): Achado | null {
  const sobrenome = chave(autor).split(' ').pop() ?? ''
  const partes = (t: string) => [t, ...t.split(':')].map(chave).filter((x) => x.length >= 3)
  const pedidas = partes(titulo)
  return (
    lista.find((a) => {
      if (sobrenome && !a.autores.some((x) => chave(x).includes(sobrenome))) return false
      const achadas = partes(a.titulo + (a.subtitulo ? `: ${a.subtitulo}` : ''))
      return pedidas.some((p) => achadas.some((q) => p === q || p.startsWith(q + ' ') || q.startsWith(p + ' ')))
    }) ?? null
  )
}

/**
 * Gêneros dos livros que ainda não têm (cadastrados antes, ou sem categoria nas bases), numa chamada só à IA.
 * Devolve quantos ganharam gênero; null se não deu (sem internet, limite do dia).
 */
export async function classificarAcervo(acervo: Acervo): Promise<number | null> {
  const sem = [...acervo.fichas, ...acervo.desejos].filter((f) => !f.livro.generos?.length).slice(0, 400)
  if (!sem.length) return 0
  if (!navigator.onLine) return null
  try {
    const { data, error } = await supabase.functions.invoke('indicar', {
      body: { classificar: true, acervo: sem.map((f, i) => ({ i, t: f.livro.titulo, ...(f.livro.autores[0] ? { a: f.livro.autores.slice(0, 2).join(', ') } : {}) })) },
    })
    if (error || !data) return null
    let n = 0
    for (const x of (data.livros ?? []) as { i: number; generos: string[] }[]) {
      const f = sem[x.i]
      const generos = soDaLista(x.generos)
      if (!f || !generos.length) continue
      // relê: alguém pode ter editado enquanto a IA pensava
      const atual = await banco.livros.get(f.livro.id)
      if (!atual || atual.deleted || atual.generos?.length) continue
      await salvar('livros', { ...atual, generos })
      n++
    }
    return n
  } catch {
    return null
  }
}

/**
 * Pede indicações ao Gemini (função indicar). Manda o acervo em forma curta, com o que quem pede já leu,
 * para a IA entender o gosto. null = não deu (sem internet, limite do dia); 'limite' = acabou a cota do dia.
 */
export async function pedirIndicacao(pedido: string, acervo: Acervo, slot: Slot | undefined): Promise<Indicacoes | 'limite' | null> {
  if (!navigator.onLine) return null
  const todas = [...acervo.fichas, ...acervo.desejos]
  const itens = todas.map((f, i) => {
    const minha = f.leituras.find((l) => l.slot === slot)
    return {
      i,
      // a coleção vai junto do título: "Harry Potter e a pedra filosofal (Harry Potter, vol. 1)"
      t: f.livro.colecao ? `${f.livro.titulo} (${f.livro.colecao}${f.livro.volume != null ? `, vol. ${f.livro.volume}` : ''})` : f.livro.titulo,
      ...(f.livro.autores[0] ? { a: f.livro.autores.slice(0, 2).join(', ') } : {}),
      ...(f.livro.generos?.length ? { g: f.livro.generos } : {}),
      // o começo do resumo ajuda a achar "o livro da bruxa má" mesmo que a IA não conheça a obra
      ...(f.livro.sinopse ? { r: f.livro.sinopse.slice(0, 200) } : {}),
      ...(minha?.status === 'lido' ? { l: minha.estrelas ?? 0 } : {}),
      ...(f.livro.desejo ? { s: 'desejo' } : minha?.status === 'lendo' || minha?.status === 'quero' ? { s: minha.status } : {}),
    }
  })
  try {
    const { data, error } = await supabase.functions.invoke('indicar', { body: { pedido, acervo: itens } })
    if (error) return (error as { context?: Response }).context?.status === 429 ? 'limite' : null
    if (!data) return null
    const daCasa = (data.da_casa ?? []).map((x: { i: number; motivo: string }) => ({ id: todas[x.i]?.livro.id, motivo: x.motivo })).filter((x: { id?: string }) => x.id)
    // confere cada sugestão de fora nas bases: o que não existe lá não aparece
    const conferidas = await Promise.all(
      (data.para_conhecer ?? []).map(async (x: { titulo: string; autor: string; motivo: string }) => {
        const lista = await porTexto(`${x.titulo} ${x.autor}`).catch(() => [])
        const achado = conferir(x.titulo, x.autor, lista)
        return achado ? { ...x, achado } : null
      }),
    )
    const paraConhecer: Indicacoes['paraConhecer'] = []
    for (const x of conferidas) {
      if (!x) continue
      // a IA sugeriu de fora um livro que a casa já tem: em casa vai para a outra lista; na lista de desejos, some
      const ja = todas.find((f) => (x.achado.isbn && f.livro.isbn === x.achado.isbn) || chave(f.livro.titulo) === chave(x.achado.titulo))
      if (!ja) paraConhecer.push(x)
      else if (!ja.livro.desejo && !daCasa.some((d: { id: string }) => d.id === ja.livro.id)) daCasa.push({ id: ja.livro.id, motivo: x.motivo })
    }
    return { procura: data.procura === true, resposta: data.resposta ?? '', daCasa, paraConhecer }
  } catch {
    return null
  }
}
