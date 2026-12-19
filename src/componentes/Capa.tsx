import { useState } from 'react'
import { useFoto } from '../lib/ganchos'
import type { Livro } from '../lib/tipos'
import { CapaConcreta } from './CapaConcreta'

interface ImagemProps {
  id: string
  titulo: string
  autor?: string
  url?: string | null
  className?: string
}

/**
 * Capa com garantia: a concreta fica sempre por baixo, e a imagem só aparece depois de carregar de verdade.
 * Nada de retângulo vazio nem ícone de imagem quebrada.
 */
export function CapaImagem({ id, titulo, autor, url, className = '' }: ImagemProps) {
  const [estado, setEstado] = useState<{ url: string; ok: boolean; deitada?: boolean } | null>(null)
  const pronta = !!url && estado?.url === url && estado.ok
  const falhou = !!url && estado?.url === url && !estado.ok
  return (
    <div className={`relative aspect-[2/3] overflow-hidden bg-folha ring-1 ring-tinta/15 ${className}`}>
      {!pronta && <CapaConcreta id={id} titulo={titulo || 'sem título'} autor={autor} className="absolute inset-0 h-full w-full" />}
      {url && !falhou && (
        <img
          src={url}
          alt={`Capa de ${titulo}`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          // Open Library às vezes devolve uma imagem de 1px quando não tem capa
          onLoad={(e) => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget
            // livros deitados (álbuns, infantis grandes): mostra a capa inteira, sem cortar as laterais
            setEstado({ url, ok: w >= 10, deitada: w > h * 0.95 })
          }}
          onError={() => setEstado({ url, ok: false })}
          className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${estado?.deitada ? 'object-contain' : 'object-cover'} ${pronta ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </div>
  )
}

/** Capa do exemplar: a foto de vocês, a capa da editora, ou a capa concreta. */
export function Capa({ livro, className = '' }: { livro: Livro; className?: string }) {
  const foto = useFoto(livro)
  return <CapaImagem id={livro.id} titulo={livro.titulo} autor={livro.autores[0]} url={foto ?? livro.capa_url} className={className} />
}
