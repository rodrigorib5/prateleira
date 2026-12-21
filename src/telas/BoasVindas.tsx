import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Marca } from '../componentes/Marca'
import { puxar } from '../lib/sincronia'
import { supabase } from '../lib/supabase'

const campo =
  'h-14 w-full border-0 bg-bloco-2 px-4 text-[17px] text-bloco-tinta placeholder:text-bloco-tinta/80 focus:outline-2 focus:outline-bloco-tinta'
const botao = 'h-14 w-full bg-bloco-tinta text-[17px] font-semibold text-bloco transition-opacity disabled:opacity-50'
const secundario = 'h-14 w-full border-2 border-bloco-tinta/40 text-[17px] font-semibold text-bloco-tinta'

const ERROS: Record<string, string> = {
  invalid_code: 'Esse código não existe. Confira com quem mandou o convite (o código pode ter sido trocado).',
  household_full: 'Esse acervo já está cheio (8 pessoas).',
  already_member: 'Você já faz parte de um acervo.',
}

export function BoasVindas({ onPronto }: { onPronto: () => void }) {
  const [nome, setNome] = useState('')
  const [modo, setModo] = useState<'escolha' | 'codigo'>('escolha')
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  async function criar() {
    setOcupado(true)
    setErro('')
    const { error } = await supabase.rpc('create_household', { p_name: nome.trim() })
    if (error) {
      setOcupado(false)
      setErro(ERROS[error.message] ?? 'Não deu para criar agora. Verifique a internet.')
      return
    }
    await puxar()
    onPronto()
  }

  async function entrar() {
    setOcupado(true)
    setErro('')
    const { error } = await supabase.rpc('join_household', { p_code: codigo, p_name: nome.trim() })
    if (error) {
      setOcupado(false)
      setErro(ERROS[error.message] ?? 'Não deu para entrar agora. Verifique a internet.')
      return
    }
    await puxar()
    onPronto()
  }

  const temNome = nome.trim().length > 0

  return (
    <div className="pt-seguro pb-seguro flex min-h-dvh flex-col bg-bloco px-6 text-bloco-tinta">
      <div className="flex flex-1 flex-col justify-center py-10">
        <Marca tamanho={48} />
        <h1 className="mt-6 text-[32px] leading-tight font-semibold">quase lá</h1>
        <p className="mt-2 text-[17px] opacity-85">Como você quer aparecer para os outros da casa?</p>
        <label htmlFor="nome" className="sr-only">
          Seu nome
        </label>
        <input
          id="nome"
          autoFocus
          value={nome}
          maxLength={40}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Seu nome ou apelido"
          autoComplete="given-name"
          className={`${campo} mt-5`}
        />
      </div>

      <div className="flex flex-col gap-3 pb-8">
        {erro && (
          <p role="alert" className="text-[15px] font-semibold text-fora">
            {erro}
          </p>
        )}
        {modo === 'escolha' ? (
          <>
            <button type="button" disabled={!temNome || ocupado} onClick={() => void criar()} className={botao}>
              {ocupado ? 'Criando…' : 'Começar nosso acervo'}
            </button>
            <button type="button" disabled={!temNome || ocupado} onClick={() => setModo('codigo')} className={`${secundario} disabled:opacity-50`}>
              Tenho um código de convite
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void entrar()
            }}
            className="flex flex-col gap-3"
          >
            <button type="button" onClick={() => setModo('escolha')} className="-ml-2 flex h-11 items-center gap-1 self-start px-2 text-[15px] font-semibold opacity-85">
              <ArrowLeft size={18} aria-hidden="true" /> Voltar
            </button>
            <label htmlFor="convite" className="text-[15px] font-semibold">
              Código de convite
            </label>
            <input
              id="convite"
              autoFocus
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="ABC234"
              className={`${campo} text-center text-[30px] font-bold tracking-[0.3em]`}
            />
            <button type="submit" disabled={codigo.length < 6 || ocupado} className={botao}>
              {ocupado ? 'Entrando…' : 'Entrar no acervo'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
