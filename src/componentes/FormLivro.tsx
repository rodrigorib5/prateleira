import { grafiaDaCasa } from '../lib/colecoes'
import { Camera, Images, Loader2, MapPin, ScanText } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { lerCapaComIA } from '../lib/busca-livro'
import { caminhoDe } from '../lib/ganchos'
import { comprimir, pedirFoto } from '../lib/imagem'
import { GENEROS, soDaLista } from '../lib/generos'
import { isbn13 } from '../lib/texto'
import type { Livro, Lugar } from '../lib/tipos'
import { CapaImagem } from './Capa'
import { Endereco } from './Endereco'
import { EscolherLugar } from './EscolherLugar'

export type Rascunho = Pick<Livro, 'titulo' | 'subtitulo' | 'autores' | 'traducao' | 'generos' | 'editora' | 'colecao' | 'volume' | 'ano' | 'paginas' | 'isbn' | 'altura_cm' | 'capa_url' | 'sinopse'>

interface Props {
  id: string
  inicial: Rascunho
  fotoInicial?: Blob | null
  fotoAtualUrl?: string | null
  lugarId: string | null
  lugares: Lugar[]
  rotuloSalvar: string
  onSalvar: (dados: Rascunho, lugarId: string | null, foto: Blob | null | undefined) => void
  onCancelar?: () => void
  rotuloCancelar?: string
  /** lista de desejos: o livro ainda não tem lugar na casa */
  semLugar?: boolean
  /** coleções que já existem no acervo, para sugerir ao digitar */
  colecoes?: string[]
}

const campo = 'h-12 w-full bg-folha px-3 text-[17px] ring-1 ring-tinta/25 outline-none focus:ring-2 focus:ring-v1'
const rotulo = 'mb-1 block text-[13px] font-semibold text-tinta-2'

/** Dados do exemplar: revisa o que foi encontrado (ou preenche à mão) e escolhe o lugar. */
export function FormLivro({ id, inicial, fotoInicial, fotoAtualUrl, lugarId, lugares, rotuloSalvar, onSalvar, onCancelar, rotuloCancelar, semLugar, colecoes }: Props) {
  const u = useId()
  const [d, setD] = useState({
    titulo: inicial.titulo,
    subtitulo: inicial.subtitulo ?? '',
    autores: inicial.autores.join(', '),
    traducao: (inicial.traducao ?? []).join(', '),
    generos: inicial.generos ?? [],
    editora: inicial.editora ?? '',
    colecao: inicial.colecao ?? '',
    volume: inicial.volume != null ? String(inicial.volume) : '',
    ano: inicial.ano ? String(inicial.ano) : '',
    paginas: inicial.paginas ? String(inicial.paginas) : '',
    isbn: inicial.isbn ?? '',
    sinopse: inicial.sinopse ?? '',
  })
  const [lugar, setLugar] = useState(lugarId)
  // o lugar escolhido na barra "vai para" vale também para o livro aberto
  useEffect(() => setLugar(lugarId), [lugarId])
  const [escolhendo, setEscolhendo] = useState(false)
  const [foto, setFoto] = useState<Blob | null | undefined>(fotoInicial ?? undefined)
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [erroFoto, setErroFoto] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const verso = useRef<HTMLInputElement>(null)
  const [lendoVerso, setLendoVerso] = useState<'' | 'lendo' | 'nada' | 'sem-ia'>('')
  const porId = new Map(lugares.map((l) => [l.id, l]))

  useEffect(() => {
    if (!foto) return setFotoUrl(null)
    const url = URL.createObjectURL(foto)
    setFotoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [foto])

  const [todosGeneros, setTodosGeneros] = useState(false)
  const alternarGenero = (g: string) =>
    setD((atual) => ({ ...atual, generos: atual.generos.includes(g) ? atual.generos.filter((x) => x !== g) : [...atual.generos, g].slice(-3) }))
  const set = (k: Exclude<keyof typeof d, 'generos'>) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value })

  /** Foto da contracapa (ou orelha): a IA transcreve o resumo impresso e completa autoria e editora que faltarem. */
  async function lerVerso(f: File) {
    setLendoVerso('lendo')
    // texto pequeno pede foto maior que a da capa
    const foto = await comprimir(f, 1280).catch(() => null)
    if (!foto) return setLendoVerso('nada')
    const lido = await lerCapaComIA(foto).catch(() => null)
    if (!lido) return setLendoVerso('sem-ia')
    if (lido === 'nao-e-livro' || (!lido.sinopse && !lido.autores.length)) return setLendoVerso('nada')
    setD((atual) => ({
      ...atual,
      sinopse: lido.sinopse ?? atual.sinopse,
      autores: atual.autores.trim() || lido.autores.join(', '),
      traducao: atual.traducao.trim() || lido.traducao.join(', '),
      generos: atual.generos.length ? atual.generos : lido.generos,
      editora: atual.editora.trim() || lido.editora || '',
      colecao: atual.colecao.trim() || lido.colecao || '',
      volume: atual.volume.trim() || (lido.volume != null ? String(lido.volume) : ''),
      isbn: atual.isbn.trim() || lido.isbn || '',
    }))
    setLendoVerso(lido.sinopse ? '' : 'nada')
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault()
    const titulo = d.titulo.trim()
    if (!titulo) return setErro('O livro precisa de um título.')
    const isbn = d.isbn.trim() ? isbn13(d.isbn) : null
    if (d.isbn.trim() && !isbn) return setErro('Esse ISBN não confere. Revise os números ou deixe em branco.')
    const ano = d.ano ? Number(d.ano) : null
    const paginas = d.paginas ? Number(d.paginas) : null
    onSalvar(
      {
        titulo: titulo.slice(0, 300),
        subtitulo: d.subtitulo.trim() || null,
        autores: d.autores
          .split(/[,;\n]/)
          .map((a) => a.trim())
          .filter(Boolean)
          .slice(0, 12),
        traducao: d.traducao
          .split(/[,;\n]/)
          .map((a) => a.trim())
          .filter(Boolean)
          .slice(0, 6),
        generos: soDaLista(d.generos),
        editora: d.editora.trim() || null,
        colecao: grafiaDaCasa(d.colecao.trim().replace(/\s+/g, ' '), colecoes ?? []).slice(0, 120) || null,
        volume: d.colecao.trim() && /^\d{1,4}$/.test(d.volume.trim()) ? Number(d.volume.trim()) : null,
        ano: ano && ano >= 1400 && ano <= 2200 ? ano : null,
        paginas: paginas && paginas > 0 && paginas < 20000 ? paginas : null,
        isbn,
        altura_cm: inicial.altura_cm,
        capa_url: inicial.capa_url,
        sinopse: d.sinopse.trim().slice(0, 2000) || null,
      },
      lugar,
      foto,
    )
  }

  const imagem = fotoUrl ?? fotoAtualUrl ?? inicial.capa_url

  return (
    <>
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="flex gap-4">
        <div className="w-[34%] shrink-0">
          <CapaImagem id={id} titulo={d.titulo || 'sem título'} autor={d.autores.split(',')[0]} url={imagem} />
          <button type="button" onClick={() => pedirFoto(arquivo.current, 'camera')} className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 text-[14px] font-medium ring-1 ring-tinta/30 ring-inset">
            <Camera size={17} aria-hidden="true" /> {foto || fotoAtualUrl ? 'trocar foto' : 'foto da capa'}
          </button>
          <button type="button" onClick={() => pedirFoto(arquivo.current, 'galeria')} className="mt-1.5 flex h-11 w-full items-center justify-center gap-1.5 text-[14px] font-medium ring-1 ring-tinta/30 ring-inset">
            <Images size={17} aria-hidden="true" /> da galeria
          </button>
          {erroFoto && (
            <p role="alert" className="mt-1 text-[13px] font-semibold text-erro">
              Não deu para abrir essa imagem. Tente outra, em JPG ou PNG.
            </p>
          )}
          <input
            ref={arquivo}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const pequena = await comprimir(f).catch(() => null)
              setErroFoto(!pequena)
              if (pequena) setFoto(pequena)
            }}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <label htmlFor={`${u}-t`} className={rotulo}>
              título
            </label>
            <input id={`${u}-t`} required value={d.titulo} onChange={set('titulo')} className={campo} />
          </div>
          <div>
            <label htmlFor={`${u}-a`} className={rotulo}>
              autoria
            </label>
            <input id={`${u}-a`} value={d.autores} onChange={set('autores')} placeholder="separe com vírgula" className={campo} />
          </div>
          <div>
            <label htmlFor={`${u}-e`} className={rotulo}>
              editora
            </label>
            <input id={`${u}-e`} value={d.editora} onChange={set('editora')} className={campo} />
          </div>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor={`${u}-c`} className={rotulo}>
                coleção ou série
              </label>
              <input id={`${u}-c`} list={`${u}-cl`} value={d.colecao} onChange={set('colecao')} placeholder="se fizer parte de uma" autoComplete="off" className={campo} />
              <datalist id={`${u}-cl`}>
                {(colecoes ?? []).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="w-20 shrink-0">
              <label htmlFor={`${u}-v`} className={rotulo}>
                volume
              </label>
              <input id={`${u}-v`} inputMode="numeric" maxLength={4} value={d.volume} onChange={set('volume')} placeholder="nº" className={campo} />
            </div>
          </div>
        </div>
      </div>

      {!semLugar && <div>
        <span className={rotulo}>onde vai ficar</span>
        <button type="button" onClick={() => setEscolhendo(true)} className="flex min-h-14 w-full items-center gap-3 bg-folha px-3 py-2 text-left ring-1 ring-tinta/25">
          <MapPin size={20} aria-hidden="true" className="shrink-0" />
          <Endereco caminho={caminhoDe(lugar, porId)} className="min-w-0 flex-1 text-[16px]" />
          <span className="text-[14px] font-medium underline underline-offset-4">mudar</span>
        </button>
      </div>}

      <div>
        <div className="flex items-end justify-between gap-2">
          <label htmlFor={`${u}-r`} className={rotulo}>
            resumo
          </label>
          <button
            type="button"
            onClick={() => verso.current?.click()}
            disabled={lendoVerso === 'lendo'}
            className="-mt-2 mb-0.5 flex h-10 items-center gap-1.5 text-[14px] font-medium underline underline-offset-4 disabled:opacity-60"
          >
            {lendoVerso === 'lendo' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ScanText size={16} aria-hidden="true" />}
            {lendoVerso === 'lendo' ? 'lendo a contracapa…' : 'ler da contracapa'}
          </button>
          <input
            ref={verso}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void lerVerso(f)
            }}
          />
        </div>
        <textarea
          id={`${u}-r`}
          value={d.sinopse}
          onChange={set('sinopse')}
          rows={d.sinopse ? 5 : 2}
          placeholder="não achamos um resumo: fotografe a contracapa ou escreva um"
          className="w-full bg-folha px-3 py-2.5 text-[16px] leading-relaxed ring-1 ring-tinta/25 outline-none focus:ring-2 focus:ring-v1"
        />
        {lendoVerso === 'nada' && <p role="status" className="mt-1 text-[14px] text-tinta-2">Não achamos um resumo nessa foto. Tente a contracapa ou a orelha, com o texto inteiro e bem iluminado.</p>}
        {lendoVerso === 'sem-ia' && <p role="status" className="mt-1 text-[14px] text-tinta-2">Não deu para ler agora (sem internet ou o limite de leituras do dia acabou).</p>}
      </div>

      <div>
        <span className={rotulo}>gênero (até 3)</span>
        <div role="group" aria-label="Gênero" className="flex flex-wrap gap-1.5">
          {(todosGeneros ? GENEROS : [...new Set([...d.generos, ...GENEROS.slice(0, 8)])]).map((g) => {
            const ativo = d.generos.includes(g)
            return (
              <button key={g} type="button" aria-pressed={ativo} onClick={() => alternarGenero(g)} className={`h-9 px-3 text-[14px] ${ativo ? 'bg-tinta font-medium text-papel' : 'ring-1 ring-tinta/20 ring-inset'}`}>
                {g}
              </button>
            )
          })}
          {!todosGeneros && (
            <button type="button" onClick={() => setTodosGeneros(true)} className="h-9 px-2 text-[14px] font-medium underline underline-offset-4">
              mais gêneros
            </button>
          )}
        </div>
      </div>

      <details className="group">
        <summary className="flex h-11 cursor-pointer list-none items-center text-[15px] font-medium underline underline-offset-4">mais dados (tradução, ano, isbn…)</summary>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label htmlFor={`${u}-s`} className={rotulo}>
              subtítulo
            </label>
            <input id={`${u}-s`} value={d.subtitulo} onChange={set('subtitulo')} className={campo} />
          </div>
          <div className="col-span-2">
            <label htmlFor={`${u}-tr`} className={rotulo}>
              tradução
            </label>
            <input id={`${u}-tr`} value={d.traducao} onChange={set('traducao')} placeholder="quem traduziu, separe com vírgula" className={campo} />
          </div>
          <div>
            <label htmlFor={`${u}-y`} className={rotulo}>
              ano
            </label>
            <input id={`${u}-y`} inputMode="numeric" value={d.ano} onChange={set('ano')} className={campo} />
          </div>
          <div>
            <label htmlFor={`${u}-p`} className={rotulo}>
              páginas
            </label>
            <input id={`${u}-p`} inputMode="numeric" value={d.paginas} onChange={set('paginas')} className={campo} />
          </div>
          <div className="col-span-2">
            <label htmlFor={`${u}-i`} className={rotulo}>
              isbn
            </label>
            <input id={`${u}-i`} inputMode="numeric" value={d.isbn} onChange={set('isbn')} className={campo} />
          </div>
        </div>
      </details>

      {erro && (
        <p role="alert" className="text-[15px] font-semibold text-erro">
          {erro}
        </p>
      )}
      <div className="flex gap-2">
        {onCancelar && (
          <button type="button" onClick={onCancelar} className="h-14 flex-1 text-[17px] font-medium ring-1 ring-tinta ring-inset">
            {rotuloCancelar ?? 'cancelar'}
          </button>
        )}
        <button type="submit" className="h-14 flex-[2] bg-tinta text-[17px] font-semibold text-papel">
          {rotuloSalvar}
        </button>
      </div>
    </form>
      <EscolherLugar
        aberta={escolhendo}
        lugares={lugares}
        atual={lugar}
        onEscolher={(l) => {
          setLugar(l)
          setEscolhendo(false)
        }}
        onFechar={() => setEscolhendo(false)}
      />
    </>
  )
}
