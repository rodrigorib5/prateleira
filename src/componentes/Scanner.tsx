import { Camera, Flashlight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { detectorDeCodigo, lerCapaComIA, lerIsbn } from '../lib/busca-livro'
import { comprimir } from '../lib/imagem'

// recursos da câmera que nem todo navegador tem (Android costuma ter; o Safari do iPhone, poucos)
type Recursos = MediaTrackCapabilities & {
  focusMode?: string[]
  zoom?: { min: number; max: number }
  torch?: boolean
}
type Ajuste = MediaTrackConstraintSet & { focusMode?: string; zoom?: number; torch?: boolean }

interface Props {
  /** false pausa a leitura (ex.: enquanto mostra o livro encontrado) */
  ativo: boolean
  onIsbn: (isbn: string) => void
}

type Estado = 'abrindo' | 'lendo' | 'sem-permissao' | 'sem-camera'

/** Câmera traseira lendo o código de barras (EAN-13 / ISBN) continuamente. */
export function Scanner({ ativo, onIsbn }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [estado, setEstado] = useState<Estado>('abrindo')
  const trilha = useRef<MediaStreamTrack | null>(null)
  const [temLanterna, setTemLanterna] = useState(false)
  const [lanterna, setLanterna] = useState(false)
  const [demorando, setDemorando] = useState(false)
  const [lendoFoto, setLendoFoto] = useState<'' | 'lendo' | 'nao-achou'>('')
  const arquivo = useRef<HTMLInputElement>(null)
  const ultimo = useRef<{ isbn: string; quando: number } | null>(null)
  const aviso = useRef(onIsbn)
  aviso.current = onIsbn

  useEffect(() => {
    let fluxo: MediaStream | null = null
    let vivo = true
    ;(async () => {
      try {
        void detectorDeCodigo() // já carrega o leitor enquanto a câmera abre
        fluxo = await navigator.mediaDevices.getUserMedia({
          // resolução maior: dá para segurar o livro mais longe (onde a câmera foca) e ainda ler as barras
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        })
        if (!vivo) return fluxo.getTracks().forEach((t) => t.stop())
        const t = fluxo.getVideoTracks()[0]
        trilha.current = t
        const rec = (t.getCapabilities?.() ?? {}) as Recursos
        const ajuste: Ajuste = {}
        if (rec.focusMode?.includes('continuous')) ajuste.focusMode = 'continuous'
        // um pouco de zoom: o celular fica longe o bastante para focar e o código ainda enche o quadro
        if (rec.zoom && rec.zoom.max >= 1.6) ajuste.zoom = Math.min(2, rec.zoom.max)
        if (Object.keys(ajuste).length) await t.applyConstraints({ advanced: [ajuste] }).catch(() => {})
        setTemLanterna(!!rec.torch)
        const v = video.current!
        v.srcObject = fluxo
        await v.play()
        setEstado('lendo')
      } catch (e) {
        if (!vivo) return
        setEstado((e as DOMException)?.name === 'NotAllowedError' ? 'sem-permissao' : 'sem-camera')
      }
    })()
    return () => {
      vivo = false
      fluxo?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  useEffect(() => {
    if (estado !== 'lendo' || !ativo) return
    let parar = false
    let t = 0
    let volta = 0
    const tela = document.createElement('canvas')
    const ctx = tela.getContext('2d', { willReadFrequently: true })
    setDemorando(false)
    const aviso8s = window.setTimeout(() => setDemorando(true), 8000)
    /** Só a faixa do meio (onde fica a mira): menos coisa para o leitor olhar, e as barras ficam maiores. */
    const miolo = (v: HTMLVideoElement) => {
      const w = v.videoWidth,
        h = v.videoHeight
      if (!ctx || !w || !h) return v
      const sw = w * 0.8,
        sh = h * 0.5
      tela.width = Math.round(sw)
      tela.height = Math.round(sh)
      ctx.drawImage(v, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, tela.width, tela.height)
      return tela
    }
    const ler = async () => {
      if (parar) return
      const v = video.current
      if (v && v.readyState >= 2) {
        try {
          const isbn = await lerIsbn(volta++ % 3 === 2 ? v : miolo(v))
          const agora = Date.now()
          // o mesmo código ainda na frente da câmera não conta de novo por 4 s
          if (isbn && !(ultimo.current?.isbn === isbn && agora - ultimo.current.quando < 4000)) {
            ultimo.current = { isbn, quando: agora }
            navigator.vibrate?.(30)
            aviso.current(isbn)
          }
        } catch {
          /* quadro ilegível: tenta o próximo */
        }
      }
      if (!parar) t = window.setTimeout(ler, 180)
    }
    void ler()
    return () => {
      parar = true
      clearTimeout(t)
      clearTimeout(aviso8s)
    }
  }, [estado, ativo])

  /** Toque no vídeo: pede para focar de novo (onde o navegador deixa). */
  function focar() {
    const t = trilha.current
    const rec = (t?.getCapabilities?.() ?? {}) as Recursos
    if (!t || !rec.focusMode?.length) return
    const modo = rec.focusMode.includes('single-shot') ? 'single-shot' : rec.focusMode[0]
    void t
      .applyConstraints({ advanced: [{ focusMode: modo } as Ajuste] })
      .then(() => {
        if (rec.focusMode!.includes('continuous')) return t.applyConstraints({ advanced: [{ focusMode: 'continuous' } as Ajuste] })
      })
      .catch(() => {})
  }

  function alternarLanterna() {
    const t = trilha.current
    if (!t) return
    const liga = !lanterna
    void t
      .applyConstraints({ advanced: [{ torch: liga } as Ajuste] })
      .then(() => setLanterna(liga))
      .catch(() => setTemLanterna(false))
  }

  /** Plano B: a câmera do próprio celular foca bem de perto. Lê as barras na foto; se não der, a IA lê os números. */
  async function pelaFoto(f: File) {
    setLendoFoto('lendo')
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' })
      let isbn = await lerIsbn(bmp).catch(() => null)
      bmp.close()
      if (!isbn) {
        const lido = await lerCapaComIA(await comprimir(f, 1280))
        isbn = lido && lido !== 'nao-e-livro' ? lido.isbn : null
      }
      if (isbn) {
        setLendoFoto('')
        navigator.vibrate?.(30)
        return aviso.current(isbn)
      }
    } catch {
      /* cai no aviso abaixo */
    }
    setLendoFoto('nao-achou')
  }

  if (estado === 'sem-permissao' || estado === 'sem-camera')
    return (
      <p role="status" className="border-t-2 border-tinta pt-3 text-[15px]">
        {estado === 'sem-permissao'
          ? 'Sem permissão para a câmera. Libere nas configurações do celular, ou digite o ISBN abaixo.'
          : 'Não deu para abrir a câmera. Digite o ISBN abaixo ou use a aba foto.'}
      </p>
    )

  const entradaFoto = (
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
        if (f) void pelaFoto(f)
      }}
    />
  )

  return (
    <>
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-bloco text-bloco-tinta">
        <video ref={video} playsInline muted onClick={focar} className={`h-full w-full object-cover ${ativo ? '' : 'opacity-40'}`} />
        {temLanterna && (
          <button
            type="button"
            onClick={alternarLanterna}
            aria-label={lanterna ? 'Desligar a lanterna' : 'Ligar a lanterna'}
            aria-pressed={lanterna}
            className={`absolute top-2 right-2 grid h-11 w-11 place-items-center ${lanterna ? 'bg-bloco-tinta text-bloco' : 'bg-bloco/70'}`}
          >
            <Flashlight size={20} aria-hidden="true" />
          </button>
        )}
        {estado === 'lendo' && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[34%] -translate-y-1/2 border-2 border-bloco-tinta">
            {ativo && <div className="absolute inset-x-0 top-1/2 h-0.5 bg-fora" />}
          </div>
        )}
        <p role="status" className="absolute inset-x-0 bottom-0 bg-bloco/85 px-3 py-2 text-[15px]">
          {estado === 'abrindo' && 'abrindo a câmera…'}
          {estado === 'lendo' && (ativo ? (demorando ? 'borrado? afaste o livro um palmo, ou toque na imagem' : 'aponte para o código de barras atrás do livro') : 'pausado')}
        </p>
      </div>
      {ativo && estado === 'lendo' && (
        <>
          {entradaFoto}
          <button
            type="button"
            onClick={() => arquivo.current?.click()}
            disabled={lendoFoto === 'lendo'}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 text-[15px] font-medium ring-1 ring-tinta/30 ring-inset disabled:opacity-60"
          >
            <Camera size={18} aria-hidden="true" />
            {lendoFoto === 'lendo' ? 'lendo a foto…' : 'não lê? tire uma foto do código'}
          </button>
          {lendoFoto === 'nao-achou' && (
            <p role="status" className="mt-1 text-[14px] text-tinta-2">
              Não deu para ler o código nessa foto. Tente com mais luz, ou digite o ISBN abaixo.
            </p>
          )}
        </>
      )}
    </>
  )
}
