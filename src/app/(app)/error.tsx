'use client'

import { useEffect } from 'react'
import { AlertTriangle } from 'lucide-react'

/**
 * Error boundary de Next.js per a qualsevol ruta dins de `(app)`.
 * Captura errors de renderitzat no gestionats (React) que abans
 * mostraven la pantalla d'error genèrica de Next.js o una pantalla
 * en blanc.
 *
 * @param props.error - Error capturat (`digest` és l'identificador
 * intern que Next.js assigna per correlacionar-lo als logs del servidor)
 * @param props.reset - Torna a intentar renderitzar el segment que ha fallat
 *
 * @remarks Ha de ser un Client Component — restricció de Next.js per
 * a `error.tsx` (necessita hooks per capturar l'error).
 * @remarks NOMÉS cobreix errors de renderitzat (React), no errors de
 * xarxa/API — aquells ja es gestionen amb `onError`/`isError` de
 * React Query a cada component.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[error.tsx]', error)
  }, [error])

  return (
    <div className="flex items-center justify-center py-24">
      <div className="max-w-sm w-full text-center space-y-4">
        <div className="mx-auto w-16 h-16 rounded-full bg-red-50 flex items-center justify-center">
          <AlertTriangle size={28} className="text-red-500" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900">S&apos;ha produït un error</h2>
        <p className="text-sm text-gray-600">
          Alguna cosa ha fallat en carregar aquesta pàgina. Torna-ho a provar; si l&apos;error
          persisteix, contacta amb l&apos;administrador.
        </p>
        <button
          onClick={reset}
          className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                     font-medium rounded-lg min-h-[44px]"
        >
          Tornar a provar
        </button>
      </div>
    </div>
  )
}
