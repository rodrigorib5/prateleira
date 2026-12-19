import { memo } from 'react'

/** Número estável a partir do id: o mesmo livro sempre ganha a mesma capa. */
function semente(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

const LARG = 120
const ALT = 180
const MARGEM = 10
// largura média de uma letra minúscula da Jost, em em
const LETRA = 0.54

function tamanhoPara(palavras: string[], max: number) {
  const maior = Math.max(...palavras.map((p) => p.length), 1)
  return Math.max(9, Math.min(max, (LARG - MARGEM * 2) / (maior * LETRA)))
}

function quebrar(titulo: string, maxPalavras = 6) {
  const p = titulo.toLowerCase().replace(/[:;,.]+$/, '').split(/\s+/).filter(Boolean)
  // palavra muito longa vira duas linhas, com hífen
  const r: string[] = []
  for (const w of p.slice(0, maxPalavras)) {
    if (w.length > 11) r.push(w.slice(0, Math.ceil(w.length / 2)) + '-', w.slice(Math.ceil(w.length / 2)))
    else r.push(w)
  }
  if (p.length > maxPalavras) r[r.length - 1] += '…'
  return r
}

interface Props {
  id: string
  titulo: string
  autor?: string
  className?: string
}

/**
 * Capa composta como poesia concreta (grade, minúsculas, preto e branco).
 * Quatro arranjos: pilha, negativo, grade e eco.
 */
export const CapaConcreta = memo(function CapaConcreta({ id, titulo, autor, className }: Props) {
  const s = semente(id)
  const arranjo = s % 4
  const palavras = quebrar(titulo)
  const autorCurto = (autor ?? '').toLowerCase().split(/\s+/).slice(-2).join(' ')
  const escuro = arranjo === 1
  const fundo = escuro ? '#121212' : '#ffffff'
  const tinta = escuro ? '#f5f5f2' : '#121212'

  let corpo: React.ReactNode
  if (arranjo === 2) {
    // grade: a primeira palavra montada letra a letra nas células; o resto embaixo
    const [primeira, ...resto] = palavras
    const letras = [...primeira.replace(/-$/, '')].slice(0, 18)
    const linhas: React.ReactNode[] = []
    for (let x = 20; x < LARG; x += 20) linhas.push(<line key={`v${x}`} x1={x} y1={0} x2={x} y2={ALT} />)
    for (let y = 20; y < ALT; y += 20) linhas.push(<line key={`h${y}`} x1={0} y1={y} x2={LARG} y2={y} />)
    corpo = (
      <>
        <g stroke="#121212" strokeOpacity={0.12} strokeWidth={0.5}>
          {linhas}
        </g>
        {letras.map((l, i) => (
          <text key={i} x={10 + (i % 6) * 20} y={34 + Math.floor(i / 6) * 20} fontSize={19} fontWeight={600} textAnchor="middle" fill={tinta}>
            {l}
          </text>
        ))}
        {resto.length > 0 && (
          <text x={MARGEM} y={ALT - 34} fontSize={tamanhoPara(resto, 13)} fontWeight={500} fill={tinta}>
            {resto.join(' ').slice(0, 26)}
          </text>
        )}
      </>
    )
  } else if (arranjo === 3) {
    // eco: a palavra mais forte se repete, cada vez mais leve
    const forte = palavras.reduce((a, b) => (b.length > a.length ? b : a), palavras[0]).replace(/-$/, '')
    const t = tamanhoPara([forte], 30)
    corpo = (
      <>
        {[800, 600, 400, 300, 200].map((peso, i) => (
          <text key={peso} x={MARGEM} y={MARGEM + t * 0.8 + i * t * 0.92} fontSize={t} fontWeight={peso} fill={tinta} opacity={1 - i * 0.16}>
            {forte}
          </text>
        ))}
        <text x={MARGEM} y={ALT - 34} fontSize={tamanhoPara([palavras.join(' ').slice(0, 22)], 11)} fontWeight={500} fill={tinta}>
          {palavras.join(' ').slice(0, 26)}
        </text>
      </>
    )
  } else {
    // pilha (branco) e negativo (preto): uma palavra por linha
    const t = tamanhoPara(palavras, 28)
    const passo = t * 0.98
    const altura = palavras.length * passo
    const y0 = escuro ? ALT - 30 - altura + t * 0.8 : MARGEM + t * 0.8
    corpo = palavras.slice(0, Math.floor((ALT - 44) / passo)).map((w, i) => (
      <text key={i} x={MARGEM} y={y0 + i * passo} fontSize={t} fontWeight={i === 0 ? 700 : 500} fill={tinta}>
        {w}
      </text>
    ))
  }

  return (
    <svg viewBox={`0 0 ${LARG} ${ALT}`} className={className} role="img" aria-label={`Capa de ${titulo}`} style={{ fontFamily: 'Jost, sans-serif' }}>
      <rect width={LARG} height={ALT} fill={fundo} />
      {corpo}
      <line x1={MARGEM} y1={ALT - 22} x2={LARG - MARGEM} y2={ALT - 22} stroke={tinta} strokeWidth={1} />
      <text x={MARGEM} y={ALT - 10} fontSize={8.5} fontWeight={500} fill={tinta} opacity={0.75}>
        {autorCurto.slice(0, 24)}
      </text>
    </svg>
  )
})
