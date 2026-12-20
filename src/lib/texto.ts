/** Minúsculas e sem acento, para buscar "sao paulo" e achar "São Paulo". */
export const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Só dígitos (e X final do ISBN-10). */
export const limparIsbn = (s: string) => s.toUpperCase().replace(/[^0-9X]/g, '')

function isbn13Valido(d: string) {
  if (!/^97[89]\d{10}$/.test(d)) return false
  const soma = [...d.slice(0, 12)].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0)
  return (10 - (soma % 10)) % 10 === Number(d[12])
}

function isbn10Valido(d: string) {
  if (!/^\d{9}[\dX]$/.test(d)) return false
  const soma = [...d].reduce((a, c, i) => a + (c === 'X' ? 10 : Number(c)) * (10 - i), 0)
  return soma % 11 === 0
}

/** Devolve o ISBN-13 válido, ou null. Aceita ISBN-10 e converte. */
export function isbn13(entrada: string): string | null {
  const d = limparIsbn(entrada)
  if (d.length === 13) return isbn13Valido(d) ? d : null
  if (d.length === 10 && isbn10Valido(d)) {
    const base = '978' + d.slice(0, 9)
    const soma = [...base].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0)
    return base + ((10 - (soma % 10)) % 10)
  }
  return null
}

/** "1ª", "2ª"... para nomear prateleiras. */
export const ordinal = (n: number) => `${n}ª`

export const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`

const FMT_DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const FMT_DIA_ANO = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function hojeISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Dia local (AAAA-MM-DD) de um instante ISO, como "2026-12-19T23:10:00Z". */
export function diaLocal(instante: string) {
  const d = new Date(instante)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "3 de dez." (ou com ano, se não for deste ano). */
export function dataCurta(iso: string) {
  const d = new Date(iso + 'T00:00:00Z')
  const desteAno = d.getUTCFullYear() === new Date().getFullYear()
  return (desteAno ? FMT_DIA : FMT_DIA_ANO).format(d).replace('.', '')
}

export function diasDesde(iso: string) {
  return Math.max(0, Math.round((Date.parse(hojeISO()) - Date.parse(iso)) / 86_400_000))
}

export function haQuanto(iso: string) {
  const d = diasDesde(iso)
  if (d === 0) return 'hoje'
  if (d === 1) return 'ontem'
  if (d < 30) return `há ${d} dias`
  const m = Math.round(d / 30)
  return m === 1 ? 'há 1 mês' : m < 12 ? `há ${m} meses` : `há ${Math.round(d / 365) === 1 ? '1 ano' : Math.round(d / 365) + ' anos'}`
}

/** Link do WhatsApp com mensagem pronta para lembrar alguém do livro. */
export function linkCobranca(telefone: string, pessoa: string, titulo: string, desde: string) {
  let n = telefone.replace(/\D/g, '')
  if (n.length <= 11) n = '55' + n // número brasileiro sem DDI
  const primeiro = pessoa.trim().split(/\s+/)[0]
  const msg = `Oi, ${primeiro}! Tudo bem? Passando para lembrar do livro "${titulo}" que te emprestei em ${dataCurta(desde)}. Quando terminar, me devolve? 📚`
  return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`
}
