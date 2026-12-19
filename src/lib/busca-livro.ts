import { supabase } from './supabase'
import { isbn13, normalizar } from './texto'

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
  sinopse: string | null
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
    sinopse: null,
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
  synopsis: string | null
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
      sinopse: resumir(br.synopsis),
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

// ---- Resumo e capa real ----

/** Encurta para um resumo de poucas frases. */
export function resumir(texto: string | null | undefined, max = 560): string | null {
  const t = (texto ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 40) return null
  if (t.length <= max) return t
  const frases = t.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [t]
  let r = ''
  for (const f of frases) {
    if ((r + f).length > max) break
    r += f
  }
  return (r || t.slice(0, max - 1) + '…').trim()
}

/** Normaliza para comparar títulos: sem acento, sem pontuação, espaços simples. */
const chave = (t: string) => normalizar(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const SOBRE_LIVRO = /livro|romance|obra|ensaio|novela|conto|poema|poesia|liter[aá]ri|fic[cç][aã]o|quadrinho|banda desenhada|biografia|mem[oó]rias/i

/** Resumo na Wikipédia em português, só se o artigo for mesmo sobre este livro. */
export async function resumoWikipedia(titulo: string, autor?: string): Promise<string | null> {
  const principal = chave(titulo.split(/[:(]/)[0])
  if (principal.length < 2) return null
  const sobrenome = normalizar(autor ?? '').split(' ').pop() ?? ''
  const busca = `${titulo.split(':')[0]} ${sobrenome} livro`.trim()
  const r = await json<{ query?: { pages?: Record<string, { title: string; index: number; description?: string; extract?: string }> } }>(
    'https://pt.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=4&prop=extracts|description&exintro=1&explaintext=1&exlimit=4&gsrsearch=' +
      encodeURIComponent(busca),
    6000,
  )
  const paginas = Object.values(r?.query?.pages ?? {}).sort((a, b) => a.index - b.index)
  for (const p of paginas) {
    const nome = chave(p.title.replace(/\(.*?\)/g, ''))
    const mesmoTitulo = nome === principal || nome.startsWith(principal + ' ') || principal.startsWith(nome + ' ')
    if (!mesmoTitulo || !p.extract) continue
    const texto = normalizar(p.extract)
    const ehLivro = SOBRE_LIVRO.test(p.description ?? '') || SOBRE_LIVRO.test(p.extract.slice(0, 200))
    if (ehLivro && (!sobrenome || texto.includes(sobrenome) || normalizar(p.description ?? '').includes(sobrenome))) return resumir(p.extract)
  }
  return null
}

function isbn10(i13: string): string | null {
  if (!i13.startsWith('978')) return null
  const c = i13.slice(3, 12)
  const s = [...c].reduce((t, d, k) => t + (10 - k) * Number(d), 0)
  const r = (11 - (s % 11)) % 11
  return c + (r === 10 ? 'X' : String(r))
}

/** Carrega a imagem e diz se é uma capa de verdade (não pixel vazio nem capa genérica). */
function capaValida(url: string, ms = 5000): Promise<boolean> {
  return new Promise((ok) => {
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    const t = setTimeout(() => ok(false), ms)
    img.onload = () => {
      clearTimeout(t)
      const w = img.naturalWidth, h = img.naturalHeight
      // o Google devolve uma capa cinza genérica de 128×184 quando não tem a real
      ok(w >= 60 && h >= 80 && !(url.includes('books.google') && w === 128 && h === 184))
    }
    img.onerror = () => {
      clearTimeout(t)
      ok(false)
    }
    img.src = url
  })
}

/** A melhor capa real disponível: editora, Amazon (edição brasileira), Open Library e, por último, Google. */
export async function capaReal(isbn: string | null, atual: string | null): Promise<string | null> {
  const candidatas: string[] = []
  if (atual && !atual.includes('openlibrary.org')) candidatas.push(atual)
  const i10 = isbn ? isbn10(isbn) : null
  if (i10) candidatas.push(`https://m.media-amazon.com/images/P/${i10}.01.L.jpg`)
  if (isbn) candidatas.push(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`)
  if (atual?.includes('openlibrary.org') && !candidatas.includes(atual)) candidatas.push(atual)
  if (isbn) candidatas.push(`https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=1`)
  // testa todas ao mesmo tempo e fica com a primeira da ordem de preferência que vale
  const validas = await Promise.all(candidatas.map((u) => capaValida(u)))
  return candidatas[validas.indexOf(true)] ?? null
}

/** Completa o que faltar: resumo e capa real. Nunca demora mais que ~6 s nem falha. */
export async function completar<T extends { titulo: string; autores: string[]; isbn: string | null; capa_url: string | null; sinopse: string | null }>(d: T): Promise<T> {
  const limite = <R,>(p: Promise<R>, padrao: R) => Promise.race([p.catch(() => padrao), new Promise<R>((r) => setTimeout(() => r(padrao), 6500))])
  const [sinopse, capa] = await Promise.all([
    d.sinopse ? d.sinopse : limite(resumoWikipedia(d.titulo, d.autores[0]), null),
    limite(capaReal(d.isbn, d.capa_url), d.capa_url),
  ])
  return { ...d, sinopse: sinopse ?? d.sinopse, capa_url: capa ?? d.capa_url }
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

// ---- Capa lida pela IA (Gemini, pela função ler-capa) ----

export interface LidoPelaIA {
  titulo: string
  subtitulo: string | null
  autores: string[]
  editora: string | null
  isbn: string | null
  caixa: number[] | null
  /** sinopse impressa na contracapa ou orelha, quando a foto mostra uma */
  sinopse: string | null
}

async function base64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/**
 * Pergunta ao Gemini que livro é este. Devolve null se não deu (sem internet, sem chave, limite do dia):
 * aí o app segue com a leitura no próprio celular.
 */
export async function lerCapaComIA(foto: Blob): Promise<LidoPelaIA | 'nao-e-livro' | null> {
  if (!navigator.onLine) return null
  try {
    const { data, error } = await supabase.functions.invoke('ler-capa', { body: { imagem: await base64(foto), tipo: foto.type || 'image/jpeg' } })
    if (error || !data) return null
    if (!data.achou) return 'nao-e-livro'
    return {
      // título pode vir vazio quando a foto é só da contracapa
 titulo: data.titulo, subtitulo: data.subtitulo, autores: data.autores ?? [], editora: data.editora, isbn: isbn13(data.isbn ?? ''), caixa: data.caixa ?? null, sinopse: resumir(data.texto_apresentacao) }
  } catch {
    return null
  }
}

/** Entre os resultados da busca, o que é mesmo este livro (título igual e, se houver, mesmo autor). */
export function oMesmoLivro(lido: LidoPelaIA, lista: Achado[]): Achado | null {
  const t = chave(lido.titulo)
  const sobrenome = chave(lido.autores[0] ?? '').split(' ').pop() ?? ''
  return (
    lista.find((a) => {
      const ta = chave(a.titulo.split(':')[0])
      const mesmoTitulo = ta === t || ta.startsWith(t + ' ') || t.startsWith(ta + ' ')
      const mesmoAutor = !sobrenome || a.autores.some((x) => chave(x).includes(sobrenome))
      return mesmoTitulo && mesmoAutor
    }) ?? null
  )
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
