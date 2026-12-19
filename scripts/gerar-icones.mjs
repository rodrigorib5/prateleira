// Gera os ícones do PWA a partir da marca (quatro lombadas). Uso: node scripts/gerar-icones.mjs public/icons
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const out = process.argv[2]
// "pad" = margem extra de papel (maskable / apple), para a marca não ser cortada
const marca = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${48 + 2 * pad} ${48 + 2 * pad}" width="100%" height="100%">
<rect x="${-pad}" y="${-pad}" width="${48 + 2 * pad}" height="${48 + 2 * pad}" fill="#f5f5f2"/>
<rect x="7" y="9" width="8" height="31" fill="#121212"/>
<rect x="16" y="15" width="7" height="25" fill="#2347d6"/>
<rect x="24" y="12" width="7" height="28" fill="#0b8048"/>
<rect x="32.5" y="18" width="8" height="22" fill="#f5f5f2" stroke="#121212" stroke-width="1.5"/>
<rect x="5" y="40" width="38" height="3" fill="#121212"/></svg>`
const jobs = [
  ['icon-192.png', 192, marca(0)],
  ['icon-512.png', 512, marca(0)],
  ['icon-maskable-512.png', 512, marca(9)],
  ['apple-touch-icon.png', 180, marca(3)],
]
const b = await chromium.launch()
for (const [nome, px, svg] of jobs) {
  const p = await b.newPage({ viewport: { width: px, height: px } })
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`)
  await p.screenshot({ path: `${out}/${nome}`, omitBackground: true })
  await p.close()
}
await b.close()
writeFileSync(`${out}/../favicon.svg`, marca(0).replace(' width="100%" height="100%"', ''))
