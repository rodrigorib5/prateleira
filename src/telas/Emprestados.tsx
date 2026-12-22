import { MessageCircle } from 'lucide-react'
import { Capa } from '../componentes/Capa'
import { SinalSincronia } from '../componentes/SinalSincronia'
import { devolver } from '../lib/acoes'
import type { Acervo, Ficha } from '../lib/ganchos'
import { dataCurta, diasDesde, haQuanto, linkCobranca, plural } from '../lib/texto'

interface Props {
  acervo: Acervo
  onAbrir: (id: string, fila?: string[]) => void
}

export function Emprestados({ acervo, onAbrir }: Props) {
  const fora = acervo.fichas.filter((f): f is Ficha & { emprestimo: NonNullable<Ficha['emprestimo']> } => !!f.emprestimo)
  const grupos = new Map<string, typeof fora>()
  for (const f of fora.sort((a, b) => a.emprestimo.emprestado_em.localeCompare(b.emprestimo.emprestado_em))) {
    const k = f.emprestimo.pessoa.trim().toLowerCase()
    grupos.set(k, [...(grupos.get(k) ?? []), f])
  }
  // quem está há mais tempo com algum livro aparece primeiro
  const ordem = [...grupos.values()].sort((a, b) => a[0].emprestimo.emprestado_em.localeCompare(b[0].emprestimo.emprestado_em))
  const filaFora = ordem.flat().map((f) => f.livro.id)
  const devolvidos = acervo.emprestimos
    .filter((e) => e.devolvido_em)
    .sort((a, b) => b.devolvido_em!.localeCompare(a.devolvido_em!))
    .slice(0, 15)
  const filaDevolvidos = devolvidos.map((e) => e.livro_id)

  return (
    <>
      <header className="pt-seguro bg-bloco px-4 pb-5 text-bloco-tinta">
        <div className="flex h-12 items-center justify-between">
          <h1 className="text-[26px] leading-none font-semibold tracking-[-0.02em]">emprestados</h1>
          <SinalSincronia />
        </div>
        <p className="mt-1 text-[15px] text-bloco-tinta/80">
          {fora.length ? `${plural(fora.length, 'livro', 'livros')} fora de casa, com ${plural(grupos.size, 'pessoa', 'pessoas')}` : 'todos os livros estão em casa'}
        </p>
      </header>

      <main className="px-4 pt-2 pb-10">
        {fora.length === 0 && (
          <section className="pt-6">
            <p className="text-[34px] leading-[0.95] font-semibold tracking-[-0.03em]">
              tudo
              <br />
              <span className="font-light">em casa.</span>
            </p>
            <p className="mt-3 max-w-[34ch] text-[16px] text-tinta-2">Para emprestar, abra o livro no acervo e toque em “emprestar”. Ele aparece aqui até voltar.</p>
          </section>
        )}

        {ordem.map((lista) => {
          const pessoa = lista[0].emprestimo.pessoa
          const tel = lista.find((f) => f.emprestimo.telefone)?.emprestimo.telefone
          return (
            <section key={pessoa} aria-label={`Com ${pessoa}`} className="mt-6">
              <div className="flex items-end justify-between gap-2 border-t-2 border-fora pt-2">
                <h2 className="min-w-0 truncate text-[26px] leading-none font-semibold">{pessoa.toLowerCase()}</h2>
                {tel && (
                  <a
                    href={linkCobranca(tel, pessoa, lista.map((f) => f.livro.titulo).join('", "'), lista[0].emprestimo.emprestado_em)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-10 shrink-0 items-center gap-1.5 px-3 text-[14px] font-semibold ring-1 ring-tinta ring-inset"
                  >
                    <MessageCircle size={16} aria-hidden="true" /> cobrar
                  </a>
                )}
              </div>
              <ul className="mt-2 divide-y divide-filete">
                {lista.map((f) => {
                  const dias = diasDesde(f.emprestimo.emprestado_em)
                  return (
                    <li key={f.livro.id} className="flex items-center gap-3 py-3">
                      <button type="button" onClick={() => onAbrir(f.livro.id, filaFora)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <Capa livro={f.livro} className="w-12 shrink-0" />
                        <span className="min-w-0">
                          <span className="block truncate text-[16px] font-medium">{f.livro.titulo}</span>
                          <span className={`block text-[14px] ${dias > 60 ? 'font-semibold text-fora-tinta' : 'text-tinta-2'}`}>
                            desde {dataCurta(f.emprestimo.emprestado_em)} · {haQuanto(f.emprestimo.emprestado_em)}
                          </span>
                        </span>
                      </button>
                      <button type="button" onClick={() => void devolver(f.emprestimo)} className="h-11 shrink-0 px-3 text-[14px] font-medium ring-1 ring-tinta ring-inset">
                        voltou
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}

        {devolvidos.length > 0 && (
          <section aria-labelledby="t-dev" className="mt-10">
            <h2 id="t-dev" className="border-t-2 border-tinta pt-2 text-[13px] font-semibold text-tinta-2">
              voltaram para casa
            </h2>
            <ul className="mt-1 divide-y divide-filete">
              {devolvidos.map((e) => {
                const f = acervo.porId.get(e.livro_id)
                return (
                  <li key={e.id}>
                    <button type="button" disabled={!f} onClick={() => f && onAbrir(f.livro.id, filaDevolvidos)} className="w-full py-2.5 text-left">
                      <span className="block truncate text-[15px] line-through decoration-1">{f?.livro.titulo ?? 'livro removido'}</span>
                      <span className="block text-[13px] text-tinta-2">
                        {e.pessoa} · {dataCurta(e.emprestado_em)} – {dataCurta(e.devolvido_em!)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </main>
    </>
  )
}
