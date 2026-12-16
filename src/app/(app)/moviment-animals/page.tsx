'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AltesTab } from '@/components/moviment-animals/AltesTab'
import { MovimentsTab } from '@/components/moviment-animals/MovimentsTab'
import { SortidesTab } from '@/components/moviment-animals/SortidesTab'
import { llegirMovimentAnimals, type TabMoviment } from '@/lib/navigation/movimentAnimals'
import { useSessio } from '@/lib/session/SessioContext'

const TABS: { id: TabMoviment; label: string }[] = [
  { id: 'altes', label: 'Altes' },
  { id: 'moviments', label: 'Moviments' },
  { id: 'sortides', label: 'Sortides' },
]

/**
 * Pàgina "Moviment Animals": l'únic lloc on els animals entren (Altes),
 * canvien de lloc (Moviments) o marxen de la granja (Sortides).
 *
 * @remarks Les altres pantalles no tenen formularis propis: hi enllacen
 * amb `enllacMovimentAnimals`, que obre la pestanya amb els animals ja
 * seleccionats (docs/16_modul_moviment_animals.md).
 * @remarks Control d'accés: el Treballador només hi veu Moviments "un a
 * un", que mai canvia de lot. El gating és només visual — els endpoints
 * tornen a validar el rol.
 * @remarks Suspense: useSearchParams() ho requereix a l'App Router.
 */
export default function MovimentAnimalsPage() {
  return (
    <Suspense fallback={null}>
      <MovimentAnimalsContingut />
    </Suspense>
  )
}

function MovimentAnimalsContingut() {
  const { rol } = useSessio()
  const potGestionar = rol === 'Admin' || rol === 'Veterinari'
  const searchParams = useSearchParams()
  const [{ tab, animalIds }, setVista] = useState(() => llegirMovimentAnimals(searchParams))

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Moviment Animals</h1>

      {potGestionar && (
        <div className="flex gap-1 border-b border-gray-200">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setVista({ tab: t.id, animalIds: [] })}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === t.id ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {potGestionar && tab === 'altes' ? (
        <AltesTab potAltaMassiva={rol === 'Admin'} />
      ) : potGestionar && tab === 'sortides' ? (
        <SortidesTab animalIds={animalIds} />
      ) : (
        <MovimentsTab animalIds={animalIds} potMoureEnGrup={potGestionar} />
      )}
    </div>
  )
}
