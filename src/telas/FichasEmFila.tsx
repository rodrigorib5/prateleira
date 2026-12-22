import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { Acervo, Pessoas } from '../lib/ganchos'
import { Livro } from './Livro'

interface Props {
  id: string
  /** os livros da lista de onde a ficha foi aberta, na mesma ordem */
  fila: string[]
  acervo: Acervo
  pessoas: Pessoas
  onFechar: () => void
  onAbrir: (id: string, fila?: string[]) => void
  onPassar: (id: string) => void
}

/** -1 = livro anterior, 1 = próximo */
export type Lado = -1 | 1

/** movimento (px) que decide se o dedo está passando o livro ou rolando a página */
const FOLGA = 10
/** faixa das bordas que fica para o gesto de voltar do celular */
const BORDA = 20
/** passa com um arrasto deste tanto da largura, ou com um peteleco desta velocidade (px/ms) */
const DISTANCIA = 0.35
const PETELECO = 0.35
/** rigidez da mola (1/s), sem quique: assenta em uns 300 ms */
const MOLA = 21

const menosMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A ficha aberta, com as vizinhas dos lados: arrastar o dedo passa para o livro anterior ou o próximo.
 * As vizinhas só existem enquanto a tela se move. A posição vai direto no estilo, sem passar pelo React.
 */
export function FichasEmFila({ id, fila, acervo, pessoas, onFechar, onAbrir, onPassar }: Props) {
  const tela = useRef<HTMLDivElement>(null)
  const trilho = useRef<HTMLDivElement>(null)
  const [movendo, setMovendo] = useState(false)

  const x = useRef(0)
  const quadro = useRef(0)
  const dedo = useRef<{ id: number; x: number; y: number; base: number; preso: boolean; rastro: { x: number; t: number }[] } | null>(null)
  // passagem pedida: ao trocar o livro, a posição é recontada a partir dele e a mola termina o caminho
  const passagem = useRef<{ lado: Lado; velocidade: number; foco: boolean } | null>(null)

  // quem foi excluído enquanto a ficha estava aberta sai da fila
  const vivos = useMemo(() => fila.filter((i) => i === id || acervo.porId.has(i)), [fila, id, acervo.porId])
  const i = vivos.indexOf(id)
  const anterior = i > 0 ? vivos[i - 1] : undefined
  const proximo = i >= 0 ? vivos[i + 1] : undefined
  const vizinho = (lado: Lado) => (lado < 0 ? anterior : proximo)

  function mover(para: number) {
    x.current = para
    if (trilho.current) trilho.current.style.transform = para ? `translateX(${para}px)` : ''
  }

  /** Leva a tela até o lugar, partindo da velocidade do dedo (px/s). */
  function assentar(velocidade: number) {
    cancelAnimationFrame(quadro.current)
    const x0 = x.current
    if (!x0 || menosMovimento()) {
      mover(0)
      setMovendo(false)
      return
    }
    const inicio = performance.now()
    const c = velocidade + MOLA * x0
    const passo = (agora: number) => {
      const t = Math.max(0, agora - inicio) / 1000
      const p = (x0 + c * t) * Math.exp(-MOLA * t)
      if (t > 0.1 && Math.abs(p) < 0.5) {
        mover(0)
        setMovendo(false)
        return
      }
      mover(p)
      quadro.current = requestAnimationFrame(passo)
    }
    quadro.current = requestAnimationFrame(passo)
  }

  function passar(lado: Lado, velocidade = 0, foco = false) {
    const outro = vizinho(lado)
    if (!outro) return
    cancelAnimationFrame(quadro.current)
    passagem.current = { lado, velocidade, foco }
    setMovendo(true)
    onPassar(outro)
  }

  useLayoutEffect(() => {
    const p = passagem.current
    if (!p) return
    passagem.current = null
    mover(x.current + p.lado * (tela.current?.clientWidth ?? 0))
    assentar(p.velocidade)
    if (p.foco) {
      // o botão tocado ficou na ficha que saiu: o foco continua no mesmo botão da nova
      const ficha = trilho.current?.querySelector<HTMLElement>('[data-atual]')
      const botao = ficha?.querySelector<HTMLButtonElement>(`[data-passar="${p.lado}"]:not(:disabled)`)
      ;(botao ?? ficha)?.focus({ preventScroll: true })
    }
    // só quando o livro muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => () => cancelAnimationFrame(quadro.current), [])

  function aoTocar(e: PointerEvent) {
    if (e.pointerType === 'mouse' || !e.isPrimary || vivos.length < 2) return
    if ((e.target as Element).closest('dialog, [role="dialog"], input, textarea, select')) return
    if (e.clientX < BORDA || e.clientX > innerWidth - BORDA) return
    // segura a tela se ela ainda estava assentando
    cancelAnimationFrame(quadro.current)
    dedo.current = { id: e.pointerId, x: e.clientX, y: e.clientY, base: x.current, preso: false, rastro: [] }
  }

  function aoMover(e: PointerEvent) {
    const d = dedo.current
    if (!d || d.id !== e.pointerId) return
    if (!d.preso) {
      const dx = Math.abs(e.clientX - d.x)
      const dy = Math.abs(e.clientY - d.y)
      if (dx < FOLGA && dy < FOLGA) return
      if (dx <= dy) return soltar(0)
      d.preso = true
      d.x = e.clientX
      tela.current?.setPointerCapture(e.pointerId)
      // a nota que estava sendo escrita é salva ao perder o foco
      const foco = document.activeElement
      if (foco instanceof HTMLElement && tela.current?.contains(foco)) foco.blur()
      setMovendo(true)
    }
    d.rastro = [...d.rastro.filter((r) => e.timeStamp - r.t < 100), { x: e.clientX, t: e.timeStamp }]
    const largura = tela.current?.clientWidth ?? 1
    const p = Math.max(-largura, Math.min(largura, d.base + e.clientX - d.x))
    // na ponta da fila a tela resiste, em vez de travar
    mover(p && !vizinho(p < 0 ? 1 : -1) ? p * 0.2 : p)
  }

  function soltar(velocidade: number) {
    dedo.current = null
    assentar(velocidade)
  }

  function aoSoltar(e: PointerEvent) {
    const d = dedo.current
    if (!d || d.id !== e.pointerId) return
    if (!d.preso) return soltar(0)
    const rastro = d.rastro.filter((r) => e.timeStamp - r.t < 100)
    const tempo = rastro.length ? e.timeStamp - rastro[0].t : 0
    const v = tempo > 0 ? (e.clientX - rastro[0].x) / tempo : 0
    const p = x.current
    // peteleco: vale a direção do dedo, mesmo se a tela ainda estava assentando da passagem anterior
    const peteleco = Math.abs(v) > PETELECO && Math.sign(v) === Math.sign(e.clientX - d.x)
    const lado: Lado = (peteleco ? v : p) < 0 ? 1 : -1
    const voltando = lado * v > 0.1
    const longe = Math.abs(p) > (tela.current?.clientWidth ?? 1) * DISTANCIA
    if (vizinho(lado) && (peteleco || (longe && !voltando))) {
      dedo.current = null
      passar(lado, v * 1000)
    } else soltar(vizinho(lado) ? v * 1000 : 0)
  }

  function aoCancelar(e: PointerEvent) {
    if (dedo.current?.id === e.pointerId) soltar(0)
  }

  const fichas: { id: string; lado: -1 | 0 | 1 }[] = [
    ...(movendo && anterior ? [{ id: anterior, lado: -1 as const }] : []),
    { id, lado: 0 },
    ...(movendo && proximo ? [{ id: proximo, lado: 1 as const }] : []),
  ]

  return (
    <div
      ref={tela}
      className="tela-por-cima fixed inset-0 z-30 overflow-hidden bg-papel"
      onPointerDown={aoTocar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoCancelar}
    >
      <div ref={trilho} className="absolute inset-0">
        {fichas.map((f) => (
          <Livro
            key={f.id}
            id={f.id}
            lado={f.lado}
            acervo={acervo}
            pessoas={pessoas}
            onFechar={onFechar}
            onAbrir={onAbrir}
            passar={vivos.length > 1 ? { anterior: !!anterior, proximo: !!proximo, ir: (l) => passar(l, 0, true) } : undefined}
          />
        ))}
      </div>
    </div>
  )
}
