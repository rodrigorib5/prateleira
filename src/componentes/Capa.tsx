import { useState } from 'react'
import { useFoto } from '../lib/ganchos'
import type { Livro } from '../lib/tipos'
import { CapaConcreta } from './CapaConcreta'

/**
 * Capa do exemplar: a foto de vocês, a capa da editora, ou a capa concreta.
 * A concreta fica sempre por baixo: nada de retângulo vazio enquanto a imagem carrega ou se ela não existir.
 */
export function Capa({ livro, className = '' }: { livro: Livro; className?: string }) {
  const foto = useFoto(livro)
  const [estado, setEstado] = useState<{ url: string; ok: boolean } | null>(null)
  const url = foto ?? livro.capa_url
  const pronta = !!url && estado?.url === url && estado.ok
  const falhou = !!url && estado?.url === url && !estado.ok
  return (
    <div className={`relative aspect-[2/3] overflow-hidden bg-folha ring-1 ring-tinta/15 ${className}`}>
      {!pronta && <CapaConcreta id={livro.id} titulo={livro.titulo} autor={livro.autores[0]} className="absolute inset-0 h-full w-full" />}
      {url && !falhou && (
        <img
          src={url}
          alt={`Capa de ${livro.titulo}`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          // Open Library às vezes devolve uma imagem de 1px quando não tem capa
          onLoad={(e) => setEstado({ url, ok: e.currentTarget.naturalWidth >= 10 })}
          onError={() => setEstado({ url, ok: false })}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${pronta ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </div>
  )
}
