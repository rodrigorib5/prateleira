import { ArrowLeft, Camera, Keyboard, Loader2, MapPin, ScanBarcode, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Capa, CapaImagem } from '../componentes/Capa'
import { Endereco } from '../componentes/Endereco'
import { EscolherLugar } from '../componentes/EscolherLugar'
import { FormLivro, type Rascunho } from '../componentes/FormLivro'
import { Scanner } from '../componentes/Scanner'
import { novoId, salvarLivro } from '../lib/acoes'
import { lerMeta } from '../lib/banco'
import { completar, lerCapa, lerCapaComIA, lerIsbn, oMesmoLivro, porIsbn, porTexto, type Achado } from '../lib/busca-livro'
import { caminhoDe, type Acervo, type Ficha } from '../lib/ganchos'
import { comprimir, recortarCapa } from '../lib/imagem'
import { guardarFoto } from '../lib/sincronia'
import { isbn13, normalizar } from '../lib/texto'
import type { Livro } from '../lib/tipos'
import type { ModoCadastro } from './Acervo'

interface Props {
  acervo: Acervo
  modoInicial: ModoCadastro
  termoInicial?: string
  onFechar: () => void
  onAbrir: (id: string) => void
}

type Etapa =
  | { tipo: 'procurar' }
  | { tipo: 'buscando'; texto: string }
  | { tipo: 'revisar'; id: string; dados: Rascunho; foto: Blob | null }
  | { tipo: 'repetido'; ficha: Ficha; dados: Rascunho; foto: Blob | null }
  | { tipo: 'nao-achou'; isbn: string }

const vazio: Rascunho = { titulo: '', subtitulo: null, autores: [], editora: null, ano: null, paginas: null, isbn: null, altura_cm: null, capa_url: null, sinopse: null }
const deAchado = (a: Achado): Rascunho => ({
  titulo: a.titulo,
  subtitulo: a.subtitulo,
  autores: a.autores,
  editora: a.editora,
  ano: a.ano,
  paginas: a.paginas,
  isbn: a.isbn,
  altura_cm: a.altura_cm,
  capa_url: a.capa_url,
  sinopse: a.sinopse,
})

const MODOS: { id: ModoCadastro; rotulo: string; Icone: typeof Search }[] = [
  { id: 'codigo', rotulo: 'código', Icone: ScanBarcode },
  { id: 'foto', rotulo: 'foto', Icone: Camera },
  { id: 'busca', rotulo: 'busca', Icone: Search },
  { id: 'manual', rotulo: 'à mão', Icone: Keyboard },
]

export function Cadastrar({ acervo, modoInicial, termoInicial, onFechar, onAbrir }: Props) {
  const [modo, setModo] = useState<ModoCadastro>(modoInicial)
  const [serie, setSerie] = useState(false)
  const [lugar, setLugar] = useState<string | null>(null)
  const [escolhendo, setEscolhendo] = useState(false)
  const [etapa, setEtapa] = useState<Etapa>(modoInicial === 'manual' ? { tipo: 'revisar', id: novoId(), dados: vazio, foto: null } : { tipo: 'procurar' })
  const [salvos, setSalvos] = useState<{ chave: number; titulo: string }[]>([])
  const [contagem, setContagem] = useState(0)

  useEffect(() => {
    void lerMeta<string>('ultimo-lugar').then((l) => {
      if (l && acervo.lugarPorId.has(l)) setLugar(l)
    })
    // só na abertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function trocarModo(m: ModoCadastro) {
    setModo(m)
    setEtapa(m === 'manual' ? { tipo: 'revisar', id: novoId(), dados: vazio, foto: null } : { tipo: 'procurar' })
  }

  function jaTemos(d: Rascunho): Ficha | undefined {
    const t = normalizar(d.titulo)
    return acervo.fichas.find((f) => (d.isbn && f.livro.isbn === d.isbn) || (!d.isbn && normalizar(f.livro.titulo) === t))
  }

  /** Achou os dados: confere repetido; em série salva direto, senão mostra para revisar. */
  async function encontrado(achado: Rascunho, foto: Blob | null) {
    const rep = jaTemos(achado)
    if (rep) return setEtapa({ tipo: 'repetido', ficha: rep, dados: achado, foto })
    setEtapa({ tipo: 'buscando', texto: 'procurando a capa e um resumo…' })
    const dados = await completar(achado)
    if (serie && modo === 'codigo') return void gravar(novoId(), dados, lugar, foto)
    setEtapa({ tipo: 'revisar', id: novoId(), dados, foto })
  }

  async function gravar(id: string, dados: Rascunho, lugarId: string | null, foto: Blob | null | undefined) {
    const livro: Livro = { id, ...dados, capa_foto: !!foto, lugar_id: lugarId, notas: null, deleted: false }
    await salvarLivro(livro)
    if (foto) await guardarFoto(id, foto)
    if (lugarId) setLugar(lugarId)
    setContagem((c) => c + 1)
    setSalvos((s) => [...s.slice(-2), { chave: Date.now(), titulo: dados.titulo }])
    setEtapa(modo === 'manual' ? { tipo: 'revisar', id: novoId(), dados: vazio, foto: null } : { tipo: 'procurar' })
  }

  async function porCodigo(isbn: string) {
    setEtapa({ tipo: 'buscando', texto: `buscando ${isbn}…` })
    const a = await porIsbn(isbn)
    if (a) void encontrado(deAchado(a), null)
    else setEtapa({ tipo: 'nao-achou', isbn })
  }

  const caminho = caminhoDe(lugar, acervo.lugarPorId)

  return (
    <div className="tela-por-cima fixed inset-0 z-30 flex flex-col overflow-y-auto bg-papel">
      <header className="pt-seguro sticky top-0 z-10 bg-bloco px-4 pb-3 text-bloco-tinta">
        <div className="flex h-12 items-center gap-2">
          <button type="button" onClick={onFechar} aria-label="Voltar ao acervo" className="-ml-2 grid h-11 w-11 place-items-center">
            <ArrowLeft size={24} />
          </button>
          <h1 className="flex-1 text-[22px] font-semibold">cadastrar</h1>
          {contagem > 0 && <span className="text-[14px] opacity-80">{contagem} nesta leva</span>}
        </div>
        <div role="tablist" aria-label="Como cadastrar" className="mt-1 grid grid-cols-4 gap-1">
          {MODOS.map((m) => (
            <button
              key={m.id}
              role="tab"
              type="button"
              aria-selected={modo === m.id}
              onClick={() => trocarModo(m.id)}
              className={`flex h-12 flex-col items-center justify-center gap-0.5 text-[13px] font-medium ${modo === m.id ? 'bg-bloco-tinta text-bloco' : 'text-bloco-tinta ring-1 ring-bloco-tinta/30 ring-inset'}`}
            >
              <m.Icone size={18} aria-hidden="true" />
              {m.rotulo}
            </button>
          ))}
        </div>
      </header>

      <div className="flex items-center gap-2 border-b border-filete px-4 py-2">
        <button type="button" onClick={() => setEscolhendo(true)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
          <MapPin size={18} aria-hidden="true" className="shrink-0" />
          <span className="shrink-0 text-[13px] whitespace-nowrap text-tinta-2">vai para</span>
          <Endereco caminho={caminho} compacto className="min-w-0 text-[15px] font-medium" />
        </button>
        {modo === 'codigo' && (
          <label className="flex h-11 shrink-0 items-center gap-2 text-[14px] font-medium">
            <input
              type="checkbox"
              checked={serie}
              onChange={(e) => setSerie(e.target.checked)}
              className="grid h-5 w-5 appearance-none place-content-center rounded-none border border-tinta bg-papel before:h-2.5 before:w-2.5 before:bg-tinta before:opacity-0 before:content-[''] checked:before:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
            />
            em série
          </label>
        )}
      </div>

      <main className="flex-1 px-4 pt-4 pb-10">
        {modo === 'codigo' && (
          <>
            {/* fica montado (a câmera não fecha), mas sai da frente quando há um livro na tela */}
            <div className={etapa.tipo === 'procurar' || etapa.tipo === 'buscando' ? '' : 'hidden'}>
              <Scanner ativo={etapa.tipo === 'procurar'} onIsbn={(i) => void porCodigo(i)} />
            </div>
            {serie && <p className="mt-2 text-[14px] text-tinta-2">Em série: cada livro lido é salvo direto em “{caminho.map((l) => l.nome).join(' › ') || 'sem lugar'}”. Repetidos param para você decidir.</p>}
            {etapa.tipo === 'procurar' && <DigitarIsbn onIsbn={(i) => void porCodigo(i)} />}
          </>
        )}
        {modo === 'foto' && etapa.tipo === 'procurar' && <PelaFoto onAchado={(d, f) => void encontrado(d, f)} />}
        {modo === 'busca' && etapa.tipo === 'procurar' && <PelaBusca inicial={termoInicial} onAchado={(d) => void encontrado(d, null)} onManual={(t) => setEtapa({ tipo: 'revisar', id: novoId(), dados: { ...vazio, titulo: t }, foto: null })} />}

        {etapa.tipo === 'buscando' && (
          <p role="status" className="mt-4 flex items-center gap-2 text-[16px]">
            <Loader2 size={20} className="animate-spin" aria-hidden="true" /> {etapa.texto}
          </p>
        )}

        {etapa.tipo === 'nao-achou' && (
          <section className="mt-4 border-t-2 border-tinta pt-3" aria-live="polite">
            <p className="text-[20px] font-semibold">não achamos o isbn {etapa.isbn}.</p>
            <p className="mt-1 text-[15px] text-tinta-2">Livros antigos ou de editoras pequenas às vezes não estão nas bases. Preencha à mão: leva meio minuto.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setEtapa({ tipo: 'procurar' })} className="h-12 flex-1 text-[16px] font-medium ring-1 ring-tinta ring-inset">
                ler outro
              </button>
              <button type="button" onClick={() => setEtapa({ tipo: 'revisar', id: novoId(), dados: { ...vazio, isbn: etapa.isbn }, foto: null })} className="h-12 flex-[2] bg-tinta text-[16px] font-semibold text-papel">
                preencher à mão
              </button>
            </div>
          </section>
        )}

        {etapa.tipo === 'repetido' && (
          <section className="mt-4 border-t-2 border-fora pt-3" aria-live="polite">
            <p className="text-[20px] font-semibold">vocês já têm este livro.</p>
            <button type="button" onClick={() => onAbrir(etapa.ficha.livro.id)} className="mt-3 flex w-full gap-3 text-left">
              <Capa livro={etapa.ficha.livro} className="w-16 shrink-0" />
              <span className="min-w-0">
                <span className="block text-[17px] font-medium">{etapa.ficha.livro.titulo}</span>
                {etapa.ficha.emprestimo ? (
                  <span className="mt-1 block text-[15px] font-semibold text-fora-tinta">emprestado para {etapa.ficha.emprestimo.pessoa}</span>
                ) : (
                  <Endereco caminho={etapa.ficha.caminho} className="mt-1 text-[15px]" />
                )}
              </span>
            </button>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setEtapa({ tipo: 'procurar' })} className="h-12 flex-1 text-[16px] font-medium ring-1 ring-tinta ring-inset">
                pular
              </button>
              <button type="button" onClick={() => setEtapa({ tipo: 'revisar', id: novoId(), dados: etapa.dados, foto: etapa.foto })} className="h-12 flex-[2] bg-tinta text-[16px] font-semibold text-papel">
                é outro exemplar
              </button>
            </div>
          </section>
        )}

        {etapa.tipo === 'revisar' && (
          <section className="mt-4" aria-label="Revisar e salvar">
            <FormLivro
              key={etapa.id}
              id={etapa.id}
              inicial={etapa.dados}
              fotoInicial={etapa.foto}
              lugarId={lugar}
              lugares={acervo.lugares}
              rotuloSalvar="salvar no acervo"
              onSalvar={(d, l, f) => void gravar(etapa.id, d, l, f)}
              onCancelar={modo === 'manual' ? undefined : () => setEtapa({ tipo: 'procurar' })}
              rotuloCancelar={modo === 'codigo' ? 'ler outro' : 'voltar'}
            />
          </section>
        )}
      </main>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(16px+env(safe-area-inset-bottom))] z-40 flex flex-col items-center gap-1 px-4">
        {salvos.map((s) => (
          <p key={s.chave} className="aviso-salvo max-w-full truncate bg-tinta px-4 py-2.5 text-[15px] text-papel shadow-[0_6px_16px_rgb(0_0_0/0.25)]">
            salvo: <strong className="font-semibold">{s.titulo}</strong>
          </p>
        ))}
      </div>

      <EscolherLugar
        aberta={escolhendo}
        lugares={acervo.lugares}
        atual={lugar}
        onEscolher={(l) => {
          setLugar(l)
          setEscolhendo(false)
        }}
        onFechar={() => setEscolhendo(false)}
      />
    </div>
  )
}

function DigitarIsbn({ onIsbn }: { onIsbn: (isbn: string) => void }) {
  const [v, setV] = useState('')
  const valido = isbn13(v)
  return (
    <form
      className="mt-4 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valido) onIsbn(valido)
      }}
    >
      <label htmlFor="isbn-manual" className="sr-only">
        Digitar o ISBN
      </label>
      <input
        id="isbn-manual"
        inputMode="numeric"
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="ou digite o isbn"
        className="h-12 min-w-0 flex-1 bg-folha px-3 text-[17px] ring-1 ring-tinta/25 outline-none placeholder:text-tinta-2 focus:ring-2 focus:ring-v1"
      />
      <button type="submit" disabled={!valido} className="h-12 bg-tinta px-4 text-[16px] font-medium text-papel disabled:opacity-35">
        buscar
      </button>
    </form>
  )
}

function Resultados({ lista, onEscolher }: { lista: Achado[]; onEscolher: (a: Achado) => void }) {
  return (
    <ul className="mt-3 divide-y divide-filete border-y border-filete">
      {lista.map((a, i) => (
        <li key={`${a.isbn}-${i}`}>
          <button type="button" onClick={() => onEscolher(a)} className="flex w-full gap-3 py-3 text-left active:bg-folha">
            <CapaImagem id={a.titulo + i} titulo={a.titulo} autor={a.autores[0]} url={a.capa_url?.replace('-L.jpg', '-M.jpg')} className="w-12 shrink-0" />
            <span className="min-w-0">
              <span className="block text-[16px] leading-tight font-medium">{a.titulo}</span>
              <span className="mt-0.5 block truncate text-[14px] text-tinta-2">{[a.autores[0], a.ano, a.editora].filter(Boolean).join(' · ')}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function PelaBusca({ inicial, onAchado, onManual }: { inicial?: string; onAchado: (d: Rascunho) => void; onManual: (titulo: string) => void }) {
  const [q, setQ] = useState(inicial ?? '')
  const [lista, setLista] = useState<Achado[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  useEffect(() => {
    const termo = q.trim()
    if (termo.length < 3) {
      setLista(null)
      return
    }
    let vivo = true
    const t = setTimeout(async () => {
      setBuscando(true)
      const r = await porTexto(termo)
      if (vivo) {
        setLista(r)
        setBuscando(false)
      }
    }, 450)
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [q])

  return (
    <section>
      <label htmlFor="busca-cadastro" className="text-[13px] font-semibold text-tinta-2">
        título, autor ou isbn
      </label>
      <input
        id="busca-cadastro"
        autoFocus
        type="search"
        enterKeyHint="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="mt-1 h-14 w-full bg-folha px-3 text-[18px] ring-1 ring-tinta/25 outline-none focus:ring-2 focus:ring-v1"
      />
      {buscando && (
        <p role="status" className="mt-3 flex items-center gap-2 text-[15px] text-tinta-2">
          <Loader2 size={18} className="animate-spin" aria-hidden="true" /> buscando…
        </p>
      )}
      {!navigator.onLine && <p className="mt-3 text-[15px] text-tinta-2">Sem internet a busca não funciona. Preencha à mão e complete depois.</p>}
      {lista && !buscando && lista.length === 0 && <p className="mt-3 text-[15px] text-tinta-2">Nada encontrado. Tente só o sobrenome do autor ou parte do título.</p>}
      {lista && lista.length > 0 && <Resultados lista={lista} onEscolher={(a) => onAchado(deAchado(a))} />}
      {q.trim().length >= 3 && !buscando && (
        <button type="button" onClick={() => onManual(q.trim())} className="mt-3 h-12 w-full text-[16px] font-medium ring-1 ring-tinta ring-inset">
          não está aqui: preencher à mão
        </button>
      )}
    </section>
  )
}

function PelaFoto({ onAchado }: { onAchado: (d: Rascunho, foto: Blob | null) => void }) {
  const arquivo = useRef<HTMLInputElement>(null)
  const [foto, setFoto] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [fase, setFase] = useState<'parado' | 'codigo' | 'ia' | 'lendo' | 'buscando' | 'pronto'>('parado')
  const [progresso, setProgresso] = useState(0)
  const [texto, setTexto] = useState('')
  const [lista, setLista] = useState<Achado[]>([])

  useEffect(() => {
    if (!foto) return
    const u = URL.createObjectURL(foto)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [foto])

  async function processar(f: File) {
    let pequena = await comprimir(f)
    // para a IA, uma versão maior: o texto da capa e da contracapa fica legível
    const paraIA = await comprimir(f, 1280).catch(() => pequena)
    setFoto(pequena)
    setLista([])
    // 1) se a foto pegou o código de barras, é o caminho mais certo
    setFase('codigo')
    try {
      const bmp = await createImageBitmap(f)
      const isbn = await lerIsbn(bmp)
      bmp.close()
      if (isbn) {
        const a = await porIsbn(isbn)
        // foto com código de barras é a contracapa: não vira capa; a capa real vem da internet.
        // Mas a contracapa costuma trazer a sinopse impressa: a IA lê quando as bases não têm resumo.
        if (a) {
          const dados = deAchado(a)
          if (!dados.sinopse) {
            setFase('ia')
            const verso = await lerCapaComIA(paraIA)
            if (verso && verso !== 'nao-e-livro' && verso.sinopse) dados.sinopse = verso.sinopse
          }
          return onAchado(dados, null)
        }
      }
    } catch {
      /* segue para o texto */
    }
    // 2) a IA olha a capa e diz que livro é; os dados completos vêm das bases de livros
    setFase('ia')
    const lido = await lerCapaComIA(paraIA)
    if (lido === 'nao-e-livro') {
      setTexto('')
      setLista([])
      return setFase('pronto')
    }
    if (lido && lido.titulo) {
      // a IA marcou onde está a capa: recorta, para o fundo (mesa, mão) não entrar na foto do exemplar
      const recorte = lido.caixa ? await recortarCapa(f, lido.caixa).catch(() => null) : null
      if (recorte) {
        pequena = recorte
        setFoto(recorte)
      }
      setTexto([lido.titulo, lido.autores[0]].filter(Boolean).join(' '))
      if (lido.isbn) {
        const a = await porIsbn(lido.isbn)
        if (a) return onAchado({ ...deAchado(a), sinopse: a.sinopse ?? lido.sinopse }, pequena)
      }
      setFase('buscando')
      const lista = await porTexto([lido.titulo, lido.autores[0]].filter(Boolean).join(' '))
      const mesmo = oMesmoLivro(lido, lista)
      // a base de livros tem a grafia certa e o isbn; a capa completa o que faltar
      if (mesmo) return onAchado({ ...deAchado(mesmo), sinopse: mesmo.sinopse ?? lido.sinopse, subtitulo: mesmo.subtitulo ?? lido.subtitulo, editora: mesmo.editora ?? lido.editora }, pequena)
      return onAchado({ ...vazio, titulo: lido.titulo, subtitulo: lido.subtitulo, autores: lido.autores, editora: lido.editora, sinopse: lido.sinopse }, pequena)
    }
    // 3) sem IA (sem internet ou limite do dia): lê o texto grande da capa no próprio celular
    setFase('lendo')
    setProgresso(0)
    try {
      const t = await lerCapa(f, setProgresso)
      setTexto(t)
      await buscar(t)
    } catch {
      setFase('pronto')
    }
  }

  async function buscar(t: string) {
    setFase('buscando')
    setLista(t.trim().length >= 3 ? await porTexto(t) : [])
    setFase('pronto')
  }

  return (
    <section>
      <input
        ref={arquivo}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void processar(f)
        }}
      />
      {!foto ? (
        <>
          <button type="button" onClick={() => arquivo.current?.click()} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-bloco text-bloco-tinta">
            <Camera size={40} strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[20px] font-medium">fotografar a capa</span>
          </button>
          <p className="mt-3 text-[15px] text-tinta-2">A foto vira a capa do seu exemplar. O app lê o título na foto (ou o código de barras, se aparecer) e busca os dados do livro.</p>
        </>
      ) : (
        <div className="flex gap-4">
          {url && <CapaImagem id="foto" titulo="foto da capa" url={url} className="w-[34%] shrink-0" />}
          <div className="min-w-0 flex-1">
            {fase !== 'pronto' ? (
              <p role="status" className="flex items-center gap-2 text-[16px]">
                <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                {fase === 'codigo' && 'procurando código de barras…'}
                {fase === 'ia' && 'olhando a capa…'}
                {fase === 'lendo' && `lendo a capa… ${Math.round(progresso * 100)}%`}
                {fase === 'buscando' && 'buscando o livro…'}
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void buscar(texto)
                }}
              >
                <label htmlFor="texto-capa" className="text-[13px] font-semibold text-tinta-2">
                  lido na capa (corrija se precisar)
                </label>
                <input id="texto-capa" value={texto} onChange={(e) => setTexto(e.target.value)} className="mt-1 h-12 w-full bg-folha px-3 text-[16px] ring-1 ring-tinta/25 outline-none focus:ring-2 focus:ring-v1" />
                <button type="submit" className="mt-2 h-11 w-full text-[15px] font-medium ring-1 ring-tinta ring-inset">
                  buscar de novo
                </button>
              </form>
            )}
            <button type="button" onClick={() => arquivo.current?.click()} className="mt-2 h-11 w-full text-[15px] font-medium underline underline-offset-4">
              tirar outra foto
            </button>
          </div>
        </div>
      )}
      {fase === 'pronto' && foto && (
        <>
          {lista.length > 0 ? (
            <>
              <p className="mt-5 text-[15px] font-semibold">É um destes?</p>
              <Resultados lista={lista} onEscolher={(a) => onAchado(deAchado(a), foto)} />
            </>
          ) : (
            <p className="mt-5 text-[15px] text-tinta-2">Não encontramos pela foto. Corrija o texto acima ou preencha à mão.</p>
          )}
          <button type="button" onClick={() => onAchado({ ...vazio, titulo: texto.slice(0, 80) }, foto)} className="mt-3 h-12 w-full text-[16px] font-medium ring-1 ring-tinta ring-inset">
            nenhum desses: preencher à mão
          </button>
        </>
      )}
    </section>
  )
}
