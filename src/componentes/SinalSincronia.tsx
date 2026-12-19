import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { useSincronia } from '../lib/ganchos'

/** Estado da sincronia em uma palavra, para quem está diante da estante sem sinal. */
export function SinalSincronia() {
  const s = useSincronia()
  if (!s) return null
  const [Icone, texto] = !s.online
    ? [CloudOff, s.pendentes ? `offline · ${s.pendentes} a enviar` : 'offline']
    : s.sincronizando || s.pendentes
      ? [RefreshCw, 'enviando']
      : [Cloud, 'em dia']
  return (
    <p role="status" className="flex items-center gap-1.5 text-[13px] whitespace-nowrap opacity-80">
      <Icone size={15} aria-hidden="true" className={s.sincronizando ? 'animate-spin [animation-duration:2s]' : ''} />
      {texto}
    </p>
  )
}
