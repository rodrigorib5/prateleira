import type { Lugar } from '../lib/tipos'

/** "Onde está" em escada: cada nível um degrau à direita. */
export function Endereco({ caminho, compacto = false, className = '' }: { caminho: Lugar[]; compacto?: boolean; className?: string }) {
  if (!caminho.length) return <p className={`text-tinta-2 ${className}`}>sem lugar definido</p>
  if (compacto) {
    // escada curta em duas linhas: o caminho até a estante, e o último degrau (a prateleira), que nunca é cortado
    const ultimo = caminho[caminho.length - 1]
    const antes = caminho.slice(0, -1)
    return (
      <div className={`min-w-0 leading-snug ${className}`} title={caminho.map((l) => l.nome).join(' › ')}>
        {antes.length > 0 && (
          // corta o começo do caminho, não o fim
          <p className="truncate [direction:rtl] text-left">
            <bdi>{antes.map((l) => l.nome.toLowerCase()).join(' › ')}</bdi>
          </p>
        )}
        <p className="font-semibold break-words">{ultimo.nome.toLowerCase()}</p>
      </div>
    )
  }
  return (
    <ol className={`leading-snug ${className}`} aria-label={`Onde está: ${caminho.map((l) => l.nome).join(', ')}`}>
      {caminho.map((l, i) => (
        <li key={l.id} style={{ paddingLeft: `${i * 1.1}em` }} className={i === caminho.length - 1 ? 'font-semibold' : ''}>
          {i > 0 && <span aria-hidden="true" className="mr-1.5 inline-block h-[0.6em] w-[0.6em] border-b border-l border-tinta-2 align-[0.12em]" />}
          {l.nome.toLowerCase()}
        </li>
      ))}
    </ol>
  )
}
