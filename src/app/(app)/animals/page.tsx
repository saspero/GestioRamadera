'use client'

import { useState, Suspense } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { Plus, UserPlus } from 'lucide-react'
import { TaulaAnimals } from '@/components/animals/TaulaAnimals'
import { ModalAltaIndividual } from '@/components/animals/ModalAltaIndividual'

// Càrrega diferida: ModalAltaMassiva inclou la llibreria xlsx (~140 kB)
// per llegir/generar Excel, que només cal quan l'usuari obre aquest
// modal — no té sentit fer-la pagar a tothom que només mira el llistat.
const ModalAltaMassiva = dynamic(
  () => import('@/components/animals/ModalAltaMassiva').then((m) => m.ModalAltaMassiva),
  { ssr: false }
)
import { useSessio } from '@/lib/session/SessioContext'

/**
 * Pàgina del llistat d'animals actius, amb cercador, alta massiva,
 * alta individual, i selecció múltiple per moure animals a un altre lot.
 *
 * @returns Pàgina d'animals amb taula, cercador i modals d'alta i moviment
 *
 * @remarks PAGINACIÓ REAL (agost 2026): TaulaAnimals és autònoma — fa
 * la seva pròpia petició paginada a GET /api/animals?pagina=... (amb
 * cerca, filtres i ordre inclosos). Aquesta pàgina només decideix
 * quins botons d'alta es mostren; ja no gestiona cap estat del
 * llistat (abans hi vivien `cerca`/`cercaDebounced` i el useQuery del
 * llistat complet).
 * @remarks Control d'accés: el llistat és visible per als 3 rols.
 * El botó d'alta massiva només per a Admin. El d'alta individual i
 * la selecció múltiple/moviment de lot per a Admin i Veterinari.
 * Aquesta comprovació és només visual — els endpoints tornen a
 * validar el rol.
 * @remarks Embolicada amb Suspense perquè useSearchParams() (llegit
 * a AnimalsPageContent per preseleccionar el filtre "En supressió"
 * quan s'arriba des del Dashboard amb ?filtre=supressio) ho requereix
 * a l'App Router.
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
  const searchParams = useSearchParams()
  const filtreSupressio = searchParams.get('filtre') === 'supressio'
  const [modalMassivaObert, setModalMassivaObert] = useState(false)
  const [modalIndividualObert, setModalIndividualObert] = useState(false)

  const potDonarAltaIndividual = rol === 'Admin' || rol === 'Veterinari'
  const potMoure = rol === 'Admin' || rol === 'Veterinari'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold text-gray-900">Animals</h1>
        <div className="flex gap-2">
          {potDonarAltaIndividual && (
            <button
              onClick={() => setModalIndividualObert(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300
                         hover:bg-gray-50 text-gray-700 font-medium rounded-lg min-h-[44px]"
            >
              <UserPlus size={18} aria-hidden="true" />
              Alta individual
            </button>
          )}
          {rol === 'Admin' && (
            <button
              onClick={() => setModalMassivaObert(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700
                         text-white font-medium rounded-lg min-h-[44px]"
            >
              <Plus size={18} aria-hidden="true" />
              Alta massiva
            </button>
          )}
        </div>
      </div>

      <TaulaAnimals
        potMoure={potMoure}
        onAnimalsMoguts={() => {}}
        filtreInicial={filtreSupressio ? { enSupressio: true } : undefined}
      />

      {modalMassivaObert && (
        <ModalAltaMassiva
          onTancar={() => setModalMassivaObert(false)}
          onImportacioCompletada={() => setModalMassivaObert(false)}
        />
      )}

      {modalIndividualObert && (
        <ModalAltaIndividual
          onTancar={() => setModalIndividualObert(false)}
          onAltaCompletada={() => setModalIndividualObert(false)}
        />
      )}
    </div>
  )
}
