import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Download, EllipsisVertical, KeyRound, LogOut, Pencil, Share } from 'lucide-react'
import { useState } from 'react'
import { SinalSincronia } from '../componentes/SinalSincronia'
import { banco, limparTudo } from '../lib/banco'
import { useSincronia, type Acervo, type Pessoas } from '../lib/ganchos'
import { desligarTempoReal, puxarLar } from '../lib/sincronia'
import { supabase } from '../lib/supabase'
import { hojeISO, diaLocal } from '../lib/texto'
import type { Slot } from '../lib/tipos'

interface Props {
  acervo: Acervo
  pessoas: Pessoas
  email: string | undefined
}

const ENDERECO = new URL(import.meta.env.BASE_URL, location.origin).href
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

const titulo = 'border-t-2 border-tinta pt-2 text-[13px] font-semibold text-tinta-2'

export function Nos({ acervo, pessoas, email }: Props) {
  const lar = useLiveQuery(() => banco.lar.toArray(), [])?.[0]
  const sinc = useSincronia()
  const [editando, setEditando] = useState(false)
  const [nome, setNome] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [erro, setErro] = useState('')

  async function salvarNome() {
    const n = nome.trim()
    if (!n || !pessoas.eu) return setEditando(false)
    const { error } = await supabase.from('members').update({ display_name: n }).eq('user_id', pessoas.eu.user_id)
    if (error) setErro('Não deu para salvar o nome sem internet.')
    else await puxarLar()
    setEditando(false)
  }

  async function convidar() {
    if (!lar) return
    const texto = `Vamos catalogar nossos livros na Prateleira? Abra ${ENDERECO}, crie sua conta e entre com o código ${lar.invite_code}`
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Prateleira', text: texto })
      } catch {
        /* cancelado */
      }
    } else {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    }
  }

  function exportar() {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const cab = ['título', 'subtítulo', 'autoria', 'editora', 'ano', 'páginas', 'isbn', 'cômodo', 'estante', 'prateleira', 'com quem está', 'desde', 'cadastrado em', ...[1, 2].map((s) => `leitura ${pessoas.nome(s as Slot)}`)]
    const linhas = acervo.fichas.map((f) => {
      const l = f.livro
      const [c, e, p] = [0, 1, 2].map((i) => f.caminho[i]?.nome ?? '')
      const lei = [1, 2].map((s) => {
        const x = f.leituras.find((y) => y.slot === s)
        return [x?.status, x?.estrelas && `${x.estrelas}/5`].filter(Boolean).join(' ')
      })
      return [l.titulo, l.subtitulo, l.autores.join('; '), l.editora, l.ano, l.paginas, l.isbn, c, e, p, f.emprestimo?.pessoa, f.emprestimo?.emprestado_em, l.created_at && diaLocal(l.created_at), ...lei].map(esc).join(',')
    })
    const blob = new Blob(['\ufeff' + [cab.map(esc).join(','), ...linhas].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `prateleira-${hojeISO()}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  async function sair() {
    if (sinc?.pendentes && !confirm('Há alterações ainda não enviadas. Sair agora apaga essas alterações deste aparelho. Sair mesmo assim?')) return
    await desligarTempoReal()
    await limparTudo()
    await supabase.auth.signOut()
  }

  const pessoa = (slot: Slot, n: string, eu: boolean) => (
    <div className="flex items-center gap-3 py-3">
      <span aria-hidden="true" className={`grid h-11 w-11 shrink-0 place-items-center text-[20px] font-semibold text-papel ${slot === 1 ? 'bg-v1' : 'bg-v2'}`}>
        {n.slice(0, 1).toLowerCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[19px] font-semibold">{n}</p>
        {eu && <p className="truncate text-[13px] text-bloco-tinta/75">você · {email}</p>}
      </div>
      {eu && (
        <button
          type="button"
          onClick={() => {
            setNome(n)
            setEditando(true)
          }}
          className="grid h-11 w-11 place-items-center"
          aria-label="Mudar meu nome"
        >
          <Pencil size={18} />
        </button>
      )}
    </div>
  )

  return (
    <>
      <header className="pt-seguro bg-bloco px-4 pb-4 text-bloco-tinta">
        <div className="flex h-12 items-center justify-between">
          <h1 className="text-[26px] leading-none font-semibold tracking-[-0.02em]">nós</h1>
          <SinalSincronia />
        </div>
        <div className="mt-2 divide-y divide-bloco-tinta/20">
          {pessoas.eu &&
            (editando ? (
              <form
                className="flex gap-2 py-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  void salvarNome()
                }}
              >
                <label htmlFor="meu-nome" className="sr-only">
                  Seu nome
                </label>
                <input id="meu-nome" autoFocus value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} className="h-11 min-w-0 flex-1 bg-papel px-3 text-tinta outline-none focus:ring-2 focus:ring-v1" />
                <button type="submit" className="grid h-11 w-11 place-items-center bg-bloco-tinta text-bloco" aria-label="Salvar nome">
                  <Check size={20} />
                </button>
              </form>
            ) : (
              pessoa(pessoas.eu.slot, pessoas.eu.display_name, true)
            ))}
          {pessoas.outro && pessoa(pessoas.outro.slot, pessoas.outro.display_name, false)}
        </div>
        {!pessoas.outro && (
          <div className="mt-2 border-2 border-dashed border-bloco-tinta/40 p-4">
            <p className="text-[16px] font-semibold">falta a outra pessoa entrar</p>
            <p className="mt-1 text-[14px] text-bloco-tinta/80">No celular dela: abra o app, crie a conta e digite este código.</p>
            <p className="mt-3 text-[40px] leading-none font-semibold tracking-[0.18em]" aria-label={lar ? `Código ${lar.invite_code.split('').join(' ')}` : 'Carregando código'}>
              {lar?.invite_code ?? '······'}
            </p>
            <button type="button" onClick={() => void convidar()} className="mt-4 flex h-12 w-full items-center justify-center gap-2 bg-bloco-tinta text-[16px] font-semibold text-bloco">
              {copiado ? <Check size={18} /> : typeof navigator.share === 'function' ? <Share size={18} /> : <Copy size={18} />}
              {copiado ? 'convite copiado' : 'enviar convite'}
            </button>
          </div>
        )}
        {erro && <p className="mt-2 text-[14px] font-semibold">{erro}</p>}
      </header>

      <main className="flex flex-col gap-8 px-4 pt-6 pb-10">
        <section aria-labelledby="t-senha">
          <h2 id="t-senha" className={titulo}>
            senha
          </h2>
          <Senha />
        </section>

        <section aria-labelledby="t-exp">
          <h2 id="t-exp" className={titulo}>
            cópia do acervo
          </h2>
          <p className="mt-2 text-[15px] text-tinta-2">Uma planilha com todos os livros, onde estão, com quem e a leitura de cada um. Abre no Excel e no Google Planilhas.</p>
          <button type="button" onClick={exportar} disabled={!acervo.fichas.length} className="mt-3 flex h-12 items-center gap-2 px-4 text-[16px] font-medium ring-1 ring-tinta ring-inset disabled:opacity-40">
            <Download size={18} aria-hidden="true" /> baixar planilha (.csv)
          </button>
        </section>

        {!instalado() && (
          <section aria-labelledby="t-inst">
            <h2 id="t-inst" className={titulo}>
              ter na tela de início
            </h2>
            <p className="mt-2 text-[15px]">
              {ehIOS() ? (
                <>
                  No Safari, toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.
                </>
              ) : (
                <>
                  No Chrome, abra o menu <EllipsisVertical size={15} className="inline align-[-2px]" aria-label="menu" /> e toque em <strong>Instalar app</strong>.
                </>
              )}{' '}
              Assim a Prateleira abre como app e funciona sem internet.
            </p>
          </section>
        )}

        <section aria-labelledby="t-sinc">
          <h2 id="t-sinc" className={titulo}>
            sincronização
          </h2>
          <p className="mt-2 text-[15px]">
            {!sinc?.online
              ? 'Sem internet. Tudo fica salvo no aparelho e vai sozinho quando a conexão voltar.'
              : sinc.pendentes
                ? `Enviando ${sinc.pendentes} ${sinc.pendentes === 1 ? 'alteração' : 'alterações'}…`
                : 'Tudo em dia nos dois aparelhos.'}
            {sinc?.ultimoErro && sinc.online && <span className="mt-1 block text-[14px] font-semibold text-erro">{sinc.ultimoErro}</span>}
          </p>
        </section>

        <button type="button" onClick={() => void sair()} className="flex h-12 items-center justify-center gap-2 text-[16px] font-medium text-tinta-2 ring-1 ring-filete ring-inset">
          <LogOut size={18} aria-hidden="true" /> sair deste aparelho
        </button>
      </main>
    </>
  )
}

function Senha() {
  const [senha, setSenha] = useState('')
  const [estado, setEstado] = useState<'parado' | 'salvando' | 'salvo' | 'erro'>('parado')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setEstado('salvando')
        const { error } = await supabase.auth.updateUser({ password: senha })
        setEstado(error ? 'erro' : 'salvo')
        if (!error) setSenha('')
      }}
      className="mt-2"
    >
      <p className="flex gap-2 text-[15px] text-tinta-2">
        <KeyRound size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
        Com senha você entra em qualquer aparelho, inclusive no app instalado no iPhone, sem esperar e-mail.
      </p>
      <label htmlFor="nova-senha" className="mt-3 block text-[13px] font-semibold text-tinta-2">
        nova senha
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="nova-senha"
          type="password"
          autoComplete="new-password"
          minLength={6}
          required
          value={senha}
          onChange={(e) => {
            setSenha(e.target.value)
            setEstado('parado')
          }}
          className="h-12 min-w-0 flex-1 bg-folha px-3 text-[16px] ring-1 ring-tinta/25 outline-none focus:ring-2 focus:ring-v1"
        />
        <button type="submit" disabled={senha.length < 6 || estado === 'salvando'} className="h-12 shrink-0 bg-tinta px-4 text-[15px] font-semibold text-papel disabled:opacity-40">
          {estado === 'salvando' ? 'salvando…' : 'salvar'}
        </button>
      </div>
      <p role="status" className="mt-2 text-[14px] font-semibold">
        {estado === 'salvo' && 'Senha salva. No app, entre com seu e-mail e essa senha.'}
        {estado === 'erro' && <span className="text-erro">Não deu para salvar. Confira a internet e use pelo menos 6 caracteres.</span>}
      </p>
    </form>
  )
}
