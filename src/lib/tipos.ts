/** A vaga de cada pessoa na casa (1 a 8): define a cor e a linha de leitura dela. */
export type Slot = number

interface Carimbo {
  household_id?: string
  created_by?: string | null
  updated_by?: string | null
  created_at?: string
  updated_at?: string
  deleted: boolean
  /** 1 enquanto só existe neste aparelho */
  _pendente?: 0 | 1
}

export type TipoLugar = 'comodo' | 'estante' | 'prateleira'

export interface Lugar extends Carimbo {
  id: string
  tipo: TipoLugar
  pai_id: string | null
  nome: string
  ordem: number
}

export interface Livro extends Carimbo {
  id: string
  isbn: string | null
  titulo: string
  subtitulo: string | null
  autores: string[]
  /** quem traduziu (fica fora da autoria) */
  traducao?: string[]
  /** até 3 gêneros da lista fixa (lib/generos.ts) */
  generos?: string[]
  editora: string | null
  /** coleção ou série a que o livro pertence (ex.: "Harry Potter") */
  colecao?: string | null
  /** número do volume na coleção */
  volume?: number | null
  ano: number | null
  paginas: number | null
  altura_cm: number | null
  capa_url: string | null
  capa_foto: boolean
  /** true = ainda não temos: está na lista de desejos */
  desejo?: boolean
  sinopse: string | null
  lugar_id: string | null
  notas: string | null
}

export interface Emprestimo extends Carimbo {
  id: string
  livro_id: string
  pessoa: string
  telefone: string | null
  emprestado_em: string // AAAA-MM-DD
  devolvido_em: string | null
}

export type StatusLeitura = 'quero' | 'lendo' | 'lido'

export interface Leitura extends Carimbo {
  id: string // <livro>:<slot>
  livro_id: string
  slot: Slot
  status: StatusLeitura | null
  estrelas: number | null
  nota: string | null
  /** dia em que marcou como lido (AAAA-MM-DD) */
  lido_em?: string | null
}

export interface Membro {
  user_id: string
  household_id: string
  slot: Slot
  display_name: string
}

export interface Lar {
  id: string
  invite_code: string
}

export interface Foto {
  livro_id: string
  blob: Blob
  /** 1 = ainda não subiu para o servidor */
  pendente: 0 | 1
}

export type Tabela = 'lugares' | 'livros' | 'emprestimos' | 'leituras'
export type Linha = Lugar | Livro | Emprestimo | Leitura
