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

/** Quebra um texto em até `max` linhas cabendo na largura, no tamanho dado. */
function linhasPara(texto: string, tam: number, max: number) {
  const cabe = Math.floor((LARG - MARGEM * 2) / (tam * LETRA))
  const r: string[] = []
  let atual = ''
  for (const w of texto.split(' ')) {
    const tenta = atual ? `${atual} ${w}` : w
    if (tenta.length <= cabe) atual = tenta
    else {
      if (atual) r.push(atual)
      atual = w.length > cabe ? w.slice(0, cabe - 1) + '…' : w
    }
  }
  if (atual) r.push(atual)
  if (r.length > max) {
    const ult = r[max - 1]
    return [...r.slice(0, max - 1), (ult.length >= cabe ? ult.slice(0, cabe - 1) : ult) + '…']
  }
  return r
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
  const nomeAutor = (autor ?? '').toLowerCase().trim()
  const autorCurto = nomeAutor.length <= 22 ? nomeAutor : (nomeAutor.split(/\s+/).pop() ?? '')
  const escuro = arranjo === 1
  const fundo = escuro ? '#121212' : '#ffffff'
  const tinta = escuro ? '#f5f5f2' : '#121212'

  let corpo: React.ReactNode
  if (arranjo === 2) {
    // grade: a primeira palavra montada letra a letra nas células; o resto embaixo
    const [primeira, ...resto] = palavras
    const letras = [...primeira.replace(/-$/, '')].slice(0, 15)
    // colunas equilibradas: "caderno" vira 4+3, não 6+1
    const cols = Math.min(5, Math.ceil(letras.length / Math.ceil(letras.length / 5)))
    const x0 = (LARG - cols * 20) / 2
    const linhas: React.ReactNode[] = []
    for (let x = 20; x < LARG; x += 20) linhas.push(<line key={`v${x}`} x1={x} y1={0} x2={x} y2={ALT} />)
    for (let y = 20; y < ALT; y += 20) linhas.push(<line key={`h${y}`} x1={0} y1={y} x2={LARG} y2={y} />)
    const restoLinhas = resto.length ? linhasPara(resto.join(' '), 12, 2) : []
    corpo = (
      <>
        <g stroke="#121212" strokeOpacity={0.12} strokeWidth={0.5}>
          {linhas}
        </g>
        {letras.map((l, i) => (
          <text key={i} x={x0 + 10 + (i % cols) * 20} y={34 + Math.floor(i / cols) * 20} fontSize={19} fontWeight={600} textAnchor="middle" fill={tinta}>
            {l}
          </text>
        ))}
        {restoLinhas.map((linha, i) => (
          <text key={`r${i}`} x={MARGEM} y={ALT - 32 - (restoLinhas.length - 1 - i) * 14} fontSize={12} fontWeight={500} fill={tinta}>
            {linha}
          </text>
        ))}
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
        {linhasPara(palavras.join(' '), 11, 2).map((linha, i, todas) => (
          <text key={`l${i}`} x={MARGEM} y={ALT - 32 - (todas.length - 1 - i) * 13} fontSize={11} fontWeight={500} fill={tinta}>
            {linha}
          </text>
        ))}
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
    <svg viewBox={`0 0 ${LARG} ${ALT}`} className={className} role="img" aria-label={`Capa de ${titulo}`} textRendering="geometricPrecision" style={{ fontFamily: 'Jost, sans-serif' }}>
      <rect width={LARG} height={ALT} fill={fundo} />
      {corpo}
      <line x1={MARGEM} y1={ALT - 22} x2={LARG - MARGEM} y2={ALT - 22} stroke={tinta} strokeWidth={1} />
      <text x={MARGEM} y={ALT - 10} fontSize={10} fontWeight={500} fill={tinta} opacity={0.8}>
        {autorCurto.slice(0, 20)}
      </text>
    </svg>
  )
})
