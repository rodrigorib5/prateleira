/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import { ExpirationPlugin } from 'workbox-expiration'
import { CacheFirst } from 'workbox-strategies'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> }

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// Capas reais (Open Library, Amazon, Google) ficam guardadas para abrir sem internet
const HOSTS_CAPAS = ['covers.openlibrary.org', 'archive.org', 'm.media-amazon.com', 'books.google.com', 'books.googleusercontent.com']
registerRoute(
  ({ url, request }) => request.destination === 'image' && HOSTS_CAPAS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h)),
  new CacheFirst({
    cacheName: 'capas-editoras',
    plugins: [new CacheableResponsePlugin({ statuses: [0, 200] }), new ExpirationPlugin({ maxEntries: 2000, purgeOnQuotaError: true })],
  }),
)

// Aviso de empréstimo esquecido
self.addEventListener('push', (e) => {
  let d: { titulo?: string; corpo?: string; url?: string } = {}
  try {
    d = e.data?.json() ?? {}
  } catch {
    d = { corpo: e.data?.text() }
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo ?? 'Prateleira', {
      body: d.corpo,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: 'emprestimos',
      data: { url: d.url ?? '' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const destino = String(e.notification.data?.url ?? '')
  e.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const aberta = janelas[0] as WindowClient | undefined
      if (aberta) {
        aberta.postMessage({ abrir: destino.replace('#', '') })
        return aberta.focus()
      }
      return self.clients.openWindow(new URL(destino, self.registration.scope).href)
    })(),
  )
})
