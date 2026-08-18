'use client'

import { useEffect } from 'react'

/**
 * Registra el service worker (public/sw.js) al muntar-se. Muntat una
 * única vegada des de l'arrel (`src/app/layout.tsx`) perquè cobreixi
 * totes les pàgines, login inclòs — un usuari es pot quedar sense
 * connexió abans fins i tot d'haver iniciat sessió.
 *
 * @remarks No renderitza res — és només l'efecte de registre.
 * @remarks Fase 1 (base PWA, agost 2026): el service worker només fa
 * cache d'assets estàtics i serveix /offline com a fallback de
 * navegació — no hi ha sincronització de dades (vegeu sw.js).
 */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.error('[ServiceWorker] Error en registrar', error)
    })
  }, [])

  return null
}
