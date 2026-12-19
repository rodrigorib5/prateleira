import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { criarLugar } from '../lib/acoes'
import type { Lugar, TipoLugar } from '../lib/tipos'
import { Folha } from './Folha'

interface Props {
  aberta: boolean
  lugares: Lugar[]
  atual: string | null
  onEscolher: (id: string | null) => void
  onFechar: () => void
}

const porOrdem = (a: Lugar, b: Lugar) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR')

/** Escolher (ou criar na hora) cômodo › estante › prateleira. */
export function EscolherLugar({ aberta, lugares, atual, onEscolher, onFechar }: Props) {
  const [novo, setNovo] = useState<{ tipo: TipoLugar; pai: string | null } | null>(null)
  const [nome, setNome] = useState('')
  const filhos = (pai: string | null, tipo: TipoLugar) => lugares.filter((l) => l.pai_id === pai && l.tipo === tipo).sort(porOrdem)

  async function criar() {
    if (!novo) return
    const l = await criarLugar(novo.tipo, novo.pai, nome)
    setNovo(null)
    setNome('')
    // estante nova já ganha a 1ª prateleira, para o livro ter onde ficar
    if (l.tipo === 'estante') {
      const p = await criarLugar('prateleira', l.id)
      onEscolher(p.id)
    } else onEscolher(l.id)
  }

  const opcao = (l: Lugar, nivel: number) => (
    <button
      type="button"
      onClick={() => onEscolher(l.id)}
      aria-pressed={atual === l.id}
      className={`flex min-h-12 w-full items-center justify-between gap-2 text-left ${nivel === 0 ? 'text-[19px] font-semibold' : nivel === 1 ? 'pl-5 text-[17px]' : 'pl-10 text-[16px]'} ${
        atual === l.id ? 'bg-tinta px-2 text-papel' : 'px-2'
      }`}
    >
      <span className="truncate lowercase">{l.nome}</span>
      {atual === l.id && <Check size={20} aria-hidden="true" />}
    </button>
  )

  const botaoNovo = (tipo: TipoLugar, pai: string | null, nivel: number, rotulo: string) =>
    novo?.tipo === tipo && novo.pai === pai ? (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void criar()
        }}
        className={`flex gap-2 py-1 ${nivel === 1 ? 'pl-5' : nivel === 2 ? 'pl-10' : ''}`}
      >
        <input
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder={tipo === 'comodo' ? 'sala, escritório…' : tipo === 'estante' ? 'estante grande…' : 'deixe vazio para numerar'}
          aria-label={rotulo}
          className="h-11 min-w-0 flex-1 bg-folha px-3 ring-1 ring-tinta/30 outline-none focus:ring-2 focus:ring-v1"
        />
        <button type="submit" disabled={tipo !== 'prateleira' && !nome.trim()} className="h-11 bg-tinta px-3 text-[15px] font-medium text-papel disabled:opacity-40">
          criar
        </button>
      </form>
    ) : (
      <button
        type="button"
        onClick={() => {
          setNovo({ tipo, pai })
          setNome('')
        }}
        className={`flex h-11 items-center gap-1.5 text-[15px] text-tinta-2 ${nivel === 1 ? 'pl-5' : nivel === 2 ? 'pl-10' : ''}`}
      >
        <Plus size={17} aria-hidden="true" /> {rotulo}
      </button>
    )

  return (
    <Folha aberta={aberta} titulo="onde vai ficar" onFechar={onFechar}>
      <button
        type="button"
        onClick={() => onEscolher(null)}
        aria-pressed={atual === null}
        className={`mb-3 flex min-h-12 w-full items-center justify-between px-2 text-left text-[16px] text-tinta-2 ring-1 ring-tinta/15 ring-inset ${atual === null ? 'bg-tinta text-papel' : ''}`}
      >
        sem lugar por enquanto {atual === null && <Check size={20} aria-hidden="true" />}
      </button>
      {filhos(null, 'comodo').map((c) => (
        <div key={c.id} className="border-t-2 border-tinta py-1">
          {opcao(c, 0)}
          {filhos(c.id, 'estante').map((e) => (
            <div key={e.id} className="border-t border-filete">
              {opcao(e, 1)}
              {filhos(e.id, 'prateleira').map((p) => (
                <div key={p.id}>{opcao(p, 2)}</div>
              ))}
              {botaoNovo('prateleira', e.id, 2, 'nova prateleira')}
            </div>
          ))}
          {botaoNovo('estante', c.id, 1, 'nova estante')}
        </div>
      ))}
      <div className="border-t-2 border-tinta pt-1">{botaoNovo('comodo', null, 0, 'novo cômodo')}</div>
    </Folha>
  )
}
