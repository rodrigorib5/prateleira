import type { Session } from '@supabase/supabase-js'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { banco } from './banco'
import { fotoDoLivro, ouvirSincronia, type EstadoSincronia } from './sincronia'
import { supabase } from './supabase'
import type { Emprestimo, Leitura, Livro, Lugar, Membro, Slot } from './tipos'

export function useSessao() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return sessao
}

export function useSincronia() {
  const [e, setE] = useState<EstadoSincronia | null>(null)
  useEffect(() => {
    const desligar = ouvirSincronia(setE)
    return () => {
      desligar()
    }
  }, [])
  return e
}

export interface Pessoas {
  eu: Membro | undefined
  /** todos da casa: você primeiro, depois os outros pela ordem de entrada */
  todos: Membro[]
  /** quem mais está na casa, sem você */
  outros: Membro[]
  nome: (s: Slot) => string
  /** a pessoa que gravou (created_by) uma linha */
  porUsuario: (userId: string | null | undefined) => Membro | undefined
}

export function usePessoas(meuId: string | undefined): Pessoas | undefined {
  const membros = useLiveQuery(() => banco.members.toArray(), [])
  // o mesmo objeto enquanto nada muda: a grade do acervo não precisa se redesenhar
  return useMemo(() => {
    if (!membros) return undefined
    const eu = membros.find((m) => m.user_id === meuId)
    const outros = membros.filter((m) => m.user_id !== meuId).sort((a, b) => a.slot - b.slot)
    return {
      eu,
      todos: eu ? [eu, ...outros] : outros,
      outros,
      nome: (s: Slot) => membros.find((m) => m.slot === s)?.display_name ?? `Pessoa ${s}`,
      porUsuario: (id: string | null | undefined) => membros.find((m) => m.user_id === id),
    }
  }, [membros, meuId])
}

/** Tudo do acervo, já cruzado: o livro, o empréstimo em aberto e as leituras. */
export interface Ficha {
  livro: Livro
  emprestimo: Emprestimo | undefined
  leituras: Leitura[]
  caminho: Lugar[] // do cômodo à prateleira
}

export interface Acervo {
  /** os livros que vocês têm */
  fichas: Ficha[]
  /** lista de desejos: ainda não têm */
  desejos: Ficha[]
  porId: Map<string, Ficha>
  lugares: Lugar[]
  lugarPorId: Map<string, Lugar>
  emprestimos: Emprestimo[]
}

export function caminhoDe(id: string | null, lugarPorId: Map<string, Lugar>): Lugar[] {
  const c: Lugar[] = []
  let atual = id ? lugarPorId.get(id) : undefined
  while (atual && c.length < 3) {
    c.unshift(atual)
    atual = atual.pai_id ? lugarPorId.get(atual.pai_id) : undefined
  }
  return c
}

/** O acervo inteiro, já cruzado, lido do banco do aparelho. */
export async function lerAcervo(): Promise<Acervo> {
  const [livros, lugares, emprestimos, leituras] = await Promise.all([
    banco.livros.filter((l) => !l.deleted).toArray(),
    banco.lugares.filter((l) => !l.deleted).toArray(),
    banco.emprestimos.filter((e) => !e.deleted).toArray(),
    banco.leituras.filter((l) => !l.deleted).toArray(),
  ])
  const lugarPorId = new Map(lugares.map((l) => [l.id, l]))
  const abertos = new Map(emprestimos.filter((e) => !e.devolvido_em).map((e) => [e.livro_id, e]))
  const leiturasPor = new Map<string, Leitura[]>()
  for (const l of leituras) leiturasPor.set(l.livro_id, [...(leiturasPor.get(l.livro_id) ?? []), l])
  const todas = livros
    .sort((a, b) => (b.created_at ?? b.updated_at ?? '').localeCompare(a.created_at ?? a.updated_at ?? ''))
    .map((livro) => ({
      livro,
      emprestimo: abertos.get(livro.id),
      leituras: leiturasPor.get(livro.id) ?? [],
      caminho: caminhoDe(livro.lugar_id, lugarPorId),
    }))
  const fichas = todas.filter((f) => !f.livro.desejo)
  const desejos = todas.filter((f) => f.livro.desejo)
  return { fichas, desejos, porId: new Map(todas.map((f) => [f.livro.id, f])), lugares, lugarPorId, emprestimos }
}

export function useAcervo(): Acervo | undefined {
  return useLiveQuery(lerAcervo, [])
}

/** URL da foto própria da capa (guardada no aparelho ou baixada uma vez). */
export function useFoto(livro: Livro | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  const id = livro?.id
  const tem = livro?.capa_foto
  const versao = livro?.updated_at
  const local = useLiveQuery(() => (id ? banco.fotos.get(id) : undefined), [id, versao])
  useEffect(() => {
    if (!id || !tem) {
      setUrl(null)
      return
    }
    let vivo = true
    let u: string | null = null
    const usar = (b: Blob | null) => {
      if (!vivo || !b) return
      u = URL.createObjectURL(b)
      setUrl(u)
    }
    if (local) usar(local.blob)
    else void fotoDoLivro(id).then(usar)
    return () => {
      vivo = false
      if (u) URL.revokeObjectURL(u)
    }
  }, [id, tem, local])
  return url
}

// Pilha das telas abertas por cima: o botão voltar fecha só a do topo.
const pilha: { marca: string; fechar: { atual: () => void } }[] = []
let ignorar = 0
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignorar > 0) {
      ignorar--
      return
    }
    pilha.pop()?.fechar.atual()
  })
}

/** Volta do Android/navegador fecha a tela aberta por cima, em vez de sair do app. */
export function useVoltar(aberto: boolean, fechar: () => void) {
  const ref = useRef(fechar)
  ref.current = fechar
  useEffect(() => {
    if (!aberto) return
    const marca = Math.random().toString(36).slice(2)
    pilha.push({ marca, fechar: { get atual() { return ref.current } } })
    history.pushState({ tela: marca }, '')
    return () => {
      const i = pilha.findIndex((p) => p.marca === marca)
      if (i >= 0) {
        // fechou pelo app (não pelo voltar): desfaz a entrada no histórico
        pilha.splice(i, 1)
        ignorar++
        history.back()
      }
    }
  }, [aberto])
}
