import Dexie, { type Table } from 'dexie'
import type { Emprestimo, Foto, Lar, Leitura, Livro, Lugar, Membro, Tabela } from './tipos'

export interface Saida {
  seq?: number
  tabela: Tabela
  id: string
  linha: Record<string, unknown>
}

export interface Meta {
  chave: string
  valor: unknown
}

class Banco extends Dexie {
  lugares!: Table<Lugar, string>
  livros!: Table<Livro, string>
  emprestimos!: Table<Emprestimo, string>
  leituras!: Table<Leitura, string>
  fotos!: Table<Foto, string>
  members!: Table<Membro, string>
  lar!: Table<Lar, string>
  saida!: Table<Saida, number>
  meta!: Table<Meta, string>

  constructor() {
    super('prateleira')
    this.version(1).stores({
      lugares: 'id, pai_id, updated_at',
      livros: 'id, isbn, lugar_id, updated_at',
      emprestimos: 'id, livro_id, updated_at',
      leituras: 'id, livro_id, updated_at',
      fotos: 'livro_id, pendente',
      members: 'user_id, slot',
      lar: 'id',
      saida: '++seq, id',
      meta: 'chave',
    })
  }
}

export const banco = new Banco()

export async function lerMeta<T>(chave: string): Promise<T | undefined> {
  return (await banco.meta.get(chave))?.valor as T | undefined
}

export function gravarMeta(chave: string, valor: unknown) {
  return banco.meta.put({ chave, valor })
}

/** Apaga todos os dados locais (ao sair). */
export async function limparTudo() {
  await Promise.all(banco.tables.map((t) => t.clear()))
}
