'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useQuery } from '@tanstack/react-query'
import { Plus, UserPlus } from 'lucide-react'
import { queryKeys } from '@/lib/query/queryKeys'
import { useSessio } from '@/lib/session/SessioContext'
import { SelectorNau } from '@/components/moviment-animals/SelectorNau'
import { SelectorCort } from '@/components/moviment-animals/SelectorCort'
import { OmplirCort } from '@/components/moviment-animals/OmplirCort'
import { SortidesTab } from '@/components/moviment-animals/SortidesTab'
import { ModalAltaIndividual } from '@/components/animals/ModalAltaIndividual'

// Càrrega diferida: vegeu el mateix comentari a app/(app)/animals/page.tsx
const ModalAltaMassiva = dynamic(
  () => import('@/components/animals/ModalAltaMassiva').then((m) => m.ModalAltaMassiva),
  { ssr: false }
)
import type { UbicacioAmbJerarquia, ZonaAmbComptador } from '@/types/infraestructura'
import type { DestiMoviment } from '@/types/moviment'

type Pas = 'nau' | 'cort' | 'omplir'
type Tab = 'moviments' | 'altes' | 'sortides'

/**
 * Pàgina "Moviment Animals" (agost 2026): tres pestanyes — Moviments
 * entre corts (flux original de 3 passos), Altes i Sortides.
 *
 * @returns Pàgina amb pestanyes i el contingut de la pestanya activa
 *
 * @remarks "Moviments entre corts" segueix obert als 3 rols (Admin,
 * Veterinari, Treballador) — diferent de la resta de "moure animals"
 * del mòdul Lots (Admin/Veterinari únicament) perquè aquí MAI es
 * canvia de lot, només de cort/nau. Vegeu docs/16_modul_moviment_animals.md.
 * @remarks "Altes" i "Sortides" (agost 2026) només per a Admin/Veterinari
 * — mateix gating que al mòdul Animals. "Altes" munta els mateixos
 * ModalAltaIndividual/ModalAltaMassiva del mòdul Animals: duplicació
 * d'accés, no de lògica (decisió confirmada amb l'usuari). El
 * gating d'aquesta pàgina és només visual — els endpoints tornen a
 * validar el rol igualment.
 */
export default function MovimentAnimalsPage() {
  const { rol } = useSessio()
  const potGestionarAltesSortides = rol === 'Admin' || rol === 'Veterinari'
  const [tab, setTab] = useState<Tab>('moviments')

  const TABS: { id: Tab; label: string; visible: boolean }[] = [
    { id: 'moviments', label: 'Moviments entre corts', visible: true },
    { id: 'altes', label: 'Altes', visible: potGestionarAltesSortides },
    { id: 'sortides', label: 'Sortides', visible: potGestionarAltesSortides },
  ]

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Moviment Animals</h1>

      <div className="flex gap-2 flex-wrap">
        {TABS.filter((t) => t.visible).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 rounded-lg text-sm font-medium ${tab === t.id ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'moviments' && <MovimentsEntreCorts />}
      {tab === 'altes' && potGestionarAltesSortides && <AltesTab />}
      {tab === 'sortides' && potGestionarAltesSortides && <SortidesTab />}
    </div>
  )
}

/** Pestanya "Moviments entre corts": el flux original de 3 passos (Nau→Cort→Omplir), sense canvis. */
function MovimentsEntreCorts() {
  const [pas, setPas] = useState<Pas>('nau')
  const [zona, setZona] = useState<ZonaAmbComptador | null>(null)
  const [desti, setDesti] = useState<DestiMoviment | null>(null)

  const { data: ubicacions = [], isLoading } = useQuery<UbicacioAmbJerarquia[]>({
    queryKey: queryKeys.infraestructura.all,
    queryFn: () => fetch('/api/infraestructura').then((res) => res.json()).then((j) => j.ubicacions ?? []),
  })

  function handleZonaSeleccionada(z: ZonaAmbComptador) {
    setZona(z)
    setPas('cort')
  }

  function handleDestiSeleccionat(d: DestiMoviment) {
    setDesti(d)
    setPas('omplir')
  }

  function tornarACort() {
    setDesti(null)
    setPas('cort')
  }

  function tornarANau() {
    setZona(null)
    setDesti(null)
    setPas('nau')
  }

  if (isLoading) return <p className="text-sm text-gray-500">Carregant...</p>
  if (pas === 'nau') return <SelectorNau ubicacions={ubicacions} onSeleccionar={handleZonaSeleccionada} />
  if (pas === 'cort' && zona) {
    return <SelectorCort zona={zona} onSeleccionar={handleDestiSeleccionat} onCanviarNau={tornarANau} />
  }
  if (pas === 'omplir' && desti) {
    return <OmplirCort desti={desti} onCortSeguent={tornarACort} onCanviarNau={tornarANau} />
  }
  return null
}

/** Pestanya "Altes": munta els mateixos modals d'alta individual/massiva que el mòdul Animals. */
function AltesTab() {
  const { rol } = useSessio()
  const [modalMassivaObert, setModalMassivaObert] = useState(false)
  const [modalIndividualObert, setModalIndividualObert] = useState(false)

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => setModalIndividualObert(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300
                     hover:bg-gray-50 text-gray-700 font-medium rounded-lg min-h-[44px]"
        >
          <UserPlus size={18} aria-hidden="true" />
          Alta individual
        </button>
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
