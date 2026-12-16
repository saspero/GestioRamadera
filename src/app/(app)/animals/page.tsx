'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { UserPlus } from 'lucide-react'
import { TaulaAnimals } from '@/components/animals/TaulaAnimals'
import { enllacMovimentAnimals } from '@/lib/navigation/movimentAnimals'
import { useSessio } from '@/lib/session/SessioContext'

/**
 * Pàgina del llistat d'animals actius: consulta, cerca i filtres. Les
 * altes, els moviments i les sortides es fan a Moviment Animals; aquí
 * només hi ha els enllaços per anar-hi.
 *
 * @returns Pàgina d'animals amb taula i enllaç a Altes
 *
 * @remarks Control d'accés: el llistat és visible per als 3 rols; els
 * enllaços a altes, moviments i sortides, només per a Admin i
 * Veterinari (comprovació només visual).
 * @remarks Embolicada amb Suspense perquè useSearchParams() (llegit per
 * preseleccionar el filtre "En supressió" quan s'arriba des del
 * Dashboard amb ?filtre=supressio) ho requereix a l'App Router.
 */
export default function AnimalsPage() {
  return (
    <Suspense fallback={null}>
      <AnimalsPageContent />
    </Suspense>
  )
}

function AnimalsPageContent() {
  const { rol } = useSessio()
  const filtreSupressio = useSearchParams().get('filtre') === 'supressio'
  const potGestionar = rol === 'Admin' || rol === 'Veterinari'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold text-gray-900">Animals</h1>
        {potGestionar && (
          <Link
            href={enllacMovimentAnimals('altes')}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700
                       text-white font-medium rounded-lg min-h-[44px]"
          >
            <UserPlus size={18} aria-hidden="true" />
            Altes
          </Link>
        )}
      </div>

      <TaulaAnimals
        potGestionar={potGestionar}
        filtreInicial={filtreSupressio ? { enSupressio: true } : undefined}
      />
    </div>
  )
}
