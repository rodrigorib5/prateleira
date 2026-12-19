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
