import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useState } from 'react'
import { AvisoAtualizacao } from './componentes/AvisoAtualizacao'
import { BarraInferior, type Aba } from './componentes/BarraInferior'
import { Marca } from './componentes/Marca'
import { banco, gravarMeta, lerMeta } from './lib/banco'
import { useAcervo, usePessoas, useSessao, useVoltar } from './lib/ganchos'
import { iniciarSincronia, ligarTempoReal, puxar } from './lib/sincronia'
import { configurado } from './lib/supabase'
import { Acervo, type ModoCadastro } from './telas/Acervo'
import { BoasVindas } from './telas/BoasVindas'
import { Cadastrar } from './telas/Cadastrar'
import { Casa } from './telas/Casa'
import { Emprestados } from './telas/Emprestados'
import { Entrar } from './telas/Entrar'
import { FichasEmFila } from './telas/FichasEmFila'
import { Nos } from './telas/Nos'

function Abertura() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bloco" aria-busy="true" aria-label="Carregando">
      <Marca tamanho={56} />
    </div>
  )
}

function SemServidor() {
  return (
    <div className="pt-seguro flex min-h-dvh flex-col justify-center gap-4 bg-bloco px-6 text-bloco-tinta">
      <Marca tamanho={56} />
      <h1 className="text-[32px] font-semibold">quase pronto</h1>
      <p className="max-w-[34ch] text-[17px] opacity-85">O app já está no ar, mas o servidor ainda não foi conectado. Volte em alguns minutos.</p>
    </div>
  )
}

export default function App() {
  if (!configurado) return <SemServidor />
  return (
    <>
      <AppConectado />
      <AvisoAtualizacao />
    </>
  )
}

function AppConectado() {
  const sessao = useSessao()
  const meuId = sessao?.user.id
  const lar = useLiveQuery(() => banco.lar.toArray(), [])
  const verificado = useLiveQuery(() => lerMeta<string>('lar-verificado'), [])

  useEffect(() => {
    if (!meuId) return
    iniciarSincronia()
    void puxar().then(() => gravarMeta('lar-verificado', meuId))
  }, [meuId])

  useEffect(() => {
    if (lar?.[0]) ligarTempoReal(lar[0].id)
  }, [lar])

  if (sessao === undefined || lar === undefined) return <Abertura />
  if (!sessao) return <Entrar />
  if (!lar.length) {
    // ainda não sabemos se a pessoa já tem lar (primeira abertura, rede lenta)
    if (verificado !== meuId) return <Abertura />
    return <BoasVindas onPronto={() => {}} />
  }
  return <Principal meuId={sessao.user.id} email={sessao.user.email} />
}

function Principal({ meuId, email }: { meuId: string; email: string | undefined }) {
  // o toque no aviso de empréstimo abre o app em "emprestados"
  const [aba, setAbaBruta] = useState<Aba>(() => (location.hash === '#emprestados' ? 'emprestados' : 'acervo'))
  const [busca, setBusca] = useState('')
  const [livro, setLivro] = useState<{ id: string; fila: string[]; abertura: number } | null>(null)
  const [cadastro, setCadastro] = useState<{ modo: ModoCadastro; termo?: string } | null>(null)
  const acervo = useAcervo()
  const pessoas = usePessoas(meuId)

  useVoltar(!!cadastro, () => setCadastro(null))
  useVoltar(!!livro, () => setLivro(null))

  // a página de baixo não rola enquanto há uma tela por cima
  useEffect(() => {
    document.documentElement.style.overflow = livro || cadastro ? 'hidden' : ''
  }, [livro, cadastro])

  useEffect(() => {
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
    const aoAviso = (e: MessageEvent) => {
      if (e.data?.abrir === 'emprestados') {
        setLivro(null)
        setCadastro(null)
        setAbaBruta('emprestados')
      }
    }
    navigator.serviceWorker?.addEventListener('message', aoAviso)
    return () => navigator.serviceWorker?.removeEventListener('message', aoAviso)
  }, [])

  function setAba(a: Aba) {
    setAbaBruta(a)
    window.scrollTo({ top: 0 })
  }

  // a mesma função sempre: a grade do acervo não se redesenha ao abrir uma ficha
  // fila: a lista de onde o livro foi aberto, para passar de um a outro arrastando o dedo
  const abrir = useCallback((id: string, fila: string[] = [id]) => {
    setLivro((l) => ({ id, fila: l?.fila.includes(id) ? l.fila : [...new Set(fila)], abertura: (l?.abertura ?? 0) + 1 }))
  }, [])
  const passar = useCallback((id: string) => setLivro((l) => l && { ...l, id }), [])

  if (!acervo || !pessoas) return <Abertura />

  const cadastrar = (modo: ModoCadastro, termo?: string) => setCadastro({ modo, termo })
  const emprestados = acervo.fichas.filter((f) => f.emprestimo).length

  return (
    <div className="mx-auto min-h-dvh max-w-[640px] pb-[calc(80px+env(safe-area-inset-bottom))] sm:border-x sm:border-filete">
      <div inert={!!(livro || cadastro)}>
        {aba === 'acervo' && <Acervo acervo={acervo} pessoas={pessoas} busca={busca} setBusca={setBusca} onAbrir={abrir} onCadastrar={cadastrar} />}
        {aba === 'casa' && <Casa acervo={acervo} onAbrir={abrir} />}
        {aba === 'emprestados' && <Emprestados acervo={acervo} onAbrir={abrir} />}
        {aba === 'nos' && <Nos acervo={acervo} pessoas={pessoas} email={email} onAbrir={abrir} />}
        <BarraInferior aba={aba} setAba={setAba} onCadastrar={() => cadastrar('codigo')} emprestados={emprestados} />
      </div>
      {cadastro && <Cadastrar acervo={acervo} modoInicial={cadastro.modo} termoInicial={cadastro.termo} onFechar={() => setCadastro(null)} onAbrir={abrir} />}
      {livro && <FichasEmFila key={livro.abertura} id={livro.id} fila={livro.fila} acervo={acervo} pessoas={pessoas} onFechar={() => setLivro(null)} onAbrir={abrir} onPassar={passar} />}
    </div>
  )
}
