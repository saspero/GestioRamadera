'use client'

import { useEffect, useRef } from 'react'

const ESDEVENIMENTS_ACTIVITAT = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'] as const
const INTERVAL_COMPROVACIO_MS = 30_000

/**
 * Hook que desconnecta automàticament l'usuari després de N minuts
 * sense activitat (ratolí/teclat/click/scroll/touch).
 *
 * @param timeoutMinuts - Minuts d'inactivitat abans de desconnectar
 * (valor efectiu ja resolt al servidor: override de l'usuari o, si no
 * en té, el general del tenant — veure getTimeoutInactivitatEfectiu).
 * `0` (o qualsevol valor `<= 0`) desactiva el mecanisme.
 *
 * @remarks Comprova per diferència de timestamps (`Date.now() -
 * lastActivity`) cada 30s, en lloc d'un únic `setTimeout` llarg —
 * sobreviu correctament un ordinador que s'adorm i es desperta, cosa
 * que un `setTimeout` de minuts/hores no garanteix als navegadors.
 * @remarks Protecció només de client (com la resta de l'aplicació —
 * sense volum de dades que justifiqui un mecanisme més complex). No
 * hi ha enforcement al servidor si es desactivés JS; és un compromís
 * acceptat per a aquesta aplicació (decisió confirmada amb l'usuari).
 * @remarks Munta's UNA VEGADA a AppShell (src/components/layout/AppShell.tsx),
 * al costat de useAutoRefresh().
 */
export function useInactivityLogout(timeoutMinuts: number) {
  const ultimaActivitat = useRef(Date.now())

  useEffect(() => {
    if (timeoutMinuts <= 0) return

    function marcarActivitat() {
      ultimaActivitat.current = Date.now()
    }
    marcarActivitat()

    ESDEVENIMENTS_ACTIVITAT.forEach((event) =>
      window.addEventListener(event, marcarActivitat, { passive: true })
    )

    const timeoutMs = timeoutMinuts * 60_000
    const interval = setInterval(async () => {
      if (Date.now() - ultimaActivitat.current < timeoutMs) return
      clearInterval(interval)
      try {
        await fetch('/api/auth/logout', { method: 'POST' })
      } finally {
        window.location.href = '/login?motiu=inactivitat'
      }
    }, INTERVAL_COMPROVACIO_MS)

    return () => {
      ESDEVENIMENTS_ACTIVITAT.forEach((event) => window.removeEventListener(event, marcarActivitat))
      clearInterval(interval)
    }
  }, [timeoutMinuts])
}
