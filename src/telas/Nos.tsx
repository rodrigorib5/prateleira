import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, Check, ChevronDown, ChevronUp, Copy, Download, EllipsisVertical, KeyRound, LogOut, Pencil, RefreshCw, Share, Star, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Capa } from '../componentes/Capa'
import { desligarAvisos, diasDoAviso, ehIOS, instalado, ligarAvisos, mudarDiasDoAviso, situacaoAvisos, testarAviso, type SituacaoAvisos } from '../lib/avisos'
import { SinalSincronia } from '../componentes/SinalSincronia'
import { banco, limparTudo } from '../lib/banco'
import { useSincronia, type Acervo, type Pessoas } from '../lib/ganchos'
import { desligarTempoReal, puxarLar } from '../lib/sincronia'
import { supabase } from '../lib/supabase'
import { hojeISO, diaLocal } from '../lib/texto'
import { corPessoa } from '../lib/cores'
import type { Lar, Slot } from '../lib/tipos'

interface Props {
  acervo: Acervo
  pessoas: Pessoas
  email: string | undefined
  onAbrir: (id: string, fila?: string[]) => void
}

const ENDERECO = new URL(import.meta.env.BASE_URL, location.origin).href
/** quantas pessoas cabem numa casa (o banco recusa a nona) */
const MAX_PESSOAS = 8

const titulo = 'border-t-2 border-tinta pt-2 text-[13px] font-semibold text-tinta-2'

export function Nos({ acervo, pessoas, email, onAbrir }: Props) {
  const lar = useLiveQuery(() => banco.lar.toArray(), [])?.[0]
  const sinc = useSincronia()
  const [editando, setEditando] = useState(false)
  const [nome, setNome] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [trocando, setTrocando] = useState(false)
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

  /** Troca o código de convite: o antigo deixa de valer; quem já entrou continua na casa. */
  async function trocarCodigo() {
    if (!confirm('Trocar o código? O código atual deixa de valer para quem ainda não entrou. Quem já está na casa continua.')) return
    setTrocando(true)
    setErro('')
    const { data, error } = await supabase.rpc('new_invite_code')
    setTrocando(false)
    if (error || !data) return setErro('Não deu para trocar o código agora. Confira a internet.')
    await banco.transaction('rw', banco.lar, async () => {
      await banco.lar.clear()
      await banco.lar.put({ id: (data as Lar).id, invite_code: (data as Lar).invite_code })
    })
  }

  function exportar() {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const cab = ['título', 'subtítulo', 'autoria', 'tradução', 'gênero', 'editora', 'coleção', 'volume', 'ano', 'páginas', 'isbn', 'cômodo', 'estante', 'prateleira', 'com quem está', 'desde', 'cadastrado em', ...pessoas.todos.map((m) => `leitura ${m.display_name}`)]
    const linhas = acervo.fichas.map((f) => {
      const l = f.livro
      const [c, e, p] = [0, 1, 2].map((i) => f.caminho[i]?.nome ?? '')
      const lei = pessoas.todos.map((m) => {
        const x = f.leituras.find((y) => y.slot === m.slot)
        return [x?.status, x?.estrelas && `${x.estrelas}/5`].filter(Boolean).join(' ')
      })
      return [l.titulo, l.subtitulo, l.autores.join('; '), (l.traducao ?? []).join('; '), (l.generos ?? []).join('; '), l.editora, l.colecao, l.volume, l.ano, l.paginas, l.isbn, c, e, p, f.emprestimo?.pessoa, f.emprestimo?.emprestado_em, l.created_at && diaLocal(l.created_at), ...lei].map(esc).join(',')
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
      <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center text-[20px] font-semibold text-papel" style={{ background: corPessoa(slot) }}>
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
          {pessoas.outros.map((m) => (
            <div key={m.user_id}>{pessoa(m.slot, m.display_name, false)}</div>
          ))}
        </div>
        {pessoas.todos.length < MAX_PESSOAS && (
          <div className="mt-2 border-2 border-dashed border-bloco-tinta/40 p-4">
            <p className="flex items-center gap-2 text-[16px] font-semibold">
              <UserPlus size={18} aria-hidden="true" /> {pessoas.outros.length ? 'chamar mais alguém' : 'chame quem mora com você'}
            </p>
            <p className="mt-1 text-[14px] text-bloco-tinta/80">
              Mande o convite para quantas pessoas quiser (até {MAX_PESSOAS} na casa). No celular de cada uma: abrir o app, criar a conta e digitar este código.
            </p>
            <p className="mt-3 text-[40px] leading-none font-semibold tracking-[0.18em]" aria-label={lar ? `Código ${lar.invite_code.split('').join(' ')}` : 'Carregando código'}>
              {lar?.invite_code ?? '······'}
            </p>
            <button type="button" onClick={() => void convidar()} className="mt-4 flex h-12 w-full items-center justify-center gap-2 bg-bloco-tinta text-[16px] font-semibold text-bloco">
              {copiado ? <Check size={18} /> : typeof navigator.share === 'function' ? <Share size={18} /> : <Copy size={18} />}
              {copiado ? 'convite copiado' : 'enviar convite'}
            </button>
            <button type="button" onClick={() => void trocarCodigo()} disabled={trocando} className="mt-2 flex h-11 items-center gap-1.5 text-[14px] font-medium text-bloco-tinta/85 underline underline-offset-4 disabled:opacity-50">
              <RefreshCw size={15} aria-hidden="true" className={trocando ? 'animate-spin' : ''} /> trocar o código
            </button>
          </div>
        )}
        {erro && <p className="mt-2 text-[14px] font-semibold">{erro}</p>}
      </header>

      <main className="flex flex-col gap-8 px-4 pt-6 pb-10">
        <Retrospectiva acervo={acervo} pessoas={pessoas} onAbrir={onAbrir} />

        <section aria-labelledby="t-avisos">
          <h2 id="t-avisos" className={titulo}>
            aviso de empréstimo esquecido
          </h2>
          <Avisos />
        </section>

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
                : 'Tudo em dia em todos os aparelhos.'}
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

const OPCOES_DIAS = [
  { dias: 14, rotulo: '2 semanas' },
  { dias: 30, rotulo: '1 mês' },
  { dias: 60, rotulo: '2 meses' },
]

/** Liga o aviso no celular quando um livro passa do tempo emprestado. Cada aparelho liga o seu. */
function Avisos() {
  const [situacao, setSituacao] = useState<SituacaoAvisos | null>(null)
  const [dias, setDias] = useState(30)
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    void situacaoAvisos().then(setSituacao)
    void diasDoAviso().then(setDias)
  }, [])

  async function fazer(f: () => Promise<unknown>) {
    setOcupado(true)
    setMsg('')
    try {
      await f()
    } catch {
      setMsg('Não deu agora. Confira a internet e tente de novo.')
    } finally {
      setOcupado(false)
      setSituacao(await situacaoAvisos())
    }
  }

  if (situacao === null) return null
  if (situacao === 'instalar') return <p className="mt-2 text-[15px]">No iPhone, o aviso só funciona com a Prateleira na tela de início. Veja logo abaixo como pôr, abra por lá e volte aqui.</p>
  if (situacao === 'sem-suporte') return <p className="mt-2 text-[15px] text-tinta-2">Este navegador não recebe avisos.</p>
  if (situacao === 'bloqueado') return <p className="mt-2 text-[15px]">Os avisos estão bloqueados para a Prateleira. Libere em Ajustes › Notificações (ou nas configurações do navegador) e volte aqui.</p>

  return (
    <>
      <p className="mt-2 text-[15px] text-tinta-2">Um aviso neste celular quando um livro passar do tempo com alguém, e de novo a cada duas semanas enquanto não volta.</p>
      <div role="group" aria-label="Avisar depois de" className="mt-3 grid grid-cols-3 gap-1">
        {OPCOES_DIAS.map((o) => (
          <button
            key={o.dias}
            type="button"
            aria-pressed={dias === o.dias}
            onClick={() => {
              setDias(o.dias)
              if (situacao === 'ligado') void fazer(() => mudarDiasDoAviso(o.dias))
            }}
            className={`h-11 text-[15px] font-medium ${dias === o.dias ? 'bg-tinta text-papel' : 'ring-1 ring-tinta/25 ring-inset'}`}
          >
            {o.rotulo}
          </button>
        ))}
      </div>
      {situacao === 'ligado' ? (
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={ocupado} onClick={() => void fazer(async () => setMsg((await testarAviso()) ? 'Aviso de teste enviado.' : 'O teste não chegou ao servidor de avisos.'))} className="h-12 flex-1 text-[16px] font-medium ring-1 ring-tinta ring-inset disabled:opacity-50">
            mandar um teste
          </button>
          <button type="button" disabled={ocupado} onClick={() => void fazer(desligarAvisos)} className="h-12 flex-1 text-[16px] font-medium ring-1 ring-tinta ring-inset disabled:opacity-50">
            desligar
          </button>
        </div>
      ) : (
        <button type="button" disabled={ocupado} onClick={() => void fazer(() => ligarAvisos(dias))} className="mt-3 flex h-12 w-full items-center justify-center gap-2 bg-tinta text-[16px] font-semibold text-papel disabled:opacity-50">
          <Bell size={18} aria-hidden="true" /> ligar o aviso
        </button>
      )}
      {msg && (
        <p role="status" className="mt-2 text-[14px]">
          {msg}
        </p>
      )}
    </>
  )
}

/** Quantos livros cada um leu no ano, as estrelas e as capas. */
function Retrospectiva({ acervo, pessoas, onAbrir }: { acervo: Acervo; pessoas: Pessoas; onAbrir: (id: string, fila?: string[]) => void }) {
  const lidas = [...acervo.fichas, ...acervo.desejos].flatMap((f) =>
    f.leituras.filter((l) => l.status === 'lido').map((l) => ({ ficha: f, leitura: l, dia: l.lido_em ?? (l.updated_at ?? '').slice(0, 10) })),
  )
  const anos = [...new Set(lidas.map((x) => Number(x.dia.slice(0, 4))).filter(Boolean))].sort((a, b) => b - a)
  const [ano, setAno] = useState(() => anos[0] ?? new Date().getFullYear())
  if (!anos.length) return null
  const doAno = lidas.filter((x) => x.dia.startsWith(String(ano))).sort((a, b) => b.dia.localeCompare(a.dia))
  const slots: Slot[] = pessoas.todos.map((m) => m.slot)

  return (
    <section aria-labelledby="t-retro">
      <div className="flex items-end justify-between gap-2 border-t-2 border-tinta pt-2">
        <h2 id="t-retro" className="text-[13px] font-semibold text-tinta-2">
          leituras de {ano}
        </h2>
        {anos.length > 1 && (
          <div role="group" aria-label="Ano" className="flex gap-1">
            {anos.slice(0, 4).map((a) => (
              <button key={a} type="button" aria-pressed={a === ano} onClick={() => setAno(a)} className={`h-8 px-2 text-[13px] font-medium ${a === ano ? 'bg-tinta text-papel' : 'ring-1 ring-tinta/20 ring-inset'}`}>
                {a}
              </button>
            ))}
          </div>
        )}
      </div>
      {slots.map((s) => {
        const meus = doAno.filter((x) => x.leitura.slot === s)
        const notas = meus.map((x) => x.leitura.estrelas).filter((n): n is number => !!n)
        const paginas = meus.reduce((t, x) => t + (x.ficha.livro.paginas ?? 0), 0)
        const cor = corPessoa(s)
        return (
          <div key={s} className="mt-3 border-b border-filete pb-4">
            <p className="text-[15px] font-semibold" style={{ color: cor }}>
              {pessoas.nome(s).toLowerCase()}
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="text-[40px] leading-none font-semibold tracking-[-0.03em]">{meus.length}</span>
              <span className="text-[15px]">{meus.length === 1 ? 'livro lido' : 'livros lidos'}</span>
              {paginas > 0 && <span className="text-[14px] text-tinta-2">{paginas.toLocaleString('pt-BR')} páginas</span>}
              {notas.length > 0 && (
                <span className="flex items-center gap-1 text-[14px] text-tinta-2">
                  <Star size={14} className="fill-current" style={{ color: cor }} aria-hidden="true" />
                  média {(notas.reduce((a, b) => a + b, 0) / notas.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                </span>
              )}
            </p>
            {meus.length > 0 && <CapasLidas key={ano} lidas={meus} cor={cor} nome={pessoas.nome(s).toLowerCase()} onAbrir={onAbrir} />}
          </div>
        )
      })}
    </section>
  )
}

const INICIAIS = 10

/** Capas lidas por uma pessoa: duas fileiras e, se houver mais, um botão que abre todas ali mesmo. */
function CapasLidas({ lidas, cor, nome, onAbrir }: { lidas: { ficha: Acervo['fichas'][number]; leitura: { id: string; estrelas?: number | null } }[]; cor: string; nome: string; onAbrir: (id: string, fila?: string[]) => void }) {
  const [todas, setTodas] = useState(false)
  const lista = useRef<HTMLUListElement>(null)
  const sobra = lidas.length - INICIAIS
  const vistas = todas || sobra <= 0 ? lidas : lidas.slice(0, INICIAIS)

  function alternar() {
    if (todas && (lista.current?.getBoundingClientRect().top ?? 0) < 0) lista.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    setTodas(!todas)
  }

  return (
    <>
      <ul ref={lista} className="mt-3 grid scroll-mt-4 grid-cols-5 gap-2">
        {vistas.map((x) => (
          <li key={x.leitura.id}>
            <button type="button" onClick={() => onAbrir(x.ficha.livro.id, lidas.map((l) => l.ficha.livro.id))} aria-label={`${x.ficha.livro.titulo}${x.leitura.estrelas ? `, ${x.leitura.estrelas} de 5` : ''}`} className="block w-full">
              <Capa livro={x.ficha.livro} />
            </button>
          </li>
        ))}
      </ul>
      {sobra > 0 && (
        <button type="button" onClick={alternar} aria-expanded={todas} className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 text-[14px] font-medium ring-1 ring-tinta/20 ring-inset active:bg-tinta/5">
          {todas ? (
            <>
              mostrar menos <ChevronUp size={16} aria-hidden="true" />
            </>
          ) : (
            <>
              ver os {lidas.length} livros de {nome} <ChevronDown size={16} aria-hidden="true" style={{ color: cor }} />
            </>
          )}
        </button>
      )}
    </>
  )
}
