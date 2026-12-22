import { ArrowLeft, ChevronLeft, ChevronRight, Gift, MapPin, MessageCircle, Pencil, Star, Trash2, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Capa } from '../componentes/Capa'
import { Endereco } from '../componentes/Endereco'
import { EscolherLugar } from '../componentes/EscolherLugar'
import { Folha } from '../componentes/Folha'
import { FormLivro } from '../componentes/FormLivro'
import { chegouEmCasa, completarLivro, usarCapaDaEditora, desfazerDevolucao, devolver, emprestar, excluirLivro, pessoasConhecidas, salvarLeitura, salvarLivro } from '../lib/acoes'
import { corPessoa } from '../lib/cores'
import { colecaoDe, mesmaColecao, nomesDeColecoes, rotuloColecao } from '../lib/colecoes'
import { useFoto, type Acervo, type Pessoas } from '../lib/ganchos'
import { guardarFoto } from '../lib/sincronia'
import { dataCurta, diaLocal, haQuanto, linkCobranca } from '../lib/texto'
import type { Leitura, Slot, StatusLeitura } from '../lib/tipos'
import type { Lado } from './FichasEmFila'

interface Props {
  id: string
  /** 0 = a ficha aberta; -1 e 1 = as vizinhas, que só aparecem enquanto se passa de um livro a outro */
  lado: 0 | Lado
  acervo: Acervo
  pessoas: Pessoas
  onFechar: () => void
  /** abre outro livro (os volumes da mesma coleção) */
  onAbrir?: (id: string, fila?: string[]) => void
  /** há outros livros na lista: botões de anterior e próximo */
  passar?: { anterior: boolean; proximo: boolean; ir: (lado: Lado) => void }
}

export function Livro({ id, lado, acervo, pessoas, onFechar, onAbrir, passar }: Props) {
  const ficha = acervo.porId.get(id)
  const [editando, setEditando] = useState(false)
  const [movendo, setMovendo] = useState(false)
  const [chegando, setChegando] = useState(false)
  const [emprestando, setEmprestando] = useState(false)
  const fotoUrl = useFoto(ficha?.livro)
  const [resumoAberto, setResumoAberto] = useState(false)
  const [ampliada, setAmpliada] = useState(false)
  // livros cadastrados antes (ou sem resumo/capa): tenta completar uma vez ao abrir a ficha
  // (espera um pouco: quem só passa pelo livro, folheando, não gasta consulta nem IA)
  useEffect(() => {
    if (!ficha || lado) return
    const t = setTimeout(() => void completarLivro(ficha.livro), 600)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, lado])

  // cada ficha é uma página do trilho; dentro dela só se rola para cima e para baixo
  const pagina = {
    'data-atual': lado ? undefined : '',
    inert: lado !== 0,
    tabIndex: -1,
    style: { left: `${lado * 100}%` },
  }
  const classePagina = 'absolute top-0 h-full w-full touch-pan-y bg-papel shadow-[0_0_0_1px_var(--filete)] outline-none'

  if (!ficha)
    return (
      <div {...pagina} className={`${classePagina} grid place-items-center p-6 text-center`}>
        <div>
          <p className="text-[20px] font-semibold">este livro saiu do acervo.</p>
          <button type="button" onClick={onFechar} className="mt-4 h-12 bg-tinta px-5 text-papel">
            voltar
          </button>
        </div>
      </div>
    )

  const { livro, emprestimo, caminho } = ficha
  const historico = acervo.emprestimos.filter((e) => e.livro_id === id && e.devolvido_em).sort((a, b) => b.emprestado_em.localeCompare(a.emprestado_em))
  const leituraDe = (s: Slot) => ficha.leituras.find((l) => l.slot === s)
  const colecao = mesmaColecao(acervo, livro)
  // quem cadastrou: linha ainda só no aparelho não tem created_by, então foi quem está aqui
  const cadastrou = !livro.created_by ? pessoas.eu : pessoas.porUsuario(livro.created_by)
  const slots: Slot[] = pessoas.todos.map((m) => m.slot)

  return (
    <div {...pagina} className={`${classePagina} overflow-y-auto`}>
      <header className="pt-seguro sticky top-0 z-10 flex h-[calc(56px+max(env(safe-area-inset-top),12px))] items-end border-b border-filete bg-papel px-2 pb-1">
        <button type="button" onClick={onFechar} aria-label="Voltar" className="grid h-11 w-11 place-items-center">
          <ArrowLeft size={24} />
        </button>
        <div className="flex-1" />
        {passar && (
          <>
            <button type="button" data-passar="-1" disabled={!passar.anterior} onClick={() => passar.ir(-1)} aria-label="Livro anterior" className="grid h-11 w-11 place-items-center disabled:opacity-30">
              <ChevronLeft size={24} />
            </button>
            <button type="button" data-passar="1" disabled={!passar.proximo} onClick={() => passar.ir(1)} aria-label="Próximo livro" className="grid h-11 w-11 place-items-center disabled:opacity-30">
              <ChevronRight size={24} />
            </button>
          </>
        )}
        <button type="button" onClick={() => setEditando(true)} className="flex h-11 items-center gap-1.5 px-3 text-[15px] font-medium">
          <Pencil size={17} aria-hidden="true" /> editar
        </button>
        <button
          type="button"
          aria-label="Excluir do acervo"
          onClick={() => {
            if (confirm(`Tirar “${livro.titulo}” do acervo?`)) {
              void excluirLivro(livro)
              onFechar()
            }
          }}
          className="grid h-11 w-11 place-items-center text-tinta-2"
        >
          <Trash2 size={19} />
        </button>
      </header>

      <main className="mx-auto max-w-[640px] px-4 pt-5 pb-16">
        <div className="flex gap-4">
          <div className="w-[38%] shrink-0">
            {fotoUrl || livro.capa_url ? (
              <button type="button" onClick={() => setAmpliada(true)} aria-label="Ver a capa ampliada" className="block w-full cursor-zoom-in">
                <Capa livro={livro} className={emprestimo ? 'opacity-50' : ''} />
              </button>
            ) : (
              <Capa livro={livro} className={emprestimo ? 'opacity-50' : ''} />
            )}
            {livro.capa_foto && livro.capa_url && (
              <button
                type="button"
                onClick={() => void usarCapaDaEditora(livro)}
                className="mt-1 h-10 w-full text-[13px] font-medium underline underline-offset-4"
              >
                usar a capa da editora
              </button>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] leading-[1.05] font-semibold tracking-[-0.015em] [overflow-wrap:anywhere]">{livro.titulo}</h1>
            {livro.subtitulo && <p className="mt-1 text-[16px] leading-snug text-tinta-2">{livro.subtitulo}</p>}
            {livro.colecao && <p className="mt-1 text-[14px] font-semibold">{rotuloColecao(livro)}</p>}
            <p className="mt-2 text-[16px]">{livro.autores.join(', ') || 'autoria não informada'}</p>
            {!!livro.traducao?.length && <p className="mt-0.5 text-[14px] text-tinta-2">tradução de {livro.traducao.join(', ')}</p>}
            {livro.editora && <p className="mt-0.5 text-[14px] text-tinta-2">editora {livro.editora}</p>}
            {!!livro.generos?.length && <p className="mt-2 text-[14px] font-medium">{livro.generos.join(' · ')}</p>}
            <p className="mt-2 text-[14px] leading-snug text-tinta-2">
              {[livro.ano, livro.paginas && `${livro.paginas} p.`].filter(Boolean).join(' · ')}
              {livro.isbn && (
                <>
                  <br />
                  isbn {livro.isbn}
                </>
              )}
            </p>
            {livro.created_at && (
              <p className="mt-2 text-[13px] text-tinta-2">
                {livro.desejo ? 'na lista desde' : 'cadastrado em'} {dataCurta(diaLocal(livro.created_at))}
                {cadastrou && ` por ${cadastrou.display_name.toLowerCase()}`}
              </p>
            )}
          </div>
        </div>

        {livro.sinopse && (
          <section aria-label="Resumo" className="mt-5">
            <p className={`text-[16px] leading-relaxed ${resumoAberto ? '' : 'line-clamp-4'}`}>{livro.sinopse}</p>
            {livro.sinopse.length > 220 && (
              <button type="button" onClick={() => setResumoAberto(!resumoAberto)} className="mt-1 h-9 text-[14px] font-medium underline underline-offset-4">
                {resumoAberto ? 'menos' : 'ler o resumo todo'}
              </button>
            )}
          </section>
        )}

        {livro.desejo && (
          <section aria-labelledby="t-desejo" className="mt-7 border-t-2 border-tinta pt-3">
            <h2 id="t-desejo" className="flex items-center gap-2 text-[22px] leading-none font-semibold">
              <Gift size={22} aria-hidden="true" /> quero ter
            </h2>
            <p className="mt-2 text-[15px] text-tinta-2">Ainda não está em casa. Quando chegar, escolha a prateleira e ele entra no acervo.</p>
            <button type="button" onClick={() => setChegando(true)} className="mt-4 h-12 w-full bg-tinta text-[16px] font-semibold text-papel">
              chegou: guardar na estante
            </button>
          </section>
        )}

        {/* Onde está / com quem está */}
        {!livro.desejo && <section aria-labelledby="t-onde" className="mt-7 border-t-2 border-tinta pt-1">
          {/* o bloco laranja e a escada já se explicam: o título fica só para leitor de tela */}
          <h2 id="t-onde" className="sr-only">
            {emprestimo ? 'com quem está' : 'onde está'}
          </h2>
          {emprestimo ? (
            <div className="mt-2 bg-fora p-4 text-[#121212]">
              <p className="text-[28px] leading-none font-semibold">com {emprestimo.pessoa.toLowerCase()}</p>
              <p className="mt-2 text-[15px]">
                desde {dataCurta(emprestimo.emprestado_em)} · {haQuanto(emprestimo.emprestado_em)}
              </p>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => void devolver(emprestimo)} className="h-12 flex-1 bg-[#121212] text-[16px] font-semibold text-[#f5f5f2]">
                  voltou para casa
                </button>
                {emprestimo.telefone && (
                  <a
                    href={linkCobranca(emprestimo.telefone, emprestimo.pessoa, livro.titulo, emprestimo.emprestado_em)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-12 flex-1 items-center justify-center gap-1.5 text-[16px] font-semibold ring-2 ring-[#121212] ring-inset"
                  >
                    <MessageCircle size={18} aria-hidden="true" /> cobrar
                  </a>
                )}
              </div>
              <p className="mt-3 text-[13px]">Lugar dele em casa: {caminho.map((l) => l.nome.toLowerCase()).join(' › ') || 'sem lugar'}</p>
            </div>
          ) : (
            <>
              <Endereco caminho={caminho} className="mt-2 text-[22px]" />
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setMovendo(true)} className="flex h-12 flex-1 items-center justify-center gap-1.5 text-[16px] font-medium ring-1 ring-tinta ring-inset">
                  <MapPin size={18} aria-hidden="true" /> mudar de lugar
                </button>
                <button type="button" onClick={() => setEmprestando(true)} className="h-12 flex-1 bg-tinta text-[16px] font-semibold text-papel">
                  emprestar
                </button>
              </div>
            </>
          )}
        </section>}

        {colecao.length > 1 && (
          <section aria-labelledby="t-colecao" className="mt-8">
            <h2 id="t-colecao" className="border-t-2 border-tinta pt-3 text-[22px] leading-none font-semibold">
              nesta coleção
            </h2>
            <p className="mt-1 text-[14px] text-tinta-2">
              {colecaoDe(livro)?.nome} · {colecao.length} livros
            </p>
            <ul className="mt-1 divide-y divide-filete">
              {colecao.map((f) => {
                const este = f.livro.id === id
                const conteudo = (
                  <>
                    <Capa livro={f.livro} className="w-11 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[16px] leading-tight ${este ? 'font-semibold' : 'font-medium'}`}>
                        {f.livro.volume != null && <span className="text-tinta-2">{f.livro.volume}. </span>}
                        {f.livro.titulo}
                        {este && <span className="font-normal text-tinta-2"> (este)</span>}
                      </span>
                      {f.livro.desejo ? (
                        <span className="mt-0.5 block text-[13px] font-medium text-tinta-2">quero ter</span>
                      ) : f.emprestimo ? (
                        <span className="mt-0.5 block text-[13px] font-semibold text-fora-tinta">com {f.emprestimo.pessoa.toLowerCase()}</span>
                      ) : (
                        <Endereco caminho={f.caminho} compacto className="mt-0.5 text-[13px] text-tinta-2" />
                      )}
                    </span>
                  </>
                )
                return (
                  <li key={f.livro.id}>
                    {este || !onAbrir ? (
                      <div className="flex items-center gap-3 py-2.5">{conteudo}</div>
                    ) : (
                      <button type="button" onClick={() => onAbrir(f.livro.id, colecao.map((c) => c.livro.id))} className="flex w-full items-center gap-3 py-2.5 text-left active:bg-folha">
                        {conteudo}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {/* Leitura de cada um */}
        <section aria-labelledby="t-leitura" className="mt-8">
          <h2 id="t-leitura" className="border-t-2 border-tinta pt-3 text-[22px] leading-none font-semibold">
            leitura
          </h2>
          {slots.map((s) => (
            <BlocoLeitura key={s} livroId={id} slot={s} nome={pessoas.nome(s)} minha={s === pessoas.eu?.slot} leitura={leituraDe(s)} />
          ))}
        </section>

        {historico.length > 0 && (
          <section aria-labelledby="t-hist" className="mt-8">
            <h2 id="t-hist" className="border-t-2 border-tinta pt-3 text-[22px] leading-none font-semibold">
              já esteve com
            </h2>
            <ul className="mt-1 divide-y divide-filete">
              {historico.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 py-2.5">
                  <span>
                    <span className="text-[16px] line-through decoration-1">{e.pessoa}</span>
                    <span className="block text-[13px] text-tinta-2">
                      {dataCurta(e.emprestado_em)} – {dataCurta(e.devolvido_em!)}
                    </span>
                  </span>
                  {!emprestimo && historico[0].id === e.id && (
                    <button type="button" onClick={() => void desfazerDevolucao(e)} className="flex h-10 items-center gap-1 text-[13px] text-tinta-2">
                      <Undo2 size={15} aria-hidden="true" /> não voltou
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <EscolherLugar
        aberta={chegando}
        lugares={acervo.lugares}
        atual={null}
        onEscolher={(l) => {
          void chegouEmCasa(livro, l)
          setChegando(false)
        }}
        onFechar={() => setChegando(false)}
      />

      {ampliada && <CapaAmpliada url={(fotoUrl ?? livro.capa_url)!} titulo={livro.titulo} onFechar={() => setAmpliada(false)} />}

      <EscolherLugar
        aberta={movendo}
        lugares={acervo.lugares}
        atual={livro.lugar_id}
        onEscolher={(l) => {
          void salvarLivro({ ...livro, lugar_id: l })
          setMovendo(false)
        }}
        onFechar={() => setMovendo(false)}
      />

      <FolhaEmprestar aberta={emprestando} titulo={livro.titulo} onFechar={() => setEmprestando(false)} onEmprestar={(p, t) => void emprestar(id, p, t).then(() => setEmprestando(false))} />

      <Folha aberta={editando} titulo="editar livro" onFechar={() => setEditando(false)}>
        {editando && (
          <FormLivro
            id={id}
            inicial={livro}
            fotoAtualUrl={fotoUrl}
            lugarId={livro.lugar_id}
            lugares={acervo.lugares}
            rotuloSalvar="salvar"
            semLugar={!!livro.desejo}
            colecoes={nomesDeColecoes(acervo)}
            onSalvar={(d, l, f) => {
              void salvarLivro({ ...livro, ...d, lugar_id: l, capa_foto: livro.capa_foto || !!f })
              if (f) void guardarFoto(id, f)
              setEditando(false)
            }}
            onCancelar={() => setEditando(false)}
          />
        )}
      </Folha>
    </div>
  )
}

/** A capa em tela cheia. Toque (ou Esc) fecha. */
function CapaAmpliada({ url, titulo, onFechar }: { url: string; titulo: string; onFechar: () => void }) {
  const fechar = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    fechar.current?.focus()
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onFechar])
  return (
    <div role="dialog" aria-modal="true" aria-label={`Capa de ${titulo}`} onClick={onFechar} className="capa-ampliada fixed inset-0 z-50 flex items-center justify-center bg-[#121212]/95 p-4">
      <img src={url} alt={`Capa de ${titulo}`} referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain shadow-[0_12px_40px_rgb(0_0_0/0.5)]" />
      <button ref={fechar} type="button" onClick={onFechar} aria-label="Fechar" className="pt-seguro absolute top-0 right-2 grid h-14 w-14 place-items-center text-[#f5f5f2]">
        <X size={26} />
      </button>
    </div>
  )
}

const STATUS: { id: StatusLeitura; rotulo: string }[] = [
  { id: 'quero', rotulo: 'quero ler' },
  { id: 'lendo', rotulo: 'lendo' },
  { id: 'lido', rotulo: 'lido' },
]

function BlocoLeitura({ livroId, slot, nome, minha, leitura }: { livroId: string; slot: Slot; nome: string; minha: boolean; leitura: Leitura | undefined }) {
  const [nota, setNota] = useState(leitura?.nota ?? '')
  useEffect(() => setNota(leitura?.nota ?? ''), [leitura?.nota])
  const cor = corPessoa(slot)

  if (!minha) {
    return (
      <div className="mt-3 border-b border-filete pb-3">
        <p className="text-[15px] font-semibold" style={{ color: cor }}>
          {nome.toLowerCase()}
        </p>
        <p className="mt-0.5 text-[16px]">
          {leitura?.status ? STATUS.find((x) => x.id === leitura.status)!.rotulo : 'nada marcado'}
          {leitura?.estrelas ? ` · ${leitura.estrelas} de 5` : ''}
        </p>
        {leitura?.nota && <p className="mt-1 text-[15px] whitespace-pre-line text-tinta-2">“{leitura.nota}”</p>}
      </div>
    )
  }

  return (
    <div className="mt-3 border-b border-filete pb-4">
      <p className="text-[15px] font-semibold" style={{ color: cor }}>
        {nome.toLowerCase()} (você)
      </p>
      <div role="group" aria-label="Sua leitura" className="mt-2 grid grid-cols-3 gap-1">
        {STATUS.map((s) => {
          const ativo = leitura?.status === s.id
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => void salvarLeitura(livroId, slot, { status: ativo ? null : s.id })}
              style={ativo ? { background: cor } : undefined}
              className={`h-11 text-[15px] font-medium ${ativo ? 'text-papel' : 'ring-1 ring-tinta/25 ring-inset'}`}
            >
              {s.rotulo}
            </button>
          )
        })}
      </div>
      <div role="group" aria-label="Sua avaliação" className="mt-3 flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} de 5`}
            aria-pressed={leitura?.estrelas === n}
            onClick={() => void salvarLeitura(livroId, slot, { estrelas: leitura?.estrelas === n ? null : n })}
            className="grid h-11 w-11 place-items-center"
          >
            <Star size={24} strokeWidth={1.75} style={(leitura?.estrelas ?? 0) >= n ? { color: cor } : undefined} className={(leitura?.estrelas ?? 0) >= n ? 'fill-current' : 'text-tinta-2'} />
          </button>
        ))}
      </div>
      <label htmlFor={`nota-${livroId}`} className="mt-2 block text-[13px] font-semibold text-tinta-2">
        sua nota
      </label>
      <textarea
        id={`nota-${livroId}`}
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        onBlur={() => nota !== (leitura?.nota ?? '') && void salvarLeitura(livroId, slot, { nota: nota.trim() || null })}
        rows={3}
        placeholder="o que achou, trechos, para quem indicaria…"
        className="mt-1 w-full resize-y bg-folha p-3 text-[16px] ring-1 ring-tinta/25 outline-none placeholder:text-tinta-2 focus:ring-2 focus:ring-v1"
      />
    </div>
  )
}

function FolhaEmprestar({ aberta, titulo, onFechar, onEmprestar }: { aberta: boolean; titulo: string; onFechar: () => void; onEmprestar: (pessoa: string, telefone: string | null) => void }) {
  const [pessoa, setPessoa] = useState('')
  const [telefone, setTelefone] = useState('')
  const [conhecidas, setConhecidas] = useState<{ pessoa: string; telefone: string | null }[]>([])
  useEffect(() => {
    if (!aberta) return
    setPessoa('')
    setTelefone('')
    void pessoasConhecidas().then(setConhecidas)
  }, [aberta])

  return (
    <Folha aberta={aberta} titulo="emprestar" onFechar={onFechar}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (pessoa.trim()) onEmprestar(pessoa, telefone.replace(/[^0-9+() -]/g, '') || null)
        }}
        className="flex flex-col gap-3"
      >
        <p className="text-[15px] text-tinta-2">“{titulo}” sai da estante e fica marcado em laranja até voltar.</p>
        <div>
          <label htmlFor="emp-pessoa" className="mb-1 block text-[13px] font-semibold text-tinta-2">
            para quem
          </label>
          <input
            id="emp-pessoa"
            data-foco-inicial
            required
            list="emp-conhecidas"
            autoComplete="off"
            value={pessoa}
            onChange={(e) => {
              setPessoa(e.target.value)
              const c = conhecidas.find((x) => x.pessoa.toLowerCase() === e.target.value.trim().toLowerCase())
              if (c?.telefone && !telefone) setTelefone(c.telefone)
            }}
            className="h-12 w-full bg-folha px-3 text-[17px] ring-1 ring-tinta/25 outline-none focus:ring-2 focus:ring-v1"
          />
          <datalist id="emp-conhecidas">
            {conhecidas.map((c) => (
              <option key={c.pessoa} value={c.pessoa} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="emp-tel" className="mb-1 block text-[13px] font-semibold text-tinta-2">
            whatsapp (opcional, para cobrar depois)
          </label>
          <input
            id="emp-tel"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(11) 98765-4321"
            className="h-12 w-full bg-folha px-3 text-[17px] ring-1 ring-tinta/25 outline-none placeholder:text-tinta-2 focus:ring-2 focus:ring-v1"
          />
        </div>
        <button type="submit" disabled={!pessoa.trim()} className="mt-1 h-14 bg-tinta text-[17px] font-semibold text-papel disabled:opacity-40">
          emprestar
        </button>
      </form>
    </Folha>
  )
}
