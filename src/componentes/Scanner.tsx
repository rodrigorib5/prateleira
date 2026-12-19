import { useEffect, useRef, useState } from 'react'
import { detectorDeCodigo, lerIsbn } from '../lib/busca-livro'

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
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        if (!vivo) return fluxo.getTracks().forEach((t) => t.stop())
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
    const ler = async () => {
      if (parar) return
      const v = video.current
      if (v && v.readyState >= 2) {
        try {
          const isbn = await lerIsbn(v)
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
    }
  }, [estado, ativo])

  if (estado === 'sem-permissao' || estado === 'sem-camera')
    return (
      <p role="status" className="border-t-2 border-tinta pt-3 text-[15px]">
        {estado === 'sem-permissao'
          ? 'Sem permissão para a câmera. Libere nas configurações do celular, ou digite o ISBN abaixo.'
          : 'Não deu para abrir a câmera. Digite o ISBN abaixo ou use a aba foto.'}
      </p>
    )

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-bloco text-bloco-tinta">
      <video ref={video} playsInline muted className={`h-full w-full object-cover ${ativo ? '' : 'opacity-40'}`} />
      {estado === 'lendo' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[34%] -translate-y-1/2 border-2 border-bloco-tinta">
          {ativo && <div className="absolute inset-x-0 top-1/2 h-0.5 bg-fora" />}
        </div>
      )}
      <p role="status" className="absolute inset-x-0 bottom-0 bg-bloco/85 px-3 py-2 text-[15px]">
        {estado === 'abrindo' && 'abrindo a câmera…'}
        {estado === 'lendo' && (ativo ? 'aponte para o código de barras atrás do livro' : 'pausado')}
      </p>
    </div>
  )
}
