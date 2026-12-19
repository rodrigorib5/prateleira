import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

/** false enquanto o servidor não foi conectado (site publicado antes do backend). */
export const configurado = Boolean(url && key)

export const supabase = createClient(url || 'http://localhost', key || 'sem-chave', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
})

/** Endereço do app, para onde o link do e-mail e o Google devolvem a pessoa. */
export const ENDERECO_APP = `${location.origin}${import.meta.env.BASE_URL}`

/** Quais formas de entrar o servidor aceita (ex.: Google), lido das configurações públicas. */
export async function provedoresLigados(): Promise<{ google: boolean }> {
  const guardado = localStorage.getItem('nos-provedores')
  const atualizar = fetch(`${url}/auth/v1/settings`, { headers: { apikey: key ?? '' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const v = { google: Boolean(j?.external?.google) }
      localStorage.setItem('nos-provedores', JSON.stringify(v))
      return v
    })
    .catch(() => null)
  if (guardado) {
    void atualizar
    return JSON.parse(guardado) as { google: boolean }
  }
  return (await atualizar) ?? { google: false }
}
