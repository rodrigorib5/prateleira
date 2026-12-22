import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  aberta: boolean
  titulo: string
  onFechar: () => void
  children: ReactNode
  rodape?: ReactNode
}

/** Folha que sobe de baixo (dialog nativo: foco preso, Esc fecha, fundo inerte). */
export function Folha({ aberta, titulo, onFechar, children, rodape }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const corpo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberta && !d.open) {
      d.showModal()
      corpo.current?.scrollTo({ top: 0 })
      d.querySelector<HTMLElement>('[data-foco-inicial]')?.focus({ preventScroll: true })
    }
    if (!aberta && d.open) d.close()
  }, [aberta])

  return (
    <dialog
      ref={ref}
      className="folha"
      aria-label={titulo}
      // o React faz o "close" subir: sem isto, fechar uma folha aberta de dentro de outra fecharia as duas
      onClose={(e) => {
        if (e.target === ref.current) onFechar()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onFechar()
      }}
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-center justify-between border-b border-filete px-4 pt-3 pb-2">
          <h2 className="text-[19px] font-semibold lowercase">{titulo}</h2>
          <button type="button" onClick={onFechar} className="-mr-2 grid h-11 w-11 place-items-center text-tinta-2 active:bg-folha" aria-label="Fechar">
            <X size={22} />
          </button>
        </div>
        <div ref={corpo} className="flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-4">
          {children}
        </div>
        {rodape && <div className="pb-seguro border-t border-filete bg-papel px-4 pt-3">{rodape}</div>}
      </div>
    </dialog>
  )
}
