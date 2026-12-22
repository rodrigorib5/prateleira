import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { SinalSincronia } from '../componentes/SinalSincronia'
import { criarLugar, excluirLugar, renomearLugar } from '../lib/acoes'
import type { Acervo, Ficha } from '../lib/ganchos'
import { plural } from '../lib/texto'
import type { Lugar } from '../lib/tipos'

interface Props {
  acervo: Acervo
  onAbrir: (id: string, fila?: string[]) => void
}

const porOrdem = (a: Lugar, b: Lugar) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR')

function semente(id: string) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return Math.abs(h)
}

const cortar = (t: string, n: number) => (t.length > n ? t.slice(0, Math.max(1, n - 1)).trimEnd() + '…' : t)

/** Uma lombada: altura do livro de verdade (quando a editora informa) e espessura pelas páginas. */
function Lombada({ ficha, onAbrir }: { ficha: Ficha; onAbrir: (id: string) => void }) {
  const { livro, emprestimo } = ficha
  const altura = Math.round(Math.min(32, Math.max(14, livro.altura_cm ?? 21)) * 4.4)
  const largura = Math.round(Math.min(44, Math.max(16, (livro.paginas ?? 260) / 11)))
  const escuro = semente(livro.id) % 3 === 0
  if (emprestimo)
    return (
      <button
        type="button"
        onClick={() => onAbrir(livro.id)}
        style={{ height: altura, width: largura }}
        aria-label={`${livro.titulo}, emprestado para ${emprestimo.pessoa}`}
        className="relative shrink-0 border-2 border-dashed border-fora"
      >
        <span className="absolute inset-0 flex items-center justify-center [writing-mode:vertical-rl] rotate-180 overflow-hidden text-[11px] font-semibold whitespace-nowrap text-fora-tinta">
          com {emprestimo.pessoa.split(' ')[0].toLowerCase()}
        </span>
      </button>
    )
  return (
    <button
      type="button"
      onClick={() => onAbrir(livro.id)}
      style={{ height: altura, width: largura }}
      aria-label={livro.titulo}
      className={`relative shrink-0 transition-transform active:-translate-y-1 ${escuro ? 'bg-tinta text-papel' : 'bg-folha text-tinta ring-1 ring-tinta/25 ring-inset'}`}
    >
      <span className="absolute inset-x-0 top-1.5 bottom-1.5 flex items-center justify-start overflow-hidden [writing-mode:vertical-rl] rotate-180 pt-1 text-[12px] leading-none font-medium whitespace-nowrap lowercase">
        {cortar(livro.titulo, Math.floor((altura - 16) / 6.4))}
      </span>
    </button>
  )
}

/** Uma prateleira. Aberto um livro dela, os vizinhos de prateleira ficam ao lado. */
function Fileira({ fichas, onAbrir, vazio }: { fichas: Ficha[]; onAbrir: (id: string, fila?: string[]) => void; vazio: string }) {
  const abrir = (id: string) => onAbrir(id, fichas.map((f) => f.livro.id))
  return (
    <div className="sem-barra flex min-h-[72px] items-end gap-[3px] overflow-x-auto border-b-[3px] border-tinta pt-2">
      {fichas.length ? fichas.map((f) => <Lombada key={f.livro.id} ficha={f} onAbrir={abrir} />) : <p className="pb-2 text-[14px] text-tinta-2">{vazio}</p>}
    </div>
  )
}

function Nome({ lugar, editando, className }: { lugar: Lugar; editando: boolean; className: string }) {
  const [v, setV] = useState(lugar.nome)
  const [aberto, setAberto] = useState(false)
  if (!editando) return <span className={`lowercase ${className}`}>{lugar.nome}</span>
  if (!aberto)
    return (
      <span className="flex items-center gap-1">
        <span className={`lowercase ${className}`}>{lugar.nome}</span>
        <button type="button" onClick={() => setAberto(true)} aria-label={`Renomear ${lugar.nome}`} className="grid h-10 w-10 place-items-center text-tinta-2">
          <Pencil size={16} />
        </button>
        <button
          type="button"
          aria-label={`Apagar ${lugar.nome}`}
          onClick={() => {
            if (confirm(`Apagar “${lugar.nome}”? Os livros de lá ficam “sem lugar”.`)) void excluirLugar(lugar)
          }}
          className="grid h-10 w-10 place-items-center text-tinta-2"
        >
          <Trash2 size={16} />
        </button>
      </span>
    )
  return (
    <form
      className="flex flex-1 gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        if (v.trim()) void renomearLugar(lugar, v)
        setAberto(false)
      }}
    >
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} aria-label="Novo nome" className="h-10 min-w-0 flex-1 bg-folha px-2 text-[16px] ring-1 ring-tinta/30 outline-none focus:ring-2 focus:ring-v1" />
      <button type="submit" aria-label="Salvar nome" className="grid h-10 w-10 place-items-center bg-tinta text-papel">
        <Check size={18} />
      </button>
    </form>
  )
}

export function Casa({ acervo, onAbrir }: Props) {
  const [editando, setEditando] = useState(false)
  const [novoComodo, setNovoComodo] = useState('')
  const filhos = (pai: string | null, tipo: Lugar['tipo']) => acervo.lugares.filter((l) => l.pai_id === pai && l.tipo === tipo).sort(porOrdem)
  const noLugar = (id: string) => acervo.fichas.filter((f) => f.livro.lugar_id === id).sort((a, b) => a.livro.titulo.localeCompare(b.livro.titulo, 'pt-BR'))
  const contar = (ids: Set<string>) => acervo.fichas.filter((f) => f.livro.lugar_id && ids.has(f.livro.lugar_id)).length
  const descendentes = (l: Lugar) => {
    const s = new Set([l.id])
    for (const e of acervo.lugares) if (e.pai_id === l.id) s.add(e.id)
    for (const p of acervo.lugares) if (p.pai_id && s.has(p.pai_id)) s.add(p.id)
    return s
  }
  const semLugar = acervo.fichas.filter((f) => !f.livro.lugar_id || !acervo.lugarPorId.has(f.livro.lugar_id))
  const comodos = filhos(null, 'comodo')

  return (
    <>
      <header className="pt-seguro bg-bloco px-4 pb-5 text-bloco-tinta">
        <div className="flex h-12 items-center justify-between">
          <h1 className="text-[26px] leading-none font-semibold tracking-[-0.02em]">casa</h1>
          <SinalSincronia />
        </div>
        <p className="mt-1 text-[15px] text-bloco-tinta/80">
          {plural(comodos.length, 'cômodo', 'cômodos')} · {plural(acervo.lugares.filter((l) => l.tipo === 'estante').length, 'estante', 'estantes')}
        </p>
        <button
          type="button"
          onClick={() => setEditando(!editando)}
          aria-pressed={editando}
          className={`mt-4 flex h-11 items-center gap-2 px-3 text-[15px] font-medium ${editando ? 'bg-bloco-tinta text-bloco' : 'ring-1 ring-bloco-tinta/40 ring-inset'}`}
        >
          {editando ? <Check size={18} aria-hidden="true" /> : <Pencil size={18} aria-hidden="true" />}
          {editando ? 'pronto' : 'organizar cômodos e estantes'}
        </button>
      </header>

      <main className="px-4 pt-2 pb-10">
        {comodos.length === 0 && !editando && (
          <section className="pt-6">
            <p className="text-[34px] leading-[0.95] font-semibold tracking-[-0.03em]">
              onde ficam
              <br />
              <span className="font-light">os livros?</span>
            </p>
            <p className="mt-3 max-w-[34ch] text-[16px] text-tinta-2">Crie os cômodos e as estantes uma vez. Depois, cada livro cadastrado já vai para o lugar certo.</p>
            <button type="button" onClick={() => setEditando(true)} className="mt-5 flex h-14 items-center gap-2 bg-tinta px-4 text-[17px] font-medium text-papel">
              <Plus size={20} aria-hidden="true" /> criar o primeiro cômodo
            </button>
          </section>
        )}

        {comodos.map((c) => (
          <section key={c.id} aria-label={c.nome} className="mt-6">
            <div className="flex items-baseline justify-between gap-2 border-t-2 border-tinta pt-2">
              <h2 className="min-w-0">
                <Nome lugar={c} editando={editando} className="text-[28px] leading-none font-semibold tracking-[-0.02em]" />
              </h2>
              <span className="shrink-0 text-[14px] text-tinta-2">{plural(contar(descendentes(c)), 'livro', 'livros')}</span>
            </div>
            {filhos(c.id, 'estante').map((e) => (
              <div key={e.id} className="mt-5">
                <h3 className="flex items-center justify-between gap-2">
                  <Nome lugar={e} editando={editando} className="text-[19px] font-medium" />
                  <span className="text-[13px] text-tinta-2">{plural(contar(descendentes(e)), 'livro', 'livros')}</span>
                </h3>
                <div className="mt-1 bg-folha px-2 ring-1 ring-tinta/15">
                  {filhos(e.id, 'prateleira').map((p) => (
                    <div key={p.id} className="pt-2">
                      <p className="flex items-center text-[13px] text-tinta-2">
                        <Nome lugar={p} editando={editando} className="text-[13px] text-tinta-2" />
                      </p>
                      <Fileira fichas={noLugar(p.id)} onAbrir={onAbrir} vazio="prateleira vazia" />
                    </div>
                  ))}
                  {noLugar(e.id).length > 0 && (
                    <div className="pt-2">
                      <p className="text-[13px] text-tinta-2">na estante, sem prateleira</p>
                      <Fileira fichas={noLugar(e.id)} onAbrir={onAbrir} vazio="" />
                    </div>
                  )}
                  {editando && (
                    <button type="button" onClick={() => void criarLugar('prateleira', e.id)} className="flex h-11 items-center gap-1.5 text-[14px] font-medium">
                      <Plus size={16} aria-hidden="true" /> prateleira
                    </button>
                  )}
                  <div className="h-2" />
                </div>
              </div>
            ))}
            {noLugar(c.id).length > 0 && (
              <div className="mt-4">
                <p className="text-[13px] text-tinta-2">no cômodo, fora das estantes</p>
                <Fileira fichas={noLugar(c.id)} onAbrir={onAbrir} vazio="" />
              </div>
            )}
            {editando && (
              <button
                type="button"
                onClick={async () => {
                  const e = await criarLugar('estante', c.id)
                  await criarLugar('prateleira', e.id)
                }}
                className="mt-3 flex h-11 items-center gap-1.5 px-3 text-[15px] font-medium ring-1 ring-tinta ring-inset"
              >
                <Plus size={17} aria-hidden="true" /> nova estante em {c.nome.toLowerCase()}
              </button>
            )}
          </section>
        ))}

        {editando && (
          <form
            className="mt-8 flex gap-2 border-t-2 border-tinta pt-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (novoComodo.trim()) void criarLugar('comodo', null, novoComodo).then(() => setNovoComodo(''))
            }}
          >
            <label htmlFor="novo-comodo" className="sr-only">
              Nome do novo cômodo
            </label>
            <input
              id="novo-comodo"
              value={novoComodo}
              onChange={(e) => setNovoComodo(e.target.value)}
              placeholder="novo cômodo: sala, escritório…"
              className="h-12 min-w-0 flex-1 bg-folha px-3 text-[17px] ring-1 ring-tinta/25 outline-none placeholder:text-tinta-2 focus:ring-2 focus:ring-v1"
            />
            <button type="submit" disabled={!novoComodo.trim()} className="h-12 bg-tinta px-4 text-[16px] font-medium text-papel disabled:opacity-40">
              criar
            </button>
          </form>
        )}

        {semLugar.length > 0 && (
          <section aria-label="Sem lugar" className="mt-8">
            <div className="flex items-baseline justify-between border-t-2 border-tinta pt-2">
              <h2 className="text-[20px] font-semibold">sem lugar</h2>
              <span className="text-[14px] text-tinta-2">{plural(semLugar.length, 'livro', 'livros')}</span>
            </div>
            <Fileira fichas={semLugar} onAbrir={onAbrir} vazio="" />
          </section>
        )}
      </main>
    </>
  )
}
