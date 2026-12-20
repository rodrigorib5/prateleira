import { gravarMeta, lerMeta } from './banco'
import { supabase } from './supabase'

// Aviso de empréstimo esquecido (Web Push). A chave pública identifica o servidor de avisos.
const CHAVE_PUBLICA = import.meta.env.VITE_VAPID_PUBLICA as string | undefined

export const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export type SituacaoAvisos = 'sem-suporte' | 'instalar' | 'bloqueado' | 'desligado' | 'ligado'

/** O que dá para fazer neste aparelho. */
export async function situacaoAvisos(): Promise<SituacaoAvisos> {
  // no iPhone o aviso só existe com o app na tela de início
  if (ehIOS() && !instalado()) return 'instalar'
  if (!CHAVE_PUBLICA || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'sem-suporte'
  if (Notification.permission === 'denied') return 'bloqueado'
  const reg = await navigator.serviceWorker.ready
  return (await reg.pushManager.getSubscription()) ? 'ligado' : 'desligado'
}

const deBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export const diasDoAviso = async () => (await lerMeta<number>('avisos-dias')) ?? 30

/** Pede permissão, inscreve o aparelho e guarda a inscrição no servidor. */
export async function ligarAvisos(dias: number): Promise<SituacaoAvisos> {
  if ((await Notification.requestPermission()) !== 'granted') return 'bloqueado'
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64Url(CHAVE_PUBLICA!) }))
  const j = sub.toJSON()
  const { error } = await supabase.from('avisos_inscricoes').upsert({ endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth, dias })
  if (error) {
    await sub.unsubscribe()
    throw error
  }
  await gravarMeta('avisos-dias', dias)
  return 'ligado'
}

export async function mudarDiasDoAviso(dias: number) {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
  if (sub) await supabase.from('avisos_inscricoes').update({ dias }).eq('endpoint', sub.endpoint)
  await gravarMeta('avisos-dias', dias)
}

export async function desligarAvisos() {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
  if (!sub) return
  await supabase.from('avisos_inscricoes').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

/** Manda um aviso de teste para os aparelhos desta pessoa. */
export async function testarAviso(): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('avisar-emprestimos', { body: { teste: true } })
  return !error && (data?.enviados ?? 0) > 0
}
