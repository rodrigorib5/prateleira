import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { atualizarAgora, ouvirAtualizacao } from '../lib/atualizacao'

/** Faixa que aparece quando há versão nova do app publicada. */
export function AvisoAtualizacao() {
  const [pendente, setPendente] = useState(false)
  useEffect(() => ouvirAtualizacao(setPendente), [])
  if (!pendente) return null
  return (
    <div role="status" className="aviso-versao fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
      <button type="button" onClick={atualizarAgora} className="flex min-h-12 max-w-full items-center gap-2 bg-tinta px-4 py-2.5 text-left text-[15px] text-papel shadow-[0_6px_16px_rgb(0_0_0/0.25)]">
        <RefreshCw size={18} aria-hidden="true" className="shrink-0" />
        <span>
          nova versão da prateleira · <strong className="font-semibold underline underline-offset-4">atualizar</strong>
        </span>
      </button>
    </div>
  )
}
