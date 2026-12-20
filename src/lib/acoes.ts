import { banco, gravarMeta, lerMeta } from './banco'
import { completar, lerCapaComIA } from './busca-livro'
import { fotoDoLivro, salvar } from './sincronia'
import { hojeISO, ordinal } from './texto'
import type { Emprestimo, Leitura, Livro, Lugar, Slot, TipoLugar } from './tipos'

export const novoId = () => crypto.randomUUID()

export async function salvarLivro(livro: Livro) {
  await salvar('livros', livro)
  if (livro.lugar_id) await gravarMeta('ultimo-lugar', livro.lugar_id)
}

/** Busca autoria, resumo e capa real para um livro que ainda não tem. Tenta uma vez por livro (por aparelho). */
export async function completarLivro(livro: Livro) {
  const semResumo = !livro.sinopse
  const semAutoria = !livro.autores.length
  const semGenero = !livro.generos?.length
  const semCapaReal = !livro.capa_foto && (!livro.capa_url || livro.capa_url.includes('openlibrary.org'))
  if ((!semResumo && !semCapaReal && !semAutoria && !semGenero) || !navigator.onLine) return
  const chave = `completado4:${livro.id}`
  if (await lerMeta(chave)) return
  const novo = await completar({ ...livro, sinopse: livro.sinopse ?? null, generos: livro.generos ?? [] })
  // sem resumo nas bases: se a foto guardada for da contracapa, a sinopse impressa nela serve
  if (!novo.sinopse && livro.capa_foto) {
    const foto = await fotoDoLivro(livro.id).catch(() => null)
    const lido = foto ? await lerCapaComIA(foto) : null
    if (lido && lido !== 'nao-e-livro' && lido.sinopse) novo.sinopse = lido.sinopse
  }
  await gravarMeta(chave, true)
  if (novo.sinopse === livro.sinopse && novo.capa_url === livro.capa_url && novo.autores.length === livro.autores.length && novo.generos.length === (livro.generos?.length ?? 0)) return
  // relê: a outra pessoa (ou você) pode ter editado enquanto buscava
  const atual = await banco.livros.get(livro.id)
  if (!atual || atual.deleted) return
  await salvar('livros', {
    ...atual,
    sinopse: atual.sinopse || novo.sinopse,
    autores: atual.autores.length ? atual.autores : novo.autores,
    generos: atual.generos?.length ? atual.generos : novo.generos,
    editora: atual.editora ?? novo.editora,
    ano: atual.ano ?? novo.ano,
    paginas: atual.paginas ?? novo.paginas,
    capa_url: atual.capa_url === livro.capa_url ? novo.capa_url : atual.capa_url,
  })
}

/** Saiu da lista de desejos: chegou em casa e vai para este lugar. */
export async function chegouEmCasa(livro: Livro, lugarId: string | null) {
  await salvar('livros', { ...livro, desejo: false, lugar_id: lugarId })
  if (lugarId) await gravarMeta('ultimo-lugar', lugarId)
}

/** Troca a foto de vocês pela capa da editora (ex.: a foto era da contracapa). */
export async function usarCapaDaEditora(livro: Livro) {
  await banco.fotos.delete(livro.id)
  await salvar('livros', { ...livro, capa_foto: false })
}

export async function excluirLivro(livro: Livro) {
  await salvar('livros', { ...livro, deleted: true })
  await banco.fotos.delete(livro.id)
}

export async function emprestar(livroId: string, pessoa: string, telefone: string | null) {
  const e: Emprestimo = {
    id: novoId(),
    livro_id: livroId,
    pessoa: pessoa.trim(),
    telefone: telefone?.trim() || null,
    emprestado_em: hojeISO(),
    devolvido_em: null,
    deleted: false,
  }
  await salvar('emprestimos', e)
  if (e.telefone) await gravarMeta(`telefone:${e.pessoa.toLowerCase()}`, e.telefone)
}

export async function devolver(e: Emprestimo) {
  await salvar('emprestimos', { ...e, devolvido_em: hojeISO() })
}

export async function desfazerDevolucao(e: Emprestimo) {
  await salvar('emprestimos', { ...e, devolvido_em: null })
}

export async function salvarLeitura(livroId: string, slot: Slot, mudar: Partial<Pick<Leitura, 'status' | 'estrelas' | 'nota'>>) {
  const id = `${livroId}:${slot}`
  const atual = await banco.leituras.get(id)
  const l: Leitura = {
    id,
    livro_id: livroId,
    slot,
    status: atual?.status ?? null,
    estrelas: atual?.estrelas ?? null,
    nota: atual?.nota ?? null,
    lido_em: atual?.lido_em ?? null,
    deleted: false,
    ...mudar,
  }
  // guarda o dia em que terminou, para a retrospectiva do ano
  if ('status' in mudar) l.lido_em = mudar.status === 'lido' ? (atual?.status === 'lido' ? (atual.lido_em ?? hojeISO()) : hojeISO()) : null
  await salvar('leituras', l)
}

export async function criarLugar(tipo: TipoLugar, paiId: string | null, nome?: string): Promise<Lugar> {
  const irmaos = await banco.lugares.filter((l) => !l.deleted && l.tipo === tipo && l.pai_id === paiId).toArray()
  const ordem = irmaos.reduce((m, l) => Math.max(m, l.ordem), 0) + 1
  const l: Lugar = {
    id: novoId(),
    tipo,
    pai_id: paiId,
    nome: (nome?.trim() || (tipo === 'prateleira' ? `${ordinal(ordem)} prateleira` : tipo === 'estante' ? `estante ${ordem}` : 'cômodo')).slice(0, 60),
    ordem,
    deleted: false,
  }
  await salvar('lugares', l)
  return l
}

export async function renomearLugar(l: Lugar, nome: string) {
  await salvar('lugares', { ...l, nome: nome.trim().slice(0, 60) })
}

/** Apaga o lugar e os de dentro; os livros que estavam lá ficam "sem lugar". */
export async function excluirLugar(l: Lugar) {
  const todos = await banco.lugares.filter((x) => !x.deleted).toArray()
  const ids = new Set([l.id])
  let mudou = true
  while (mudou) {
    mudou = false
    for (const x of todos)
      if (x.pai_id && ids.has(x.pai_id) && !ids.has(x.id)) {
        ids.add(x.id)
        mudou = true
      }
  }
  const livros = await banco.livros.filter((b) => !b.deleted && !!b.lugar_id && ids.has(b.lugar_id)).toArray()
  for (const b of livros) await salvar('livros', { ...b, lugar_id: null })
  for (const x of todos.filter((x) => ids.has(x.id)).reverse()) await salvar('lugares', { ...x, deleted: true })
}

/** Lista de contatos já usados em empréstimos (para sugerir ao digitar). */
export async function pessoasConhecidas(): Promise<{ pessoa: string; telefone: string | null }[]> {
  const todos = await banco.emprestimos.filter((e) => !e.deleted).toArray()
  const m = new Map<string, { pessoa: string; telefone: string | null }>()
  for (const e of todos.sort((a, b) => a.emprestado_em.localeCompare(b.emprestado_em)))
    m.set(e.pessoa.toLowerCase(), {
      pessoa: e.pessoa,
      telefone: e.telefone ?? m.get(e.pessoa.toLowerCase())?.telefone ?? null,
    })
  return [...m.values()]
}
