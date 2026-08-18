'use client'

import { WifiOff } from 'lucide-react'

/**
 * Pantalla de fallback quan el service worker intercepta una
 * navegació que ha fallat per manca de connexió (sw.js, event
 * 'fetch', navegacions).
 *
 * @remarks Ha de ser accessible sense sessió vàlida — vegeu
 * PUBLIC_ROUTES a src/middleware.ts. El service worker la precarrega
 * en instal·lar-se, abans fins i tot que l'usuari hagi fet login.
 * @remarks Fase 1 (base PWA, agost 2026): només informa que no hi ha
 * connexió — no hi ha cap cua d'escriptura offline encara (vegeu
 * docs/01_arquitectura_general.md).
 */
export default function OfflinePage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="max-w-sm w-full text-center space-y-4">
        <div className="mx-auto w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center">
          <WifiOff size={28} className="text-gray-500" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold text-gray-900">Sense connexió</h1>
        <p className="text-sm text-gray-600">
          No s&apos;ha pogut carregar aquesta pàgina perquè no hi ha connexió a
          internet. Comprova la connexió i torna-ho a provar.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                     font-medium rounded-lg min-h-[44px]"
        >
          Tornar a provar
        </button>
      </div>
    </div>
  )
}
