import { deCategorias, soDaLista } from './generos'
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
  /** gêneros da lista fixa, traduzidos das categorias das bases */
  generos: string[]
  fonte: 'brasilapi' | 'openlibrary' | 'google'
}

const OL_CAMPOS = 'key,title,subtitle,author_name,isbn,cover_i,first_publish_year,publisher,number_of_pages_median,subject'

interface DocOL {
  title: string
  subtitle?: string
  author_name?: string[]
  isbn?: string[]
  cover_i?: number
  first_publish_year?: number
  publisher?: string[]
  number_of_pages_median?: number
  subject?: string[]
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
    generos: deCategorias(doc.subject?.slice(0, 30)),
    fonte: 'openlibrary',
  }
}

// ---- Google Books (bom de autoria e resumo de edições brasileiras; sem chave) ----

interface VolumeGB {
  title?: string
  subtitle?: string
  authors?: string[]
  publisher?: string
  publishedDate?: string
  description?: string
  pageCount?: number
  categories?: string[]
  industryIdentifiers?: { type: string; identifier: string }[]
  imageLinks?: { thumbnail?: string }
}

const GB_CAMPOS = 'items(volumeInfo(title,subtitle,authors,publisher,publishedDate,description,pageCount,categories,industryIdentifiers,imageLinks/thumbnail))'

/** Tira as marcas de HTML que o Google às vezes deixa na descrição. */
const semHtml = (t: string) =>
  t
    .replace(/<br\s*\/?>|<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")

function deGB(v: VolumeGB, isbn?: string | null): Achado | null {
  if (!v.title) return null
  const ids = (v.industryIdentifiers ?? []).map((x) => x.identifier)
  const i = isbn ?? melhorIsbn(ids)
  const ano = Number(v.publishedDate?.slice(0, 4))
  return {
    isbn: i,
    titulo: v.title,
    subtitulo: v.subtitle ?? null,
    autores: [...new Set(v.authors ?? [])].slice(0, 6),
    editora: v.publisher ?? null,
    ano: ano >= 1400 && ano <= 2200 ? ano : null,
    paginas: v.pageCount || null,
    altura_cm: null,
    capa_url: v.imageLinks?.thumbnail?.replace('http://', 'https://') ?? null,
    sinopse: resumir(semHtml(v.description ?? '')),
    generos: deCategorias(v.categories),
    fonte: 'google',
  }
}

// Sem chave o Google divide uma cota com todo mundo e quase sempre recusa (429); com chave, são 1.000 por dia
const CHAVE_GB = import.meta.env.VITE_GOOGLE_BOOKS_KEY as string | undefined

/** Busca no Google Books: "isbn:978…" ou texto livre. */
export async function googleLivros(q: string, max = 10): Promise<Achado[]> {
  const r = await json<{ items?: { volumeInfo: VolumeGB }[] }>(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${max}&printType=books&fields=${GB_CAMPOS}${CHAVE_GB ? `&key=${CHAVE_GB}` : ''}`, 7000)
  const isbn = q.startsWith('isbn:') ? q.slice(5) : null
  return (r?.items ?? []).map((x) => deGB(x.volumeInfo, isbn)).filter((x): x is Achado => !!x)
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

const sobrenomeDe = (nome: string) => chave(nome).split(' ').pop() ?? ''

/**
 * O Google Books mistura tradução e ilustração na autoria ("George Orwell, Heloisa Jahn, Alexandre Hubner").
 * Se a outra base lista só parte desses nomes, os que sobram não são autoria: fica a lista da outra base.
 */
function autoria(a: Achado, b: Achado): string[] {
  if (!a.autores.length) return b.autores
  const [google, outra] = a.fonte === 'google' ? [a, b] : b.fonte === 'google' ? [b, a] : [null, null]
  if (!google || !outra || !outra.autores.length || google.autores.length <= outra.autores.length) return a.autores
  const doGoogle = new Set(google.autores.map(sobrenomeDe))
  return outra.autores.every((n) => doGoogle.has(sobrenomeDe(n))) ? outra.autores : a.autores
}

/** Junta duas fichas do mesmo livro: fica com a primeira e completa o que faltar com a segunda. */
function juntar(a: Achado, b: Achado | undefined): Achado {
  if (!b) return a
  return {
    ...a,
    subtitulo: a.subtitulo ?? b.subtitulo,
    autores: autoria(a, b),
    editora: a.editora ?? b.editora,
    ano: a.ano ?? b.ano,
    paginas: a.paginas ?? b.paginas,
    capa_url: a.capa_url ?? b.capa_url,
    sinopse: a.sinopse ?? b.sinopse,
    generos: [...new Set([...a.generos, ...b.generos])].slice(0, 3),
  }
}

/** Busca pelo ISBN: BrasilAPI (editoras brasileiras), Google Books e Open Library; uma completa a outra. */
export async function porIsbn(entrada: string): Promise<Achado | null> {
  const isbn = isbn13(entrada)
  if (!isbn) return null
  const [br, ol, gb] = await Promise.all([
    json<BrasilApi>(`https://brasilapi.com.br/api/isbn/v1/${isbn}`),
    json<{ docs: DocOL[] }>(`https://openlibrary.org/search.json?isbn=${isbn}&fields=${OL_CAMPOS}&limit=1`),
    googleLivros(`isbn:${isbn}`, 1).catch(() => []),
  ])
  const doc = ol?.docs?.[0]
  const google = gb[0]
  const aberto = doc ? deOL(doc, isbn) : undefined
  if (br?.title) {
    const altura = br.dimensions?.height && br.dimensions.unit === 'CENTIMETER' ? br.dimensions.height : null
    const daBr: Achado = {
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
      generos: [],
      fonte: 'brasilapi',
    }
    return juntar(juntar(daBr, aberto), google)
  }
  if (google) return juntar(google, aberto)
  return aberto ?? null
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
  const [gb, r] = await Promise.all([
    googleLivros(termo, 10).catch(() => []),
    json<{ docs: DocOL[] }>(`https://openlibrary.org/search.json?q=${encodeURIComponent(termo)}&fields=${OL_CAMPOS}&limit=12&lang=pt`),
  ])
  const ol = (r?.docs ?? []).filter((d) => d.title).map((d) => deOL(d))
  // Google primeiro (edições brasileiras, com autoria e resumo); a Open Library completa e acrescenta
  const lista: Achado[] = []
  for (const a of [...gb, ...ol]) {
    const k =
      chave(a.titulo.split(':')[0]) +
      '|' +
      chave(a.autores[0] ?? '')
        .split(' ')
        .pop()
    const i = lista.findIndex(
      (x) =>
        (a.isbn && x.isbn === a.isbn) ||
        chave(x.titulo.split(':')[0]) +
          '|' +
          chave(x.autores[0] ?? '')
            .split(' ')
            .pop() ===
          k,
    )
    if (i < 0) lista.push(a)
    else lista[i] = juntar(lista[i], a)
  }
  return lista.slice(0, 12)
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
const chave = (t: string) =>
  normalizar(t)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

const SOBRE_LIVRO = /livro|romance|obra|ensaio|novela|conto|poema|poesia|liter[aá]ri|fic[cç][aã]o|quadrinho|banda desenhada|biografia|mem[oó]rias/i

/** Resumo na Wikipédia em português, só se o artigo for mesmo sobre este livro. */
export async function resumoWikipedia(titulo: string, autor?: string): Promise<string | null> {
  const principal = chave(titulo.split(/[:(]/)[0])
  if (principal.length < 2) return null
  const sobrenome =
    normalizar(autor ?? '')
      .split(' ')
      .pop() ?? ''
  const busca = `${titulo.split(':')[0]} ${sobrenome} livro`.trim()
  const r = await json<{
    query?: {
      pages?: Record<string, { title: string; index: number; description?: string; extract?: string }>
    }
  }>(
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
      const w = img.naturalWidth,
        h = img.naturalHeight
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

/** O mesmo livro no Google Books (pelo ISBN ou por título e autoria), para completar o que faltar. */
async function noGoogle(d: { titulo: string; autores: string[]; isbn: string | null }): Promise<Achado | null> {
  if (d.isbn) {
    const [a] = await googleLivros(`isbn:${d.isbn}`, 1)
    if (a) return a
  }
  const t = chave(d.titulo.split(':')[0])
  if (t.length < 2) return null
  const sobrenome =
    chave(d.autores[0] ?? '')
      .split(' ')
      .pop() ?? ''
  const lista = await googleLivros(`intitle:${d.titulo.split(':')[0]}${sobrenome ? ` inauthor:${sobrenome}` : ''}`, 5)
  return (
    lista.find((a) => {
      const ta = chave(a.titulo.split(':')[0])
      return (ta === t || ta.startsWith(t + ' ') || t.startsWith(ta + ' ')) && (!sobrenome || a.autores.some((x) => chave(x).includes(sobrenome)))
    }) ?? null
  )
}

/** Completa o que faltar: autoria, resumo e capa real. Nunca demora mais que ~7 s nem falha. */
export async function completar<
  T extends {
    titulo: string
    autores: string[]
    isbn: string | null
    capa_url: string | null
    sinopse: string | null
    editora?: string | null
    ano?: number | null
    paginas?: number | null
    generos?: string[]
  },
>(d: T): Promise<T> {
  const limite = <R>(p: Promise<R>, padrao: R) => Promise.race([p.catch(() => padrao), new Promise<R>((r) => setTimeout(() => r(padrao), 6500))])
  // gênero só puxa o Google quando o campo existe (livro, rascunho); senão não falta
  const falta = !d.sinopse || !d.autores.length || !d.editora || !d.ano || !d.paginas || ('generos' in d && !d.generos?.length)
  const g = falta ? await limite(noGoogle(d), null) : null
  const base = {
    ...d,
    autores: d.autores.length ? d.autores : (g?.autores ?? []),
    sinopse: d.sinopse ?? g?.sinopse ?? null,
    ...('editora' in d ? { editora: d.editora ?? g?.editora ?? null } : {}),
    ...('ano' in d ? { ano: d.ano ?? g?.ano ?? null } : {}),
    ...('paginas' in d ? { paginas: d.paginas ?? g?.paginas ?? null } : {}),
    ...('generos' in d ? { generos: d.generos?.length ? d.generos : (g?.generos ?? []) } : {}),
  }
  const [sinopse, capa] = await Promise.all([base.sinopse ? base.sinopse : limite(resumoWikipedia(base.titulo, base.autores[0]), null), limite(capaReal(base.isbn, base.capa_url), base.capa_url)])
  return { ...base, sinopse: sinopse ?? base.sinopse, capa_url: capa ?? base.capa_url }
}

// ---- Código de barras ----

type Detector = {
  detect(fonte: ImageBitmapSource): Promise<{ rawValue: string; format: string }[]>
}
let detector: Promise<Detector> | null = null

/** Detector de EAN-13: o nativo (Android/Chrome) ou o WebAssembly embutido (iPhone). */
export function detectorDeCodigo(): Promise<Detector> {
  detector ??= (async () => {
    const nativo = (
      globalThis as {
        BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> }
      }
    ).BarcodeDetector
    if (nativo && (await nativo.getSupportedFormats()).includes('ean_13')) return new nativo({ formats: ['ean_13'] })
    const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([import('barcode-detector/ponyfill'), import('zxing-wasm/reader/zxing_reader.wasm?url')])
    prepareZXingModule({
      overrides: {
        locateFile: (p: string, prefixo: string) => (p.endsWith('.wasm') ? wasm : prefixo + p),
      },
    })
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
  traducao: string[]
  generos: string[]
  editora: string | null
  colecao: string | null
  volume: number | null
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
    const { data, error } = await supabase.functions.invoke('ler-capa', {
      body: { imagem: await base64(foto), tipo: foto.type || 'image/jpeg' },
    })
    if (error || !data) return null
    if (!data.achou) return 'nao-e-livro'
    return {
      // título pode vir vazio quando a foto é só da contracapa
      titulo: data.titulo,
      subtitulo: data.subtitulo,
      autores: data.autores ?? [],
      traducao: data.traducao ?? [],
      generos: soDaLista(data.generos),
      editora: data.editora,
      colecao: data.colecao || null,
      volume: data.volume ?? null,
      isbn: isbn13(data.isbn ?? ''),
      caixa: data.caixa ?? null,
      sinopse: resumir(data.texto_apresentacao),
    }
  } catch {
    return null
  }
}

export interface Lombada {
  titulo: string
  autores: string[]
  editora: string | null
  generos: string[]
}

/** Foto de uma prateleira: a IA lê as lombadas. null = não deu (sem internet, limite do dia); [] = não achou livros. */
export async function lerLombadas(foto: Blob): Promise<Lombada[] | null> {
  if (!navigator.onLine) return null
  try {
    const { data, error } = await supabase.functions.invoke('ler-capa', {
      body: { imagem: await base64(foto), tipo: foto.type || 'image/jpeg', modo: 'lombadas' },
    })
    if (error || !data) return null
    return Array.isArray(data.livros) ? data.livros.map((l: Lombada) => ({ ...l, generos: soDaLista(l.generos) })) : []
  } catch {
    return null
  }
}

/** Entre os resultados da busca, o que é mesmo este livro (título igual e, se houver, mesmo autor). */
export function oMesmoLivro(lido: Pick<LidoPelaIA, 'titulo' | 'autores'>, lista: Achado[]): Achado | null {
  const t = chave(lido.titulo)
  const sobrenome =
    chave(lido.autores[0] ?? '')
      .split(' ')
      .pop() ?? ''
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
      .map((l) => ({
        ...l,
        text: l.text
          .replace(/[^\p{L}\p{N}' :,.-]/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      }))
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
