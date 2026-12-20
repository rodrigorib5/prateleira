import { Check, Gift, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { novoId, salvarLivro } from '../lib/acoes'
import { completar, type Achado } from '../lib/busca-livro'
import type { Acervo, Pessoas } from '../lib/ganchos'
import { classificarAcervo, pedirIndicacao, type Indicacoes } from '../lib/indicar'
import { Capa, CapaImagem } from './Capa'
import { Endereco } from './Endereco'
import { Folha } from './Folha'

interface Props {
  aberta: boolean
  onFechar: () => void
  acervo: Acervo
  pessoas: Pessoas
  onAbrir: (id: string) => void
  /** o acervo como está agora no banco do aparelho (depois de ganhar gêneros) */
  recarregar: () => Promise<Acervo | undefined>
  /** pergunta já feita (ex.: vinda da busca do acervo): pede assim que abre */
  inicial?: string
}

const SUGESTOES = ['fantasia medieval', 'algo curto para ler numa tarde', 'parecido com os que dei 5 estrelas', 'onde está o livro que fala de uma bruxa má?']

/**
 * Perguntar à prateleira. "Gostaria de um livro de fantasia medieval": indica da estante de casa e de fora (para a lista de desejos).
 * "Onde está meu livro que fala de uma bruxa má?": acha o livro de casa pela história e diz onde ele está.
 */
export function Indicar({ aberta, onFechar, acervo, pessoas, onAbrir, recarregar, inicial }: Props) {
  const [pedido, setPedido] = useState('')
  const [fase, setFase] = useState<'parado' | 'classificando' | 'pensando' | 'pronto' | 'limite' | 'erro'>('parado')
  const [r, setR] = useState<Indicacoes | null>(null)
  const [guardados, setGuardados] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (aberta && inicial) void pedir(inicial)
    // só quando abre com uma pergunta pronta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta, inicial])

  async function pedir(texto: string) {
    const t = texto.trim()
    if (t.length < 3) return
    setPedido(t)
    setR(null)
    // na primeira vez, descobre o gênero dos livros que ainda não têm: a indicação da casa fica bem melhor
    const semGenero = acervo.fichas.filter((f) => !f.livro.generos?.length).length
    let atual = acervo
    if (semGenero >= 3) {
      setFase('classificando')
      if ((await classificarAcervo(acervo)) ?? 0) atual = (await recarregar()) ?? acervo
    }
    setFase('pensando')
    const res = await pedirIndicacao(t, atual, pessoas.eu?.slot)
    if (res === 'limite') return setFase('limite')
    if (!res) return setFase('erro')
    setR(res)
    setFase('pronto')
  }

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

  const abrir = (id: string) => {
    onFechar()
    onAbrir(id)
  }

  return (
    <Folha aberta={aberta} titulo="perguntar à prateleira" onFechar={onFechar}>
      {aberta && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void pedir(pedido)
            }}
          >
            <label htmlFor="pedido-indicacao" className="text-[13px] font-semibold text-tinta-2">
              o que você quer ler, ou que livro procura?
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="pedido-indicacao"
                data-foco-inicial
                enterKeyHint="send"
                autoComplete="off"
                maxLength={300}
                value={pedido}
                onChange={(e) => setPedido(e.target.value)}
                placeholder="ex.: fantasia medieval"
                className="h-12 min-w-0 flex-1 bg-folha px-3 text-[17px] ring-1 ring-tinta/25 outline-none placeholder:text-tinta-2 focus:ring-2 focus:ring-v1"
              />
              <button type="submit" disabled={pedido.trim().length < 3 || fase === 'pensando'} className="h-12 bg-tinta px-4 text-[16px] font-semibold text-papel disabled:opacity-40">
                perguntar
              </button>
            </div>
          </form>

          {fase === 'parado' && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SUGESTOES.map((s) => (
                <button key={s} type="button" onClick={() => void pedir(s)} className="h-9 px-3 text-[14px] ring-1 ring-tinta/20 ring-inset">
                  {s}
                </button>
              ))}
            </div>
          )}

          {fase === 'classificando' && (
            <p role="status" className="mt-4 flex items-center gap-2 text-[16px]">
              <Loader2 size={20} className="animate-spin" aria-hidden="true" /> descobrindo o gênero dos livros de casa (só desta vez)…
            </p>
          )}
          {fase === 'pensando' && (
            <p role="status" className="mt-4 flex items-center gap-2 text-[16px]">
              <Loader2 size={20} className="animate-spin" aria-hidden="true" /> olhando as estantes…
            </p>
          )}
          {fase === 'limite' && <p className="mt-4 text-[15px]">As leituras da IA de hoje acabaram. Amanhã tem mais.</p>}
          {fase === 'erro' && <p className="mt-4 text-[15px]">Não deu para pedir agora. Confira a internet e tente de novo.</p>}

          {fase === 'pronto' && r && (
            <div aria-live="polite">
              {r.resposta && <p className="mt-4 text-[16px] leading-snug">{r.resposta}</p>}

              {r.daCasa.length > 0 && (
                <section aria-labelledby="t-da-casa" className="mt-5">
                  <h3 id="t-da-casa" className="border-t-2 border-tinta pt-2 text-[13px] font-semibold text-tinta-2">
                    {r.procura ? 'pode ser este' : 'na estante de vocês'}
                  </h3>
                  <ul className="divide-y divide-filete">
                    {r.daCasa.map(({ id, motivo }) => {
                      const f = acervo.porId.get(id)
                      if (!f) return null
                      return (
                        <li key={id}>
                          <button type="button" onClick={() => abrir(id)} className="flex w-full gap-3 py-3 text-left active:bg-folha">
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
                <section aria-labelledby="t-conhecer" className="mt-5">
                  <h3 id="t-conhecer" className="border-t-2 border-tinta pt-2 text-[13px] font-semibold text-tinta-2">
                    para conhecer
                  </h3>
                  <ul className="divide-y divide-filete">
                    {r.paraConhecer.map(({ achado: a, motivo }) => {
                      const guardado = guardados.has(a.titulo)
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
                              {guardado ? 'na lista de desejos' : 'quero ter'}
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}

              {!r.daCasa.length && !r.paraConhecer.length && <p className="mt-4 text-[15px] text-tinta-2">Nenhuma indicação desta vez. Tente dizer de outro jeito.</p>}

              <button type="button" onClick={() => setFase('parado')} className="mt-5 h-11 text-[15px] font-medium underline underline-offset-4">
                pedir outra coisa
              </button>
            </div>
          )}
        </>
      )}
    </Folha>
  )
}
