import { Check, Gift, Lightbulb, Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { novoId, salvarLivro } from '../lib/acoes'
import { repetidos } from '../lib/repetidos'
import { completar, type Achado } from '../lib/busca-livro'
import type { Acervo, Pessoas } from '../lib/ganchos'
import { classificarAcervo, pedirIndicacao, type Indicacoes } from '../lib/indicar'
import { Capa, CapaImagem } from './Capa'
import { Endereco } from './Endereco'

interface Props {
  /** a pergunta feita no campo de busca do acervo */
  pergunta: string
  acervo: Acervo
  pessoas: Pessoas
  onAbrir: (id: string, fila?: string[]) => void
  onFechar: () => void
  /** o acervo como está agora no banco do aparelho (depois de ganhar gêneros) */
  recarregar: () => Promise<Acervo | undefined>
}

/**
 * A resposta da prateleira, logo abaixo do campo de busca.
 * "Um livro de fantasia medieval": indica da estante de casa e de fora (para a lista de desejos).
 * "Onde está meu livro que fala de uma bruxa má?": acha o livro de casa pela história e diz onde ele está.
 */
export function Indicar({ pergunta, acervo, pessoas, onAbrir, onFechar, recarregar }: Props) {
  const [fase, setFase] = useState<'classificando' | 'pensando' | 'pronto' | 'limite' | 'erro'>('pensando')
  const [r, setR] = useState<Indicacoes | null>(null)
  const [guardados, setGuardados] = useState<Set<string>>(new Set())

  useEffect(() => {
    let vivo = true
    ;(async () => {
      setR(null)
      // na primeira vez, descobre o gênero dos livros que ainda não têm: a resposta fica bem melhor
      let atual = acervo
      if (acervo.fichas.filter((f) => !f.livro.generos?.length).length >= 3) {
        setFase('classificando')
        if ((await classificarAcervo(acervo)) ?? 0) atual = (await recarregar()) ?? acervo
      }
      if (!vivo) return
      setFase('pensando')
      const res = await pedirIndicacao(pergunta, atual, pessoas.eu?.slot)
      if (!vivo) return
      if (res === 'limite') return setFase('limite')
      if (!res) return setFase('erro')
      setR(res)
      setFase('pronto')
    })()
    return () => {
      vivo = false
    }
    // uma vez por pergunta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pergunta])

  async function queroTer(a: Achado) {
    setGuardados((g) => new Set(g).add(a.titulo))
    const dados = await completar({ ...a, sinopse: a.sinopse })
    await salvarLivro({
      id: novoId(),
      isbn: dados.isbn,
      titulo: dados.titulo,
      subtitulo: dados.subtitulo,
      autores: dados.autores,
      traducao: [],
      generos: dados.generos,
      editora: dados.editora,
      ano: dados.ano,
      paginas: dados.paginas,
      altura_cm: dados.altura_cm,
      capa_url: dados.capa_url,
      sinopse: dados.sinopse,
      capa_foto: false,
      lugar_id: null,
      desejo: true,
      notas: null,
      deleted: false,
    })
  }

  return (
    <section aria-label="Resposta da prateleira" className="mb-6 border-t-2 border-tinta pt-2">
      <div className="flex items-start justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 pt-2 text-[13px] font-semibold text-tinta-2">
          <Lightbulb size={15} aria-hidden="true" className="shrink-0" /> a prateleira responde
        </p>
        <button type="button" onClick={onFechar} aria-label="Fechar a resposta" className="-mr-2 grid h-10 w-10 shrink-0 place-items-center text-tinta-2">
          <X size={20} />
        </button>
      </div>

      {fase === 'classificando' && (
        <p role="status" className="mt-1 flex items-center gap-2 text-[16px]">
          <Loader2 size={20} className="animate-spin" aria-hidden="true" /> descobrindo o gênero dos livros de casa (só desta vez)…
        </p>
      )}
      {fase === 'pensando' && (
        <p role="status" className="mt-1 flex items-center gap-2 text-[16px]">
          <Loader2 size={20} className="animate-spin" aria-hidden="true" /> olhando as estantes…
        </p>
      )}
      {fase === 'limite' && <p className="mt-1 text-[15px]">As perguntas à IA de hoje acabaram. Amanhã tem mais.</p>}
      {fase === 'erro' && <p className="mt-1 text-[15px]">Não deu para perguntar agora. Confira a internet e tente de novo.</p>}

      {fase === 'pronto' && r && (
        <div aria-live="polite">
          {r.resposta && <p className="mt-1 text-[16px] leading-snug">{r.resposta}</p>}

          {r.daCasa.length > 0 && (
            <section aria-labelledby="t-da-casa" className="mt-4">
              <h3 id="t-da-casa" className="text-[13px] font-semibold text-tinta-2">
                {r.procura ? (r.daCasa.length > 1 ? `podem ser estes (${r.daCasa.length})` : 'pode ser este') : `na estante de vocês (${r.daCasa.length})`}
              </h3>
              <ul className="divide-y divide-filete">
                {r.daCasa.map(({ id, motivo }) => {
                  const f = acervo.porId.get(id)
                  if (!f) return null
                  return (
                    <li key={id}>
                      <button type="button" onClick={() => onAbrir(id, r.daCasa.map((l) => l.id))} className="flex w-full gap-3 py-3 text-left active:bg-folha">
                        <Capa livro={f.livro} className="w-14 shrink-0" />
                        <span className="min-w-0">
                          <span className="block text-[16px] leading-tight font-medium">{f.livro.titulo}</span>
                          <span className="block truncate text-[13px] text-tinta-2">{f.livro.autores[0]}</span>
                          <span className="mt-1 block text-[14px] leading-snug">{motivo}</span>
                          {f.emprestimo ? (
                            <span className="mt-1 block text-[13px] font-semibold text-fora-tinta">com {f.emprestimo.pessoa.toLowerCase()}</span>
                          ) : (
                            <Endereco caminho={f.caminho} compacto className="mt-1 text-[13px] text-tinta-2" />
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {r.paraConhecer.length > 0 && (
            <section aria-labelledby="t-conhecer" className="mt-4">
              <h3 id="t-conhecer" className="text-[13px] font-semibold text-tinta-2">
                para conhecer
              </h3>
              <ul className="divide-y divide-filete">
                {r.paraConhecer.map(({ achado: a, motivo }) => {
                  const jaTem = repetidos({ ...a, colecao: null, volume: null }, [...acervo.fichas, ...acervo.desejos])[0]?.ficha
                  const guardado = guardados.has(a.titulo) || !!jaTem
                  return (
                    <li key={a.titulo} className="flex gap-3 py-3">
                      <CapaImagem id={a.titulo} titulo={a.titulo} autor={a.autores[0]} url={a.capa_url} className="w-14 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] leading-tight font-medium">{a.titulo}</p>
                        <p className="truncate text-[13px] text-tinta-2">{[a.autores[0], a.ano].filter(Boolean).join(' · ')}</p>
                        <p className="mt-1 text-[14px] leading-snug">{motivo}</p>
                        <button
                          type="button"
                          disabled={guardado}
                          onClick={() => void queroTer(a)}
                          className={`mt-2 flex h-10 items-center gap-1.5 px-3 text-[14px] font-medium ${guardado ? 'text-tinta-2' : 'ring-1 ring-tinta ring-inset'}`}
                        >
                          {guardado ? <Check size={16} aria-hidden="true" /> : <Gift size={16} aria-hidden="true" />}
                          {jaTem && !jaTem.livro.desejo ? 'já está no acervo' : guardado ? 'na lista de desejos' : 'quero ter'}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {!r.daCasa.length && !r.paraConhecer.length && <p className="mt-2 text-[15px] text-tinta-2">Nada desta vez. Tente dizer de outro jeito.</p>}
        </div>
      )}
    </section>
  )
}
