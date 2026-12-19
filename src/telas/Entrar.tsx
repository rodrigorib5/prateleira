import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Marca } from '../componentes/Marca'
import { ENDERECO_APP, provedoresLigados, supabase } from '../lib/supabase'

const campo =
  'h-14 w-full border-0 bg-bloco-2 px-4 text-[17px] text-bloco-tinta placeholder:text-bloco-tinta/80 focus:outline-2 focus:outline-bloco-tinta'
const botao = 'h-14 w-full bg-bloco-tinta text-[17px] font-semibold text-bloco transition-opacity disabled:opacity-50'

export function Entrar() {
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [etapa, setEtapa] = useState<'senha' | 'criar' | 'email' | 'codigo'>('senha')
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [google, setGoogle] = useState(false)

  useEffect(() => {
    void provedoresLigados().then((p) => setGoogle(p.google))
  }, [])

  async function entrarComGoogle() {
    setOcupado(true)
    setErro('')
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: ENDERECO_APP } })
    if (error) {
      setOcupado(false)
      setErro(navigator.onLine ? 'Não deu para abrir o Google. Tente de novo.' : 'Sem internet. Para entrar pela primeira vez é preciso estar conectado.')
    }
  }

  async function entrarComSenha(e: React.FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setErro('')
    const dados = { email: email.trim(), password: senha }
    const { error } = etapa === 'criar' ? await supabase.auth.signUp(dados) : await supabase.auth.signInWithPassword(dados)
    setOcupado(false)
    if (!error) return
    if (!navigator.onLine) setErro('Sem internet. Para entrar pela primeira vez é preciso estar conectado.')
    else if (error.code === 'user_already_exists') setErro('Esse e-mail já tem conta. Volte e entre com a senha.')
    else if (error.code === 'weak_password') setErro('Use pelo menos 6 caracteres na senha.')
    else if (error.code === 'invalid_credentials')
      setErro('E-mail ou senha errados. Se você só entrou por link até agora, abra a Prateleira no navegador e crie a senha na aba nós.')
    else if (error.status === 429) setErro('Muitas tentativas seguidas. Espere alguns minutos.')
    else setErro('Não deu para entrar agora. Tente de novo.')
  }

  async function pedirCodigo() {
    setOcupado(true)
    setErro('')
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: ENDERECO_APP } })
    setOcupado(false)
    if (error) {
      setErro(
        error.status === 429
          ? 'Muitos pedidos seguidos. Espere alguns minutos e tente de novo.'
          : !navigator.onLine
            ? 'Sem internet. Para entrar pela primeira vez é preciso estar conectado.'
            : 'Não deu para enviar o código. Confira o e-mail e tente de novo.',
      )
      return
    }
    setEtapa('codigo')
  }

  async function confirmar(c = codigo) {
    if (c.length < 6) return
    setOcupado(true)
    setErro('')
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: c, type: 'email' })
    setOcupado(false)
    if (error) {
      setErro('Código errado ou vencido. Confira o último e-mail ou peça outro código.')
      setCodigo('')
    }
  }

  return (
    <div className="pt-seguro pb-seguro flex min-h-dvh flex-col bg-bloco px-6 text-bloco-tinta">
      <div className="flex flex-1 flex-col justify-center py-10">
        <Marca tamanho={64} />
        <h1 className="mt-6 text-[56px] leading-[0.9] font-semibold tracking-[-0.035em]">prateleira</h1>
        <p className="mt-3 max-w-[30ch] text-[18px] leading-snug opacity-85">Os livros da casa: quais vocês têm, onde estão e com quem estão.</p>
      </div>

      <div className="pb-8">
        {etapa === 'senha' || etapa === 'criar' ? (
          <form onSubmit={(e) => void entrarComSenha(e)} className="flex flex-col gap-3">
            {google && (
              <>
                <button type="button" onClick={() => void entrarComGoogle()} disabled={ocupado} className={`${botao} flex items-center justify-center gap-3`}>
                  Entrar com Google
                </button>
                <div className="flex items-center gap-3 py-1 text-[14px] opacity-75" aria-hidden="true">
                  <span className="h-px flex-1 bg-bloco-tinta/40" /> ou <span className="h-px flex-1 bg-bloco-tinta/40" />
                </div>
              </>
            )}
            {etapa === 'criar' && <p className="text-[17px] font-semibold">Criar conta</p>}
            <label htmlFor="email" className="text-[15px] font-semibold">
              Seu e-mail
            </label>
            <input id="email" type="email" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" className={campo} />
            <label htmlFor="senha" className="text-[15px] font-semibold">
              {etapa === 'criar' ? 'Escolha uma senha' : 'Senha'}
            </label>
            <input
              id="senha"
              type="password"
              autoComplete={etapa === 'criar' ? 'new-password' : 'current-password'}
              required
              minLength={6}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className={campo}
              aria-describedby={erro ? 'erro-senha' : etapa === 'criar' ? 'dica-senha' : undefined}
            />
            {etapa === 'criar' && (
              <p id="dica-senha" className="text-[14px] opacity-75">
                Pelo menos 6 caracteres. O celular pode guardar para você.
              </p>
            )}
            {erro && (
              <p id="erro-senha" role="alert" className="text-[15px] font-semibold text-fora">
                {erro}
              </p>
            )}
            <button type="submit" disabled={ocupado || !email.includes('@') || senha.length < 6} className={botao}>
              {ocupado ? 'Entrando…' : etapa === 'criar' ? 'Criar conta' : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEtapa(etapa === 'criar' ? 'senha' : 'criar')
                setErro('')
              }}
              className="h-11 text-[15px] font-semibold"
            >
              {etapa === 'criar' ? 'Já tenho conta' : 'Primeira vez aqui? Criar conta'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEtapa('email')
                setErro('')
              }}
              className="h-11 text-[15px] opacity-85"
            >
              Prefiro receber um código por e-mail
            </button>
          </form>
        ) : etapa === 'email' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void pedirCodigo()
            }}
            className="flex flex-col gap-3"
          >
            <button type="button" onClick={() => setEtapa('senha')} className="-ml-2 flex h-11 items-center gap-1 self-start px-2 text-[15px] font-semibold opacity-85">
              <ArrowLeft size={18} aria-hidden="true" /> Entrar com senha
            </button>
            <label htmlFor="email" className="text-[15px] font-semibold">
              Seu e-mail
            </label>
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className={campo}
              aria-describedby={erro ? 'erro-entrar' : 'dica-entrar'}
            />
            <p id="dica-entrar" className="text-[14px] opacity-75">
              Enviamos um código de 6 números. Sem senha.
            </p>
            {erro && (
              <p id="erro-entrar" role="alert" className="text-[15px] font-semibold text-fora">
                {erro}
              </p>
            )}
            <button type="submit" disabled={ocupado || !email.includes('@')} className={botao}>
              {ocupado ? 'Enviando…' : 'Receber código'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void confirmar()
            }}
            className="flex flex-col gap-3"
          >
            <button
              type="button"
              onClick={() => {
                setEtapa('email')
                setErro('')
                setCodigo('')
              }}
              className="-ml-2 flex h-11 items-center gap-1 self-start px-2 text-[15px] font-semibold opacity-85"
            >
              <ArrowLeft size={18} aria-hidden="true" /> Trocar e-mail
            </button>
            <label htmlFor="codigo" className="text-[15px] font-semibold">
              Código de 6 números enviado para {email.trim()}
            </label>
            <input
              id="codigo"
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              value={codigo}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 6)
                setCodigo(v)
                if (v.length === 6) void confirmar(v)
              }}
              placeholder="000000"
              className={`${campo} text-center text-[32px] font-bold tracking-[0.4em]`}
              aria-describedby={erro ? 'erro-codigo' : undefined}
            />
            {erro && (
              <p id="erro-codigo" role="alert" className="text-[15px] font-semibold text-fora">
                {erro}
              </p>
            )}
            <button type="submit" disabled={ocupado || codigo.length < 6} className={botao}>
              {ocupado ? 'Conferindo…' : 'Entrar'}
            </button>
            <button type="button" onClick={() => void pedirCodigo()} disabled={ocupado} className="h-11 text-[15px] font-semibold opacity-85">
              Não chegou? Enviar de novo (veja também o spam)
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
