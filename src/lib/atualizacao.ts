// Versão nova do app publicada. O service worker novo assume sozinho (skipWaiting + clientsClaim), mas a tela aberta
// continua com o código antigo até recarregar. Se não houver nada aberto, recarrega na hora; se houver (um cadastro,
// a ficha de um livro, algo sendo digitado), mostra o aviso e recarrega quando a pessoa tocar nele ou voltar ao app.

import { registerSW } from 'virtual:pwa-register'

type Ouvinte = (pendente: boolean) => void
const ouvintes = new Set<Ouvinte>()
let pendente = false

export function ouvirAtualizacao(o: Ouvinte) {
  ouvintes.add(o)
  o(pendente)
  return () => void ouvintes.delete(o)
}

/** Tem alguma coisa aberta que um recarregar faria perder? */
function ocupado() {
  if (document.documentElement.style.overflow === 'hidden') return true // ficha do livro ou cadastro
  if (document.querySelector('dialog[open]')) return true // folha aberta
  const ativo = document.activeElement
  return !!ativo && /^(INPUT|TEXTAREA|SELECT)$/.test(ativo.tagName) && !!(ativo as HTMLInputElement).value
}

export function atualizarAgora() {
  location.reload()
}

function versaoNova() {
  if (!ocupado()) return atualizarAgora()
  pendente = true
  ouvintes.forEach((o) => o(true))
}

export function iniciarAtualizacoes() {
  let registro: ServiceWorkerRegistration | undefined
  registerSW({
    immediate: true,
    onNeedReload: versaoNova,
    onRegisteredSW: (_url, r) => {
      registro = r
    },
  })
  const procurar = () => {
    if (navigator.onLine) registro?.update().catch(() => {})
  }
  // o PWA no iPhone fica dias "aberto" em segundo plano: procura versão nova ao voltar para ele e a cada 30 min
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (pendente && !ocupado()) return atualizarAgora()
    procurar()
  })
  setInterval(procurar, 30 * 60_000)
}
