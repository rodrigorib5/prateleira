import type { RealtimeChannel } from '@supabase/supabase-js'
import { banco, gravarMeta, lerMeta } from './banco'
import { supabase } from './supabase'
import type { Lar, Linha, Membro, Tabela } from './tipos'

const TABELAS: Tabela[] = ['lugares', 'livros', 'emprestimos', 'leituras']

// Campos que o servidor carimba e o cliente não manda.
// created_at vai: é o dia do cadastro no aparelho (vale mesmo offline); o servidor só aceita na criação.
const SO_SERVIDOR = ['household_id', 'created_by', 'updated_by', 'updated_at', '_pendente']

type Ouvinte = (estado: EstadoSincronia) => void
export interface EstadoSincronia {
  online: boolean
  pendentes: number
  sincronizando: boolean
  ultimoErro: string | null
}

let estado: EstadoSincronia = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pendentes: 0,
  sincronizando: false,
  ultimoErro: null,
}
const ouvintes = new Set<Ouvinte>()

function publicar(parcial: Partial<EstadoSincronia>) {
  estado = { ...estado, ...parcial }
  ouvintes.forEach((o) => o(estado))
}

export function ouvirSincronia(o: Ouvinte) {
  ouvintes.add(o)
  o(estado)
  return () => ouvintes.delete(o)
}

async function contarPendentes() {
  const [linhas, fotos] = await Promise.all([banco.saida.count(), banco.fotos.where('pendente').equals(1).count()])
  publicar({ pendentes: linhas + fotos })
}

/** Grava localmente na hora e enfileira para o servidor. */
export async function salvar<T extends Linha>(tabela: Tabela, linha: T) {
  const local = { ...linha, _pendente: 1 as const, updated_at: new Date().toISOString() }
  const enviar: Record<string, unknown> = { ...linha }
  for (const c of SO_SERVIDOR) delete enviar[c]
  await banco.transaction('rw', banco.table(tabela), banco.saida, async () => {
    const atual = await banco.table(tabela).get(linha.id)
    // linha nova: a data de cadastro é a de agora, neste aparelho, e vai junto para o servidor
    const criado = atual?.created_at ?? linha.created_at ?? local.updated_at
    await banco.table(tabela).put({ ...atual, ...local, created_at: criado })
    await banco.saida.add({ tabela, id: linha.id, linha: { ...enviar, created_at: criado } })
  })
  void contarPendentes()
  void enviarFila()
}

/** Guarda a foto da capa no aparelho e agenda o envio. */
export async function guardarFoto(livroId: string, blob: Blob) {
  await banco.fotos.put({ livro_id: livroId, blob, pendente: 1 })
  void contarPendentes()
  void enviarFila()
}

let enviando: Promise<void> | null = null
let deNovo = false

export function enviarFila(): Promise<void> {
  // chegou coisa nova durante um envio (ex.: a foto logo depois do livro): passa a fila mais uma vez no fim
  if (enviando) {
    deNovo = true
    return enviando
  }
  enviando = (async () => {
    do {
      deNovo = false
      await enviarFilaAgora()
    } while (deNovo)
  })().finally(() => {
    enviando = null
  })
  return enviando
}

const erroDeRede = (e: { code?: string; message?: string } | null) => !e?.code || !!e.message?.match(/fetch|network|Load failed/i)

async function enviarFilaAgora() {
  if (!navigator.onLine) return
  const { data } = await supabase.auth.getSession()
  if (!data.session) return
  publicar({ sincronizando: true })
  try {
    for (;;) {
      const proxima = await banco.saida.orderBy('seq').first()
      if (!proxima) break
      const { data: volta, error } = await supabase.from(proxima.tabela).upsert(proxima.linha).select().single()
      if (error) {
        // Sem rede: tenta depois. Erro do servidor (regra/validação): descarta para não travar a fila.
        if (erroDeRede(error)) {
          publicar({ ultimoErro: 'Sem conexão. Tudo salvo no aparelho.' })
          return
        }
        console.error('descartado', proxima, error)
        publicar({ ultimoErro: 'Uma alteração não pôde ser salva no servidor.' })
        await banco.saida.delete(proxima.seq!)
        continue
      }
      await banco.transaction('rw', banco.table(proxima.tabela), banco.saida, async () => {
        await banco.saida.delete(proxima.seq!)
        const aindaNaFila = await banco.saida.where('id').equals(proxima.id).count()
        if (!aindaNaFila) await banco.table(proxima.tabela).put({ ...volta, _pendente: 0 })
      })
      publicar({ ultimoErro: null })
    }
    await enviarFotos()
  } catch (e) {
    console.warn('fila parada', e)
  } finally {
    publicar({ sincronizando: false })
    void contarPendentes()
  }
}

async function enviarFotos() {
  const lar = (await banco.lar.toArray())[0]
  if (!lar) return
  const fotos = await banco.fotos.where('pendente').equals(1).toArray()
  for (const f of fotos) {
    // o livro precisa já existir no servidor (a fila de linhas vai antes)
    const livro = await banco.livros.get(f.livro_id)
    if (!livro || livro._pendente) continue
    const { error } = await supabase.storage
      .from('capas')
      .upload(`${lar.id}/${f.livro_id}.webp`, f.blob, { upsert: true, contentType: f.blob.type || 'image/webp' })
    if (error) {
      if (erroDeRede(error as { message?: string })) return
      console.error('foto não subiu', error)
      continue
    }
    await banco.fotos.update(f.livro_id, { pendente: 0 })
  }
}

const baixando = new Map<string, Promise<Blob | null>>()

/** Foto da capa: do aparelho, ou baixa uma vez do servidor e guarda. */
export function fotoDoLivro(livroId: string): Promise<Blob | null> {
  const ja = baixando.get(livroId)
  if (ja) return ja
  const p = (async () => {
    const local = await banco.fotos.get(livroId)
    if (local) return local.blob
    const lar = (await banco.lar.toArray())[0]
    if (!lar || !navigator.onLine) return null
    const { data, error } = await supabase.storage.from('capas').download(`${lar.id}/${livroId}.webp`)
    if (error || !data) return null
    await banco.fotos.put({ livro_id: livroId, blob: data, pendente: 0 })
    return data
  })().finally(() => baixando.delete(livroId))
  baixando.set(livroId, p)
  return p
}

/** Aplica uma linha vinda do servidor, sem atropelar edição local ainda na fila. */
async function aplicar(tabela: Tabela, linha: Linha) {
  await banco.transaction('rw', [banco.table(tabela), banco.saida, banco.fotos], async () => {
    const naFila = await banco.saida.where('id').equals(linha.id).count()
    if (naFila) return
    const antes = tabela === 'livros' ? await banco.livros.get(linha.id) : undefined
    await banco.table(tabela).put({ ...linha, _pendente: 0 })
    // a outra pessoa trocou a foto: descarta a cópia antiga deste aparelho
    if (antes && antes.updated_at !== linha.updated_at && antes.updated_by !== linha.updated_by) {
      const f = await banco.fotos.get(linha.id)
      if (f && !f.pendente) await banco.fotos.delete(linha.id)
    }
  })
}

async function puxarTabela(tabela: Tabela) {
  const chave = `cursor:${tabela}`
  const cursor = await lerMeta<string>(chave)
  // 5 s de sobreposição para não perder transações que gravaram fora de ordem.
  // Páginas de 1000 por posição dentro da mesma janela: muitas linhas podem ter o mesmo updated_at
  // (gravadas juntas), e avançar só pelo updated_at repetiria a mesma página para sempre.
  const desde = cursor ? new Date(Date.parse(cursor) - 5000).toISOString() : null
  const PAGINA = 1000
  let ultimo: string | null = null
  for (let de = 0; ; de += PAGINA) {
    let q = supabase.from(tabela).select('*').order('updated_at', { ascending: true }).order('id', { ascending: true }).range(de, de + PAGINA - 1)
    if (desde) q = q.gt('updated_at', desde)
    const { data, error } = await q
    if (error) throw error
    for (const linha of data as Linha[]) await aplicar(tabela, linha)
    if (data.length) ultimo = (data[data.length - 1] as Linha).updated_at ?? null
    if (data.length < PAGINA) break
  }
  if (ultimo) await gravarMeta(chave, ultimo)
}

export async function puxarLar(): Promise<Lar | null> {
  const { data: membros, error } = await supabase.from('members').select('user_id, household_id, slot, display_name')
  if (error) throw error
  await banco.transaction('rw', banco.members, async () => {
    await banco.members.clear()
    await banco.members.bulkPut(membros as Membro[])
  })
  const { data: lar } = await supabase.from('households').select('id, invite_code').maybeSingle()
  await banco.transaction('rw', banco.lar, async () => {
    await banco.lar.clear()
    if (lar) await banco.lar.put(lar as Lar)
  })
  return (lar as Lar) ?? null
}

export async function puxar() {
  if (!navigator.onLine) return
  const { data } = await supabase.auth.getSession()
  if (!data.session) return
  publicar({ sincronizando: true })
  try {
    await enviarFila()
    await puxarLar()
    for (const t of TABELAS) await puxarTabela(t)
    publicar({ ultimoErro: null })
  } catch (e) {
    console.warn('puxar falhou', e)
  } finally {
    publicar({ sincronizando: false })
  }
}

let canal: RealtimeChannel | null = null

export function ligarTempoReal(lar: string) {
  if (canal) return
  let c = supabase.channel(`lar:${lar}`)
  for (const t of TABELAS) {
    c = c.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `household_id=eq.${lar}` }, (p) => {
      if (p.new && 'id' in p.new) void aplicar(t, p.new as Linha)
    })
  }
  canal = c
    .on('postgres_changes', { event: '*', schema: 'public', table: 'members', filter: `household_id=eq.${lar}` }, () => {
      void puxarLar()
    })
    .subscribe((status) => {
      // ao reconectar, busca o que perdeu enquanto estava fora
      if (status === 'SUBSCRIBED') void puxar()
    })
}

export async function desligarTempoReal() {
  if (canal) await supabase.removeChannel(canal)
  canal = null
}

let iniciado = false

export function iniciarSincronia() {
  if (iniciado) return
  iniciado = true
  const online = () => {
    publicar({ online: true })
    void puxar()
  }
  window.addEventListener('online', online)
  window.addEventListener('offline', () => publicar({ online: false }))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void puxar()
  })
  void contarPendentes()
}
