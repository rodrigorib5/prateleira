import { Camera, Check, Lightbulb, Mic, ScanBarcode, Search, SlidersHorizontal, X } from 'lucide-react'
import { ehIOS, instalado } from '../lib/avisos'
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Capa } from '../componentes/Capa'
import { Endereco } from '../componentes/Endereco'
import { Folha } from '../componentes/Folha'
import { Indicar } from '../componentes/Indicar'
import { SinalSincronia } from '../componentes/SinalSincronia'
import { corPessoa } from '../lib/cores'
import { agruparColecoes, colecaoDe, juntarColecoes, porVolume, rotuloCurtoColecao } from '../lib/colecoes'
import { parecePergunta } from '../lib/indicar'
import { lerAcervo, type Acervo as Dados, type Ficha, type Pessoas } from '../lib/ganchos'
import { isbn13, normalizar, plural } from '../lib/texto'
import type { Lugar } from '../lib/tipos'

export type ModoCadastro = 'codigo' | 'foto' | 'estante' | 'busca' | 'manual'

type Filtro = 'todos' | 'novos' | 'emprestados' | 'lendo' | 'quero' | 'lidos' | 'sem-lugar' | 'desejos' | 'colecoes' | `comodo:${string}` | `genero:${string}`
type Ordem = 'recentes' | 'az' | 'autor'

const ORDENS: Record<Ordem, { rotulo: string; proxima: Ordem }> = {
  recentes: { rotulo: 'ordem: recentes', proxima: 'az' },
  az: { rotulo: 'ordem: título', proxima: 'autor' },
  autor: { rotulo: 'ordem: autor', proxima: 'recentes' },
}

const SEMANA = 7 * 86_400_000

const RELIGIAO = 'religião e espiritualidade'

/** O livro entra no filtro? */
function passa(f: Ficha, filtro: Filtro, agora: number) {
  if (filtro === 'todos' || filtro === 'desejos') return true
  if (filtro === 'novos') return agora - Date.parse(f.livro.created_at ?? '') < SEMANA
  if (filtro === 'emprestados') return !!f.emprestimo
  if (filtro === 'colecoes') return !!colecaoDe(f.livro)
  if (filtro === 'sem-lugar') return !f.caminho.length
  if (filtro.startsWith('comodo:')) return f.caminho[0]?.id === filtro.slice(7)
  if (filtro.startsWith('genero:')) return !!f.livro.generos?.includes(filtro.slice(7))
  const st = filtro === 'lidos' ? 'lido' : filtro
  return f.leituras.some((l) => l.status === st)
}

/** Na ordem A–Z, os volumes de uma coleção ficam juntos e em ordem, no lugar do nome da coleção. */
const ordemAZ = (a: Ficha, b: Ficha) => {
  const xa = colecaoDe(a.livro)
  const xb = colecaoDe(b.livro)
  return (xa?.nome ?? a.livro.titulo).localeCompare(xb?.nome ?? b.livro.titulo, 'pt-BR') || (xa && xb ? porVolume(a, b) : a.livro.titulo.localeCompare(b.livro.titulo, 'pt-BR'))
}

/** "Silva" de "Ana Maria Silva": autor é ordenado pelo sobrenome. */
const sobrenome = (f: Ficha) =>
  normalizar(f.livro.autores[0] ?? '')
    .split(' ')
    .pop() || '\uffff'

interface Props {
  acervo: Dados
  pessoas: Pessoas
  busca: string
  setBusca: (s: string) => void
  onAbrir: (id: string, fila?: string[]) => void
  onCadastrar: (modo: ModoCadastro, termo?: string) => void
}

function texto(f: Ficha) {
  const l = f.livro
  return normalizar([l.titulo, l.subtitulo, l.colecao, l.autores.join(' '), (l.generos ?? []).join(' '), l.editora, l.isbn, f.emprestimo?.pessoa].filter(Boolean).join(' '))
}

export function Acervo({ acervo, pessoas, busca, setBusca, onAbrir, onCadastrar }: Props) {
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [ordem, setOrdem] = useState<Ordem>('recentes')
  // pergunta enviada à IA pelo campo de busca (a resposta aparece acima da lista)
  const [pergunta, setPergunta] = useState<string | null>(null)
  const mudarBusca = (t: string) => {
    setBusca(t)
    setPergunta(null)
  }
  const termo = useDeferredValue(busca)

  const indice = useMemo(() => new Map([...acervo.fichas, ...acervo.desejos].map((f) => [f.livro.id, texto(f)])), [acervo.fichas, acervo.desejos])
  const comodos = acervo.lugares.filter((l) => l.tipo === 'comodo').sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome))

  /** Os livros que batem com o texto (sem os filtros). "onde está o hobbit" busca só "hobbit". */
  const combinam = useCallback(
    (texto: string, fichas: Ficha[]) => {
      const partes = normalizar(semPergunta(texto)).split(/\s+/).filter(Boolean)
      const isbn = isbn13(texto)
      return fichas.filter((f) => (isbn ? f.livro.isbn === isbn : partes.every((p) => (indice.get(f.livro.id) ?? '').includes(p))))
    },
    [indice],
  )
  const contar = (texto: string) => combinam(texto, acervo.fichas).length

  const lista = useMemo(() => {
    const agora = Date.now()
    let r = combinam(termo, filtro === 'desejos' ? acervo.desejos : acervo.fichas)
    r = r.filter((f) => passa(f, filtro, agora))
    if (ordem === 'az') r = [...r].sort(ordemAZ)
    if (ordem === 'autor') r = [...r].sort((a, b) => sobrenome(a).localeCompare(sobrenome(b), 'pt-BR') || ordemAZ(a, b))
    // os volumes de uma coleção ficam juntos e em ordem crescente, em qualquer ordem
    r = juntarColecoes(r)
    return r
  }, [acervo.fichas, acervo.desejos, combinam, termo, filtro, ordem])

  const total = acervo.fichas.length
  const fora = acervo.fichas.filter((f) => f.emprestimo).length
  const lendo = acervo.fichas.filter((f) => f.leituras.some((l) => l.status === 'lendo')).length
  const novos = acervo.fichas.filter((f) => Date.now() - Date.parse(f.livro.created_at ?? '') < SEMANA).length
  const buscando = termo.trim().length > 0
  const [filtrando, setFiltrando] = useState(false)
  const [ouvindo, setOuvindo] = useState(false)
  const [ditando, setDitando] = useState(false)
  const campoBusca = useRef<HTMLInputElement>(null)
  const nColecoes = useMemo(() => agruparColecoes(acervo.fichas).length, [acervo.fichas])
  // no filtro "coleções", cada coleção aparece como um grupo, com os volumes em ordem
  const grupos = useMemo(() => (filtro === 'colecoes' ? agruparColecoes(lista) : null), [filtro, lista])

  // a ficha aberta passa para os vizinhos na ordem que está na tela.
  // a função é sempre a mesma, para a grade não se redesenhar
  const fila = useRef<Ficha[]>([])
  useEffect(() => {
    fila.current = grupos ? grupos.flatMap((g) => g.livros) : lista
  }, [grupos, lista])
  const abrirDaGrade = useCallback((id: string) => onAbrir(id, fila.current.map((f) => f.livro.id)), [onAbrir])

  // filtros separados por assunto (na folha "filtrar"); na fileira ficam só os mais usados
  const contarFiltro = (id: Filtro) => (id === 'desejos' ? acervo.desejos.length : acervo.fichas.filter((f) => passa(f, id, Date.now())).length)
  const grupoFiltros: { titulo: string; itens: { id: Filtro; rotulo: string }[] }[] = [
    {
      titulo: 'leitura',
      itens: [
        { id: 'lendo' as Filtro, rotulo: 'lendo' },
        { id: 'quero' as Filtro, rotulo: 'quero ler' },
        { id: 'lidos' as Filtro, rotulo: 'lidos' },
      ],
    },
    {
      titulo: 'onde está',
      itens: [
        ...comodos.map((c: Lugar) => ({ id: `comodo:${c.id}` as Filtro, rotulo: c.nome.toLowerCase() })),
        { id: 'emprestados' as Filtro, rotulo: 'emprestados' },
        { id: 'sem-lugar' as Filtro, rotulo: 'sem lugar' },
      ],
    },
    { titulo: 'gênero', itens: [...contagemGeneros(acervo.fichas)].map(([g]) => ({ id: `genero:${g}` as Filtro, rotulo: g })) },
    {
      titulo: 'outros',
      itens: [
        ...(novos ? [{ id: 'novos' as Filtro, rotulo: 'novos da semana' }] : []),
        ...(nColecoes ? [{ id: 'colecoes' as Filtro, rotulo: 'coleções' }] : []),
        ...(acervo.desejos.length ? [{ id: 'desejos' as Filtro, rotulo: 'quero ter' }] : []),
      ],
    },
  ].filter((g) => g.itens.length)
  const rapidos: { id: Filtro; rotulo: string }[] = [
    { id: 'todos', rotulo: 'todos' },
    { id: 'lendo', rotulo: 'lendo' },
    { id: 'emprestados', rotulo: 'emprestados' },
    ...(nColecoes ? [{ id: 'colecoes' as Filtro, rotulo: 'coleções' }] : []),
    // atalho para um gênero muito usado na casa (só aparece se houver livros dele)
    ...(acervo.fichas.some((f) => f.livro.generos?.includes(RELIGIAO)) ? [{ id: `genero:${RELIGIAO}` as Filtro, rotulo: 'religião' }] : []),
  ]
  const escolhido = rapidos.some((r) => r.id === filtro) ? null : grupoFiltros.flatMap((g) => g.itens).find((i) => i.id === filtro)

  return (
    <>
      <header className="pt-seguro bg-bloco px-4 pb-4 text-bloco-tinta">
        <div className="flex h-12 items-center justify-between">
          <h1 className="text-[26px] leading-none font-semibold tracking-[-0.02em]">prateleira</h1>
          <SinalSincronia />
        </div>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            ;(document.activeElement as HTMLElement | null)?.blur()
            const t = busca.trim()
            // confirmar a busca: se nada no acervo bate, ou se é um pedido ("um livro de…", "onde está o livro que…"), pergunta à IA
            if (t.length >= 3 && !isbn13(t) && (lista.length === 0 || semPergunta(t).split(/\s+/).length >= 4 || t.endsWith('?'))) setPergunta(t)
          }}
          className="relative mt-2"
        >
          <Search size={22} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-tinta-2" />
          <input
            ref={campoBusca}
            onBlur={() => setDitando(false)}
            type="search"
            enterKeyHint="search"
            value={busca}
            onChange={(e) => mudarBusca(e.target.value)}
            placeholder={ditando ? 'toque no mic do teclado' : 'título, autor ou uma pergunta'}
            aria-label="Buscar no acervo"
            className="h-14 w-full bg-papel pr-12 pl-12 text-[18px] text-tinta ring-1 ring-bloco-tinta/25 outline-none placeholder:text-tinta-2 focus:ring-2 focus:ring-v1 [&::-webkit-search-cancel-button]:hidden"
          />
          {/* enquanto ouve, o microfone fica à vista mesmo com a busca já se preenchendo */}
          {busca && !ouvindo ? (
            <button type="button" onClick={() => mudarBusca('')} aria-label="Limpar busca" className="absolute top-1/2 right-1 grid h-12 w-12 -translate-y-1/2 place-items-center text-tinta-2">
              <X size={20} />
            </button>
          ) : (
            <BuscaPorVoz
              ouvindo={ouvindo}
              setOuvindo={setOuvindo}
              onDitar={() => {
                setDitando(true)
                campoBusca.current?.focus()
              }}
              onOuvir={(t, final) => {
                mudarBusca(t)
                // terminou de falar: o que não é só um título vai para a IA ("um livro de fantasia", "onde está o da bruxa má")
                if (final && parecePergunta(t) && contar(t) === 0) setPergunta(t)
              }}
            />
          )}
        </form>
        <p className="mt-3 text-[14px] text-bloco-tinta/80">
          {plural(total, 'livro', 'livros')}
          {fora > 0 && (
            <>
              {' · '}
              <span className="font-semibold text-fora">{plural(fora, 'emprestado', 'emprestados')}</span>
            </>
          )}
          {lendo > 0 && ` · ${lendo} lendo`}
        </p>
      </header>

      {total + acervo.desejos.length > 0 && (
        <div className="sticky top-0 z-10 border-b border-filete bg-papel">
          <div className="flex items-center">
            <div className="sem-barra flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-2.5 pl-4" role="toolbar" aria-label="Filtrar">
              {escolhido && (
                <button
                  type="button"
                  aria-label={`Tirar o filtro ${escolhido.rotulo}`}
                  onClick={() => setFiltro('todos')}
                  className={`h-9 shrink-0 px-3 text-[15px] whitespace-nowrap transition-colors flex items-center gap-1 bg-tinta pr-2 font-medium text-papel`}
                >
                  {escolhido.rotulo} <X size={16} aria-hidden="true" />
                </button>
              )}
            {rapidos.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filtro === f.id}
                  onClick={() => setFiltro(f.id)}
                  className={`h-9 shrink-0 px-3 text-[15px] whitespace-nowrap transition-colors ${filtro === f.id ? 'bg-tinta font-medium text-papel' : 'text-tinta ring-1 ring-tinta/20 ring-inset'}`}
                >
                  {f.rotulo}
                </button>
              ))}
              </div>
            <button type="button" onClick={() => setFiltrando(true)} className="flex h-14 shrink-0 items-center gap-1.5 border-l border-filete px-4 text-[15px] font-medium">
              <SlidersHorizontal size={17} aria-hidden="true" /> filtrar
            </button>
          </div>
        </div>
      )}

      <Folha aberta={filtrando} titulo="filtrar" onFechar={() => setFiltrando(false)}>
        {filtrando && (
          <div className="space-y-5 pb-2">
            {grupoFiltros.map((g) => (
              <section key={g.titulo} aria-label={g.titulo}>
                <h3 className="mb-2 text-[13px] font-semibold text-tinta-2">{g.titulo}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {g.itens.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={filtro === f.id}
                      onClick={() => {
                        setFiltro(f.id)
                        setFiltrando(false)
                      }}
                      className={`min-h-10 px-3 text-[15px] ${filtro === f.id ? 'bg-tinta font-medium text-papel' : 'ring-1 ring-tinta/20 ring-inset'}`}
                    >
                      {f.rotulo} <span className={filtro === f.id ? 'text-papel/70' : 'text-tinta-2'}>{contarFiltro(f.id)}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
            {filtro !== 'todos' && (
              <button
                type="button"
                onClick={() => {
                  setFiltro('todos')
                  setFiltrando(false)
                }}
                className="h-11 text-[15px] font-medium underline underline-offset-4"
              >
                ver todos de novo
              </button>
            )}
          </div>
        )}
      </Folha>

      <main className="px-4 pt-4 pb-8">
        {total + acervo.desejos.length === 0 ? (
          <Vazio onCadastrar={onCadastrar} />
        ) : (
          <>
            {pergunta ? (
              <Indicar key={pergunta} pergunta={pergunta} acervo={acervo} pessoas={pessoas} onAbrir={onAbrir} onFechar={() => setPergunta(null)} recarregar={lerAcervo} />
            ) : (
              buscando &&
              !isbn13(termo) &&
              termo.trim().length >= 3 &&
              (termo.trim().split(/\s+/).length >= 2 || lista.length === 0) && (
                <button
                  type="button"
                  onClick={() => setPergunta(termo.trim())}
                  className="mb-4 flex min-h-12 w-full items-center gap-2 bg-tinta px-4 py-2 text-left text-[16px] font-medium text-papel"
                >
                  <Lightbulb size={19} aria-hidden="true" className="shrink-0" />
                  <span className="min-w-0">
                    perguntar à prateleira: <span className="font-semibold">“{termo.trim().slice(0, 60)}”</span>
                  </span>
                </button>
              )
            )}
            {!(pergunta && lista.length === 0) && (
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <p className="text-[14px] text-tinta-2" role="status">
                  {buscando ? `${plural(lista.length, 'livro', 'livros')} para “${termo.trim()}”` : plural(lista.length, 'livro', 'livros')}
                </p>
                <button type="button" onClick={() => setOrdem(ORDENS[ordem].proxima)} className="-my-2 h-10 px-1 text-[14px] font-medium underline underline-offset-4">
                  {ORDENS[ordem].rotulo}
                </button>
              </div>
            )}

            {lista.length === 0 ? (
              !pergunta && <NaoAchou termo={termo.trim()} onCadastrar={onCadastrar} />
            ) : grupos ? (
              <div className="space-y-8">
                {grupos.map((g) => (
                  <section key={g.chave} aria-label={`Coleção ${g.nome}`}>
                    <h3 className="mb-3 flex items-baseline justify-between gap-2 border-t-2 border-tinta pt-2">
                      <span className="text-[19px] leading-tight font-semibold">{g.nome}</span>
                      <span className="shrink-0 text-[14px] text-tinta-2">{plural(g.livros.length, 'livro', 'livros')}</span>
                    </h3>
                    <Grade fichas={g.livros} pessoas={pessoas} onAbrir={abrirDaGrade} soVolume />
                  </section>
                ))}
              </div>
            ) : (
              <Grade fichas={lista} pessoas={pessoas} onAbrir={abrirDaGrade} />
            )}
          </>
        )}
      </main>
    </>
  )
}

type Reconhecimento = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void
  onend: () => void
  onerror: (e: { error: string }) => void
  start: () => void
  stop: () => void
}
const Reconhecedor =
  (globalThis as { SpeechRecognition?: new () => Reconhecimento; webkitSpeechRecognition?: new () => Reconhecimento }).SpeechRecognition ??
  (globalThis as { webkitSpeechRecognition?: new () => Reconhecimento }).webkitSpeechRecognition

/** "onde está o jardim secreto?" → "jardim secreto" */
const semPergunta = (t: string) =>
  t
    .replace(/[?!.]/g, '')
    .replace(/^\s*(onde (é que )?(est[aá]|fica|ficou)|cad[eê]|procurar?|buscar?|achar?|temos|a gente tem)\s+(o |a |os |as |um |uma )?(livro )?/i, '')
    .trim()

/** Microfone na busca: fala o título ou "onde está…" e a busca se preenche. Some se o navegador não tem reconhecimento de voz. */
function BuscaPorVoz({ ouvindo, setOuvindo, onDitar, onOuvir }: { ouvindo: boolean; setOuvindo: (o: boolean) => void; onDitar: () => void; onOuvir: (t: string, final: boolean) => void }) {
  const rec = useRef<Reconhecimento | null>(null)
  // no iPhone, com o app na tela de início, o reconhecimento do Safari existe mas trava o app: lá se dita pelo teclado
  const peloTeclado = ehIOS() && instalado()
  if (!Reconhecedor && !peloTeclado) return null
  function alternar() {
    if (peloTeclado) return onDitar()
    if (ouvindo) return rec.current?.stop()
    const r = new Reconhecedor!()
    r.lang = 'pt-BR'
    r.interimResults = true
    r.maxAlternatives = 1
    r.onresult = (e) => {
      const ultimo = e.results[e.results.length - 1]
      onOuvir(ultimo[0].transcript.trim(), ultimo.isFinal)
    }
    r.onend = () => setOuvindo(false)
    r.onerror = () => setOuvindo(false)
    rec.current = r
    setOuvindo(true)
    r.start()
  }
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={ouvindo ? 'Parar de ouvir' : 'Buscar falando'}
      aria-pressed={ouvindo}
      className={`absolute top-1/2 right-1 grid h-12 w-12 -translate-y-1/2 place-items-center ${ouvindo ? 'bg-v1 text-papel' : 'text-tinta-2'}`}
    >
      <Mic size={21} className={ouvindo ? 'mic-ouvindo' : ''} aria-hidden="true" />
    </button>
  )
}

function contagemGeneros(fichas: Ficha[]) {
  const n = new Map<string, number>()
  for (const f of fichas) for (const g of f.livro.generos ?? []) n.set(g, (n.get(g) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])
}

function Grade({ fichas, pessoas, onAbrir, soVolume }: { fichas: Ficha[]; pessoas: Pessoas; onAbrir: (id: string) => void; soVolume?: boolean }) {
  return (
    <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4">
      {fichas.map((f) => (
        <li key={f.livro.id} style={{ contentVisibility: 'auto', containIntrinsicSize: '0 260px' }}>
          <Item ficha={f} pessoas={pessoas} onAbrir={onAbrir} soVolume={soVolume} />
        </li>
      ))}
    </ul>
  )
}

/** Um livro da grade. memo: ao abrir uma ficha ou mudar a ordem, só redesenha o que mudou. */
const Item = memo(function Item({ ficha, pessoas, onAbrir, soVolume }: { ficha: Ficha; pessoas: Pessoas; onAbrir: (id: string) => void; soVolume?: boolean }) {
  const { livro, emprestimo, leituras } = ficha
  const lendo = leituras.filter((l) => l.status === 'lendo')
  const lido = leituras.filter((l) => l.status === 'lido')
  return (
    <button type="button" onClick={() => onAbrir(livro.id)} className="group block w-full text-left">
      <div className={`relative ${emprestimo ? 'outline-2 outline-offset-2 outline-fora outline-dashed' : ''}`}>
        <Capa livro={livro} className={`transition-transform group-active:scale-[0.97] ${emprestimo ? 'opacity-40' : ''}`} />
        {emprestimo && <span className="absolute inset-x-0 bottom-0 truncate bg-fora px-1.5 py-0.5 text-[12px] font-semibold text-[#121212]">com {emprestimo.pessoa.split(' ')[0].toLowerCase()}</span>}
        {(lendo.length > 0 || lido.length > 0) && (
          <span className="absolute top-1 left-1 flex items-center gap-0.5" aria-label={[lendo.length && `${lendo.map((l) => pessoas.nome(l.slot)).join(' e ')} lendo`, lido.length && `${lido.map((l) => pessoas.nome(l.slot)).join(' e ')} ${lido.length > 1 ? 'já leram' : 'já leu'}`].filter(Boolean).join(', ')}>
            {lendo.map((l) => (
              <span key={l.slot} className="h-2.5 w-2.5 ring-1 ring-white" style={{ background: corPessoa(l.slot) }} />
            ))}
            {lido.map((l) => (
              <span key={l.slot} className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-white ring-1 ring-white" style={{ background: corPessoa(l.slot) }}>
                <Check size={10} strokeWidth={3.5} aria-hidden="true" />
              </span>
            ))}
          </span>
        )}
        {livro._pendente ? <span className="absolute top-1 right-1 h-2.5 w-2.5 border border-dashed border-tinta bg-papel" title="ainda não enviado" /> : null}
      </div>
      <p className="mt-2 line-clamp-2 text-[14px] leading-tight font-medium">{livro.titulo}</p>
      {livro.colecao && (soVolume ? livro.volume != null : true) && <p className="mt-0.5 truncate text-[12px] font-semibold">{soVolume ? `vol. ${livro.volume}` : rotuloCurtoColecao(livro)}</p>}
      <p className="mt-0.5 truncate text-[12px] text-tinta-2">{livro.autores[0] ?? '—'}</p>
      {livro.editora && <p className="truncate text-[12px] text-tinta-2/80">{livro.editora}</p>}
      {livro.desejo ? <p className="text-[12px] font-medium text-tinta-2">quero ter</p> : !emprestimo && <Endereco caminho={ficha.caminho} compacto className="text-[12px] text-tinta-2" />}
    </button>
  )
})

function Vazio({ onCadastrar }: { onCadastrar: Props['onCadastrar'] }) {
  return (
    <section className="pt-4" aria-labelledby="t-vazio">
      <h2 id="t-vazio" className="text-[40px] leading-[0.95] font-semibold tracking-[-0.03em]">
        nenhum
        <br />
        livro
        <br />
        <span className="font-light">ainda</span>
      </h2>
      <p className="mt-4 max-w-[32ch] text-[16px] text-tinta-2">Comece pela estante mais perto: aponte a câmera para o código de barras atrás de cada livro.</p>
      <div className="mt-6 flex flex-col gap-2">
        <button type="button" onClick={() => onCadastrar('codigo')} className="flex h-14 items-center gap-3 bg-tinta px-4 text-[17px] font-medium text-papel">
          <ScanBarcode size={22} aria-hidden="true" /> ler código de barras
        </button>
        <button type="button" onClick={() => onCadastrar('foto')} className="flex h-14 items-center gap-3 px-4 text-[17px] font-medium ring-1 ring-tinta ring-inset">
          <Camera size={22} aria-hidden="true" /> fotografar a capa
        </button>
        <button type="button" onClick={() => onCadastrar('busca')} className="flex h-14 items-center gap-3 px-4 text-[17px] font-medium ring-1 ring-tinta ring-inset">
          <Search size={22} aria-hidden="true" /> buscar por título
        </button>
      </div>
    </section>
  )
}

function NaoAchou({ termo, onCadastrar }: { termo: string; onCadastrar: Props['onCadastrar'] }) {
  const isbn = isbn13(termo)
  return (
    <div className="border-t-2 border-tinta pt-4">
      <p className="text-[22px] leading-tight font-semibold">não está no acervo.</p>
      <p className="mt-1 text-[15px] text-tinta-2">{termo ? 'Confira a grafia, ou cadastre agora.' : 'Nenhum livro neste filtro.'}</p>
      {termo && (
        <button type="button" onClick={() => onCadastrar('busca', termo)} className="mt-4 flex h-12 items-center gap-2 bg-tinta px-4 text-[16px] font-medium text-papel">
          <Search size={19} aria-hidden="true" /> {isbn ? 'cadastrar este isbn' : `buscar “${termo.slice(0, 24)}” para cadastrar`}
        </button>
      )}
    </div>
  )
}
