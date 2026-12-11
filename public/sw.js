// Service worker mínim de Gestió Ramadera.
//
// Abast (agost 2026, fase 1 — base PWA real): NOMÉS cache d'assets
// estàtics no sensibles (icona, manifest, fitxers immutables de
// _next/static) i una pantalla "sense connexió" amable quan falla una
// navegació. NO fa cap cua d'escriptura offline ni sincronització de
// dades — decisió explícita per mantenir aquesta fase de baix esforç
// i sense risc (vegeu docs/01_arquitectura_general.md).
//
// Regles de seguretat estrictes, no negociables:
//   - Mai intercepta /api/** — les respostes són específiques de
//     tenant/usuari i sempre han d'arribar fresques i autenticades.
//   - Mai intercepta res que no sigui GET — cap mutació passa mai
//     per aquest service worker.
//   - Mai fa cache de l'HTML de cap pàgina autenticada — només
//     d'assets estàtics públics i de la pròpia pàgina /offline.

const CACHE_NAME = 'gestio-ramadera-v2'
const OFFLINE_URL = '/offline'
const PRECACHE_URLS = [OFFLINE_URL, '/manifest.json', '/icon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event

  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // Navegacions: xarxa primer, fallback a /offline si falla del tot.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL))
    )
    return
  }

  // Assets immutables del build de Next.js: cache primer (el hash de
  // la URL ja canvia a cada build nou, no cal invalidar-los a mà).
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            const clone = res.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
            return res
          })
      )
    )
    return
  }

  // Icona/manifest precarregats: cache primer.
  if (PRECACHE_URLS.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)))
    return
  }

  // Qualsevol altra petició: directament a xarxa, sense cache.
})
