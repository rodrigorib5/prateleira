import { isbn13 } from './texto'

/** Dados encontrados para um livro, antes de virar registro no acervo. */
export interface Achado {
  isbn: string | null
  titulo: string
  subtitulo: string | null
  autores: string[]
  editora: string | null
  ano: number | null
  paginas: number | null
  altura_cm: number | null
  capa_url: string | null
  fonte: 'brasilapi' | 'openlibrary'
}

const OL_CAMPOS = 'key,title,subtitle,author_name,isbn,cover_i,first_publish_year,publisher,number_of_pages_median'

interface DocOL {
  title: string
  subtitle?: string
  author_name?: string[]
  isbn?: string[]
  cover_i?: number
  first_publish_year?: number
  publisher?: string[]
  number_of_pages_median?: number
}

async function json<T>(url: string, ms = 9000): Promise<T | null> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(url, { signal: ctl.signal })
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}

const capaOL = (doc: DocOL, isbn: string | null) =>
  doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : null

/** Prefere a edição brasileira (978-85 / 978-65) entre os ISBNs de uma obra. */
function melhorIsbn(lista: string[] | undefined): string | null {
  const validos = (lista ?? []).map(isbn13).filter((x): x is string => !!x)
  return validos.find((i) => i.startsWith('97885') || i.startsWith('97865')) ?? validos[0] ?? null
}

function deOL(doc: DocOL, isbn?: string): Achado {
  const i = isbn ?? melhorIsbn(doc.isbn)
  return {
    isbn: i,
    titulo: doc.title,
    subtitulo: doc.subtitle ?? null,
    autores: [...new Set(doc.author_name ?? [])].slice(0, 6),
    editora: doc.publisher?.[0] ?? null,
    ano: doc.first_publish_year ?? null,
    paginas: doc.number_of_pages_median ?? null,
    altura_cm: null,
    capa_url: capaOL(doc, i),
    fonte: 'openlibrary',
  }
}

interface BrasilApi {
  isbn: string
  title: string
  subtitle: string | null
  authors: string[] | null
  publisher: string | null
  year: number | null
  page_count: number | null
  dimensions: { height?: number; unit?: string } | null
  cover_url: string | null
}

/** Busca pelo ISBN: BrasilAPI (editoras brasileiras) e, se faltar, Open Library. */
export async function porIsbn(entrada: string): Promise<Achado | null> {
  const isbn = isbn13(entrada)
  if (!isbn) return null
  const [br, ol] = await Promise.all([
    json<BrasilApi>(`https://brasilapi.com.br/api/isbn/v1/${isbn}`),
    json<{ docs: DocOL[] }>(`https://openlibrary.org/search.json?isbn=${isbn}&fields=${OL_CAMPOS}&limit=1`),
  ])
  const doc = ol?.docs?.[0]
  if (br?.title) {
    const altura = br.dimensions?.height && br.dimensions.unit === 'CENTIMETER' ? br.dimensions.height : null
    return {
      isbn,
      titulo: br.title,
      subtitulo: br.subtitle || null,
      autores: (br.authors ?? []).slice(0, 6),
      editora: br.publisher,
      ano: br.year,
      paginas: br.page_count,
      altura_cm: altura && altura >= 5 && altura <= 80 ? altura : null,
      capa_url: br.cover_url?.startsWith('https://') ? br.cover_url : doc ? capaOL(doc, isbn) : `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`,
      fonte: 'brasilapi',
    }
  }
  return doc ? deOL(doc, isbn) : null
}

/** Busca por título, autor ou trecho lido da capa. */
export async function porTexto(q: string): Promise<Achado[]> {
  const termo = q.trim()
  if (termo.length < 2) return []
  const isbn = isbn13(termo)
  if (isbn) {
    const a = await porIsbn(isbn)
    return a ? [a] : []
  }
  const r = await json<{ docs: DocOL[] }>(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(termo)}&fields=${OL_CAMPOS}&limit=12&lang=pt`,
  )
  return (r?.docs ?? []).filter((d) => d.title).map((d) => deOL(d))
}

// ---- Código de barras ----

type Detector = { detect(fonte: ImageBitmapSource): Promise<{ rawValue: string; format: string }[]> }
let detector: Promise<Detector> | null = null

/** Detector de EAN-13: o nativo (Android/Chrome) ou o WebAssembly embutido (iPhone). */
export function detectorDeCodigo(): Promise<Detector> {
  detector ??= (async () => {
    const nativo = (globalThis as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
    if (nativo && (await nativo.getSupportedFormats()).includes('ean_13')) return new nativo({ formats: ['ean_13'] })
    const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([
      import('barcode-detector/ponyfill'),
      import('zxing-wasm/reader/zxing_reader.wasm?url'),
    ])
    prepareZXingModule({ overrides: { locateFile: (p: string, prefixo: string) => (p.endsWith('.wasm') ? wasm : prefixo + p) } })
    return new BarcodeDetector({ formats: ['ean_13'] })
  })()
  return detector
}

/** ISBN lido de um quadro (vídeo ou foto), se houver. */
export async function lerIsbn(fonte: ImageBitmapSource): Promise<string | null> {
  const d = await detectorDeCodigo()
  const achados = await d.detect(fonte)
  for (const a of achados) {
    const i = isbn13(a.rawValue)
    if (i) return i
  }
  return null
}

// ---- Texto da capa (OCR, roda no aparelho) ----

/** Lê as linhas maiores da capa (normalmente título e autor) para buscar o livro. */
export async function lerCapa(foto: Blob, progresso?: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(['por', 'eng'], 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') progresso?.(m.progress)
    },
  })
  try {
    const { data } = await worker.recognize(foto, {}, { blocks: true })
    type L = { text: string; confidence: number; bbox: { y0: number; y1: number } }
    const linhas: L[] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines as unknown as L[]))
    const boas = linhas
      .map((l) => ({ ...l, text: l.text.replace(/[^\p{L}\p{N}' :,.-]/gu, ' ').replace(/\s+/g, ' ').trim() }))
      .filter((l) => l.confidence > 45 && /\p{L}{3,}/u.test(l.text))
      .sort((a, b) => b.bbox.y1 - b.bbox.y0 - (a.bbox.y1 - a.bbox.y0))
    return boas
      .slice(0, 3)
      .map((l) => l.text)
      .join(' ')
      .slice(0, 120)
  } finally {
    await worker.terminate()
  }
}
