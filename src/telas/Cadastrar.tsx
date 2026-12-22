import { ArrowLeft, Camera, Gift, Images, Keyboard, Library, Loader2, MapPin, ScanBarcode, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Capa, CapaImagem } from '../componentes/Capa'
import { Endereco } from '../componentes/Endereco'
import { EscolherLugar } from '../componentes/EscolherLugar'
import { nomesDeColecoes } from '../lib/colecoes'
import { FormLivro, type Rascunho } from '../componentes/FormLivro'
import { Scanner } from '../componentes/Scanner'
import { chegouEmCasa, novoId, salvarLivro } from '../lib/acoes'
import { lerMeta } from '../lib/banco'
import { completar, lerCapa, lerCapaComIA, lerIsbn, lerLombadas, oMesmoLivro, porIsbn, porTexto, type Achado, type Lombada } from '../lib/busca-livro'
import { caminhoDe, lerAcervo, type Acervo, type Ficha } from '../lib/ganchos'
import { comprimir, pedirFoto, recortarCapa } from '../lib/imagem'
import { mesmoLivro, repetidos } from '../lib/repetidos'
import { guardarFoto } from '../lib/sincronia'
import { isbn13 } from '../lib/texto'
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
  | { tipo: 'revisar'; id: string; dados: Rascunho; foto: Blob | null; /** já respondeu que não é nenhum destes */ outros?: string[] }
  | {
      tipo: 'repetido'
      ficha: Ficha
      por: 'isbn' | 'titulo'
      dados: Rascunho
      foto: Blob | null
      /** todos os parecidos: "é outro" vale para eles */
      outros: string[]
      /** a pergunta veio ao salvar: o livro já foi revisado */
      salvar?: { id: string; lugar: string | null }
    }
  | { tipo: 'nao-achou'; isbn: string }

const vazio: Rascunho = { titulo: '', subtitulo: null, autores: [], traducao: [], generos: [], editora: null, ano: null, paginas: null, isbn: null, altura_cm: null, capa_url: null, sinopse: null }
const deAchado = (a: Achado): Rascunho => ({
  titulo: a.titulo,
  subtitulo: a.subtitulo,
  autores: a.autores,
  traducao: [],
  generos: a.generos,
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
  { id: 'estante', rotulo: 'estante', Icone: Library },
  { id: 'busca', rotulo: 'busca', Icone: Search },
  { id: 'manual', rotulo: 'à mão', Icone: Keyboard },
]

export function Cadastrar({ acervo, modoInicial, termoInicial, onFechar, onAbrir }: Props) {
  const [modo, setModo] = useState<ModoCadastro>(modoInicial)
  const [serie, setSerie] = useState(false)
  // "quero ter": o livro vai para a lista de desejos, sem lugar na casa
  const [paraDesejo, setParaDesejo] = useState(false)
  const desejo = paraDesejo && modo !== 'estante'
  const [lugar, setLugar] = useState<string | null>(null)
  const [escolhendo, setEscolhendo] = useState(false)
  const [etapa, setEtapa] = useState<Etapa>(modoInicial === 'manual' ? { tipo: 'revisar', id: novoId(), dados: vazio, foto: null } : { tipo: 'procurar' })
  const [salvos, setSalvos] = useState<{ chave: number; titulo: string }[]>([])
  const [contagem, setContagem] = useState(0)
  const gravando = useRef(false)

  useEffect(() => {
    void lerMeta<string>('ultimo-lugar').then((l) => {
      if (l && acervo.lugarPorId.has(l)) setLugar(l)
    })
    // só na abertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function trocarModo(m: ModoCadastro) {
    setModo(m)
    setEtapa(comecar(m))
  }

  const comecar = (m: ModoCadastro = modo): Etapa => (m === 'manual' ? { tipo: 'revisar', id: novoId(), dados: vazio, foto: null } : { tipo: 'procurar' })

  /** Confere com o que está no banco agora (o outro aparelho pode ter acabado de cadastrar). */
  async function perguntarSeRepetido(dados: Rascunho, foto: Blob | null, outros: string[] = [], salvar?: { id: string; lugar: string | null }) {
    const atual = await lerAcervo()
    const achados = repetidos(dados, [...atual.fichas, ...atual.desejos]).filter((r) => r.ficha.livro.id !== salvar?.id && !outros.includes(r.ficha.livro.id))
    if (!achados.length) return false
    setEtapa({ tipo: 'repetido', ...achados[0], dados, foto, outros: [...outros, ...achados.map((r) => r.ficha.livro.id)], salvar })
    return true
  }

  /** Achou os dados: confere repetido; em série salva direto, senão mostra para revisar. */
  async function encontrado(achado: Rascunho, foto: Blob | null) {
    if (await perguntarSeRepetido(achado, foto)) return
    setEtapa({ tipo: 'buscando', texto: 'procurando a capa e um resumo…' })
    const dados = await completar(achado)
    if (serie && modo === 'codigo' && !desejo) return void gravar(novoId(), dados, lugar, foto)
    setEtapa({ tipo: 'revisar', id: novoId(), dados, foto })
  }

  /** Salva, conferindo antes se já existe: vale para todos os jeitos de cadastrar, inclusive à mão. */
  async function gravar(id: string, dados: Rascunho, lugarId: string | null, foto: Blob | null | undefined, outros: string[] = []) {
    if (gravando.current) return
    gravando.current = true
    try {
      if (await perguntarSeRepetido(dados, foto ?? null, outros, { id, lugar: lugarId })) return
      const livro: Livro = { id, ...dados, capa_foto: !!foto, lugar_id: desejo ? null : lugarId, desejo, notas: null, deleted: false }
      await salvarLivro(livro)
      if (foto) await guardarFoto(id, foto)
      if (lugarId && !desejo) setLugar(lugarId)
      setContagem((c) => c + 1)
      setSalvos((s) => [...s.slice(-2), { chave: Date.now(), titulo: desejo ? `${dados.titulo} (quero ter)` : dados.titulo }])
      setEtapa(comecar())
    } finally {
      gravando.current = false
    }
  }

  /** "É outro": segue com o cadastro, sem perguntar de novo pelos mesmos livros. */
  function seguirMesmoAssim(e: Extract<Etapa, { tipo: 'repetido' }>) {
    if (e.salvar) void gravar(e.salvar.id, e.dados, e.salvar.lugar, e.foto, e.outros)
    else setEtapa({ tipo: 'revisar', id: novoId(), dados: e.dados, foto: e.foto, outros: e.outros })
  }

  /** Vários de uma vez (foto da estante): todos para o lugar da barra "vai para". */
  async function gravarVarios(lista: { dados: Rascunho; desejado?: Livro }[]) {
    for (const { dados, desejado } of lista) {
      // estava na lista de desejos: chegou, não duplica
      if (desejado) await chegouEmCasa(desejado, lugar)
      else await salvarLivro({ id: novoId(), ...dados, capa_foto: false, lugar_id: lugar, desejo: false, notas: null, deleted: false })
    }
    setContagem((c) => c + lista.length)
    setSalvos((s) => [...s.slice(-2), { chave: Date.now(), titulo: lista.length === 1 ? lista[0].dados.titulo : `${lista.length} livros` }])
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
        <div role="tablist" aria-label="Como cadastrar" className="mt-1 grid grid-cols-5 gap-1">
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
        {desejo ? (
          <p className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
            <Gift size={18} aria-hidden="true" className="shrink-0" />
            <span className="shrink-0 text-[13px] whitespace-nowrap text-tinta-2">vai para</span>
            <span className="truncate text-[15px] font-medium">a lista de desejos</span>
          </p>
        ) : (
          <button type="button" onClick={() => setEscolhendo(true)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
            <MapPin size={18} aria-hidden="true" className="shrink-0" />
            <span className="shrink-0 text-[13px] whitespace-nowrap text-tinta-2">vai para</span>
            <Endereco caminho={caminho} compacto className="min-w-0 text-[15px] font-medium" />
          </button>
        )}
        {modo !== 'estante' && (
          <button
            type="button"
            aria-pressed={desejo}
            onClick={() => setParaDesejo(!paraDesejo)}
            className={`h-9 shrink-0 px-2.5 text-[14px] font-medium whitespace-nowrap ${desejo ? 'bg-tinta text-papel' : 'ring-1 ring-tinta/30 ring-inset'}`}
          >
            quero ter
          </button>
        )}
        {modo === 'codigo' && !desejo && (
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
            {serie && !desejo && <p className="mt-2 text-[14px] text-tinta-2">Em série: cada livro lido é salvo direto em “{caminho.map((l) => l.nome).join(' › ') || 'sem lugar'}”. Repetidos param para você decidir.</p>}
            {etapa.tipo === 'procurar' && <DigitarIsbn onIsbn={(i) => void porCodigo(i)} />}
          </>
        )}
        {modo === 'foto' && etapa.tipo === 'procurar' && <PelaFoto onAchado={(d, f) => void encontrado(d, f)} />}
        {modo === 'estante' && <PelaEstante jaTemos={(d) => repetidos(d, [...acervo.fichas, ...acervo.desejos])[0]?.ficha} destino={caminho.map((l) => l.nome.toLowerCase()).join(' › ') || 'sem lugar'} onSalvar={gravarVarios} />}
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

        {etapa.tipo === 'repetido' && etapa.ficha.livro.desejo && (
          <section className="mt-4 border-t-2 border-tinta pt-3" aria-live="polite">
            <p className="text-[20px] font-semibold">{etapa.por === 'isbn' ? 'está na lista de desejos.' : 'parece que está na lista de desejos.'}</p>
            <div className="mt-3 flex gap-3">
              <Capa livro={etapa.ficha.livro} className="w-16 shrink-0" />
              <p className="min-w-0 text-[17px] font-medium">{etapa.ficha.livro.titulo}</p>
            </div>
            {desejo ? (
              <button type="button" onClick={() => setEtapa(comecar())} className="mt-4 h-12 w-full bg-tinta text-[16px] font-semibold text-papel">
                ok, já está lá
              </button>
            ) : (
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setEtapa(comecar())} className="h-12 flex-1 text-[16px] font-medium ring-1 ring-tinta ring-inset">
                  pular
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const f = etapa.ficha
                    void chegouEmCasa({ ...f.livro, capa_foto: f.livro.capa_foto || !!etapa.foto }, etapa.salvar ? etapa.salvar.lugar : lugar).then(() => {
                      if (etapa.foto) void guardarFoto(f.livro.id, etapa.foto)
                      setContagem((c) => c + 1)
                      setSalvos((s) => [...s.slice(-2), { chave: Date.now(), titulo: f.livro.titulo }])
                      setEtapa(comecar())
                    })
                  }}
                  className="h-12 flex-[2] bg-tinta text-[16px] font-semibold text-papel"
                >
                  chegou: guardar
                </button>
              </div>
            )}
            <button type="button" onClick={() => seguirMesmoAssim(etapa)} className="mt-2 h-11 w-full text-[15px] font-medium underline underline-offset-4">
              é outro: cadastrar mesmo assim
            </button>
          </section>
        )}

        {etapa.tipo === 'repetido' && !etapa.ficha.livro.desejo && (
          <section className="mt-4 border-t-2 border-fora pt-3" aria-live="polite">
            <p className="text-[20px] font-semibold">{etapa.por === 'isbn' ? 'vocês já têm este livro.' : 'parece que vocês já têm este livro.'}</p>
            <button type="button" onClick={() => onAbrir(etapa.ficha.livro.id)} className="mt-3 flex w-full gap-3 text-left">
              <Capa livro={etapa.ficha.livro} className="w-16 shrink-0" />
              <span className="min-w-0">
                <span className="block text-[17px] font-medium">{etapa.ficha.livro.titulo}</span>
                <span className="block text-[14px] text-tinta-2">{[etapa.ficha.livro.autores[0], etapa.ficha.livro.editora, etapa.ficha.livro.ano].filter(Boolean).join(' · ')}</span>
                {etapa.ficha.livro.isbn && <span className="block text-[14px] text-tinta-2">isbn {etapa.ficha.livro.isbn}</span>}
                {etapa.ficha.emprestimo ? (
                  <span className="mt-1 block text-[15px] font-semibold text-fora-tinta">emprestado para {etapa.ficha.emprestimo.pessoa}</span>
                ) : (
                  <Endereco caminho={etapa.ficha.caminho} className="mt-1 text-[15px]" />
                )}
              </span>
            </button>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setEtapa(comecar())} className="h-12 flex-1 text-[16px] font-medium ring-1 ring-tinta ring-inset">
                pular
              </button>
              <button type="button" onClick={() => seguirMesmoAssim(etapa)} className="h-12 flex-[2] bg-tinta text-[16px] font-semibold text-papel">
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
              rotuloSalvar={desejo ? 'pôr na lista de desejos' : 'salvar no acervo'}
              semLugar={desejo}
              colecoes={nomesDeColecoes(acervo)}
              onSalvar={(d, l, f) => void gravar(etapa.id, d, l, f, etapa.outros)}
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
  const [erroFoto, setErroFoto] = useState(false)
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
    const reduzida = await comprimir(f).catch(() => null)
    setErroFoto(!reduzida)
    if (!reduzida) return
    let pequena = reduzida
    // para a IA, uma versão maior: o texto da capa e da contracapa fica legível
    const paraIA = await comprimir(f, 1280).catch(() => reduzida)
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
        if (a) return onAchado({ ...deAchado(a), autores: lido.autores.length ? lido.autores : a.autores, traducao: lido.traducao, generos: a.generos.length ? a.generos : lido.generos, sinopse: a.sinopse ?? lido.sinopse }, pequena)
      }
      setFase('buscando')
      const lista = await porTexto([lido.titulo, lido.autores[0]].filter(Boolean).join(' '))
      const mesmo = oMesmoLivro(lido, lista)
      // a base de livros tem a grafia certa e o isbn; a capa completa o que faltar
      if (mesmo) return onAchado({ ...deAchado(mesmo), autores: lido.autores.length ? lido.autores : mesmo.autores, traducao: lido.traducao, generos: mesmo.generos.length ? mesmo.generos : lido.generos, sinopse: mesmo.sinopse ?? lido.sinopse, subtitulo: mesmo.subtitulo ?? lido.subtitulo, editora: mesmo.editora ?? lido.editora, colecao: lido.colecao, volume: lido.volume }, pequena)
      return onAchado({ ...vazio, titulo: lido.titulo, subtitulo: lido.subtitulo, autores: lido.autores, traducao: lido.traducao, generos: lido.generos, editora: lido.editora, colecao: lido.colecao, volume: lido.volume, sinopse: lido.sinopse }, pequena)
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
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void processar(f)
        }}
      />
      {erroFoto && (
        <p role="alert" className="mb-3 text-[15px] font-semibold text-erro">
          Não deu para abrir essa imagem. Tente outra, em JPG ou PNG.
        </p>
      )}
      {!foto ? (
        <>
          <button type="button" onClick={() => pedirFoto(arquivo.current, 'camera')} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-bloco text-bloco-tinta">
            <Camera size={40} strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[20px] font-medium">fotografar a capa</span>
          </button>
          <button type="button" onClick={() => pedirFoto(arquivo.current, 'galeria')} className="mt-2 flex h-12 w-full items-center justify-center gap-2 text-[16px] font-medium ring-1 ring-tinta ring-inset">
            <Images size={19} aria-hidden="true" /> escolher da galeria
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
            <button type="button" onClick={() => pedirFoto(arquivo.current, 'camera')} className="mt-2 h-11 w-full text-[15px] font-medium underline underline-offset-4">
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

interface ItemEstante {
  chave: string
  lido: Lombada
  dados: Rascunho | null // null enquanto procura nas bases
  achado: boolean // false = as bases não têm: salva com o que a lombada diz
  repetido: Ficha | undefined
  naFoto?: boolean // o mesmo livro já apareceu nesta foto
  marcado: boolean
}

/** Foto de uma prateleira: a IA lê as lombadas, o app procura cada livro e você confere antes de salvar. */
function PelaEstante({ jaTemos, destino, onSalvar }: { jaTemos: (d: Rascunho) => Ficha | undefined; destino: string; onSalvar: (lista: { dados: Rascunho; desejado?: Livro }[]) => Promise<void> }) {
  const arquivo = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [fase, setFase] = useState<'parado' | 'lendo' | 'pronto' | 'sem-ia' | 'nada' | 'salvando'>('parado')
  const [itens, setItens] = useState<ItemEstante[]>([])
  const rodada = useRef(0)

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  async function processar(f: File) {
    const minha = ++rodada.current
    setUrl(URL.createObjectURL(f))
    setItens([])
    setFase('lendo')
    // lombadas têm letra pequena: a foto vai maior que a da capa
    const foto = await comprimir(f, 1600).catch(() => null)
    if (minha !== rodada.current) return
    if (!foto) return setFase('nada')
    const lidos = await lerLombadas(foto)
    if (minha !== rodada.current) return
    if (lidos === null) return setFase('sem-ia')
    if (!lidos.length) return setFase('nada')
    const novos: ItemEstante[] = lidos.map((l, i) => ({ chave: `${i}-${l.titulo}`, lido: l, dados: null, achado: false, repetido: undefined, marcado: true }))
    setItens(novos)
    setFase('pronto')
    // procura três por vez, para não engasgar as bases
    let proximo = 0
    const trabalhar = async () => {
      while (proximo < novos.length) {
        const item = novos[proximo++]
        const lista = await porTexto([item.lido.titulo, item.lido.autores[0]].filter(Boolean).join(' ')).catch(() => [])
        const mesmo = oMesmoLivro(item.lido, lista)
        const dados: Rascunho = mesmo
          ? { ...deAchado(mesmo), autores: item.lido.autores.length ? item.lido.autores : mesmo.autores, generos: mesmo.generos.length ? mesmo.generos : item.lido.generos }
          : { ...vazio, titulo: item.lido.titulo, autores: item.lido.autores, editora: item.lido.editora, generos: item.lido.generos }
        const repetido = jaTemos(dados)
        if (minha !== rodada.current) return
        // já no acervo: desmarcado; na lista de desejos: marcado (salvar = chegou em casa)
        // lido duas vezes na mesma foto: só o primeiro fica marcado
        setItens((atual) => {
          const naFoto = atual.some((x) => x.chave !== item.chave && x.dados && mesmoLivro(x.dados, dados))
          return atual.map((x) => (x.chave === item.chave ? { ...x, dados, achado: !!mesmo, repetido, naFoto, marcado: !naFoto && (!repetido || !!repetido.livro.desejo) } : x))
        })
      }
    }
    await Promise.all([trabalhar(), trabalhar(), trabalhar()])
  }

  const marcados = itens.filter((i) => i.marcado)
  const procurando = itens.some((i) => !i.dados)

  async function salvar() {
    setFase('salvando')
    await onSalvar(
      marcados.map((i) => ({
        dados: i.dados ?? { ...vazio, titulo: i.lido.titulo, autores: i.lido.autores, editora: i.lido.editora, generos: i.lido.generos },
        desejado: i.repetido?.livro.desejo ? i.repetido.livro : undefined,
      })),
    )
    setItens([])
    setUrl(null)
    setFase('parado')
  }

  return (
    <section>
      <input
        ref={arquivo}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void processar(f)
        }}
      />
      {!url ? (
        <>
          <button type="button" onClick={() => pedirFoto(arquivo.current, 'camera')} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-bloco text-bloco-tinta">
            <Library size={40} strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[20px] font-medium">fotografar a prateleira</span>
          </button>
          <button type="button" onClick={() => pedirFoto(arquivo.current, 'galeria')} className="mt-2 flex h-12 w-full items-center justify-center gap-2 text-[16px] font-medium ring-1 ring-tinta ring-inset">
            <Images size={19} aria-hidden="true" /> escolher da galeria
          </button>
          <p className="mt-3 text-[15px] text-tinta-2">Uma prateleira por foto, de frente e com as lombadas legíveis. A IA lê os títulos, o app procura cada livro e você confere antes de salvar tudo em “{destino}”.</p>
        </>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <img src={url} alt="Foto da prateleira" className="h-24 w-32 shrink-0 object-cover ring-1 ring-tinta/15" />
            <div className="min-w-0 flex-1">
              {fase === 'lendo' && (
                <p role="status" className="flex items-center gap-2 text-[16px]">
                  <Loader2 size={20} className="animate-spin" aria-hidden="true" /> lendo as lombadas…
                </p>
              )}
              {fase === 'sem-ia' && <p className="text-[15px]">Não deu para ler agora (sem internet ou o limite de leituras do dia acabou).</p>}
              {fase === 'nada' && <p className="text-[15px]">Não achamos lombadas legíveis. Chegue mais perto, com mais luz, uma prateleira por vez.</p>}
              {(fase === 'pronto' || fase === 'salvando') && (
                <p role="status" className="text-[16px]">
                  <strong className="font-semibold">{itens.length}</strong> {itens.length === 1 ? 'livro lido' : 'livros lidos'}
                  {procurando && ' · procurando os dados…'}
                </p>
              )}
              <button type="button" onClick={() => pedirFoto(arquivo.current, 'camera')} disabled={fase === 'lendo' || fase === 'salvando'} className="mt-1 h-10 text-[15px] font-medium underline underline-offset-4 disabled:opacity-50">
                tirar outra foto
              </button>
            </div>
          </div>

          {itens.length > 0 && (
            <>
              <ul className="mt-4 divide-y divide-filete border-y border-filete">
                {itens.map((i) => {
                  const d = i.dados
                  return (
                    <li key={i.chave}>
                      <label className="flex cursor-pointer items-center gap-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={i.marcado}
                          onChange={(e) => setItens((atual) => atual.map((x) => (x.chave === i.chave ? { ...x, marcado: e.target.checked } : x)))}
                          className="grid h-6 w-6 shrink-0 appearance-none place-content-center rounded-none border border-tinta bg-papel before:h-3 before:w-3 before:bg-tinta before:opacity-0 before:content-[''] checked:before:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                        />
                        <CapaImagem id={i.chave} titulo={d?.titulo ?? i.lido.titulo} autor={(d?.autores ?? i.lido.autores)[0]} url={d?.capa_url} className="w-10 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] leading-tight font-medium">{d?.titulo ?? i.lido.titulo}</span>
                          <span className="mt-0.5 block truncate text-[13px] text-tinta-2">{(d?.autores ?? i.lido.autores).join(', ') || 'autoria não lida'}</span>
                          {!d && <span className="block text-[13px] text-tinta-2">procurando…</span>}
                          {d && i.repetido && <span className="block text-[13px] font-semibold text-fora-tinta">{i.repetido.livro.desejo ? 'estava na lista de desejos: sai de lá' : 'já está no acervo'}</span>}
                          {d && !i.repetido && i.naFoto && <span className="block text-[13px] font-semibold text-fora-tinta">aparece duas vezes na foto</span>}
                          {d && !i.repetido && !i.naFoto && !i.achado && <span className="block text-[13px] text-tinta-2">não está nas bases: salva com o que a lombada diz</span>}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
              <button
                type="button"
                onClick={() => void salvar()}
                disabled={!marcados.length || procurando || fase === 'salvando'}
                className="mt-4 h-14 w-full bg-tinta text-[17px] font-semibold text-papel disabled:opacity-40"
              >
                {fase === 'salvando' ? 'salvando…' : procurando ? 'procurando os dados…' : `salvar ${marcados.length === 1 ? '1 livro' : `${marcados.length} livros`} em ${destino}`}
              </button>
            </>
          )}
        </>
      )}
    </section>
  )
}
