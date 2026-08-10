'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/queryKeys'
import { SelectorNau } from '@/components/moviment-animals/SelectorNau'
import { SelectorCort } from '@/components/moviment-animals/SelectorCort'
import { OmplirCort } from '@/components/moviment-animals/OmplirCort'
import type { UbicacioAmbJerarquia, ZonaAmbComptador } from '@/types/infraestructura'
import type { DestiMoviment } from '@/types/moviment'

type Pas = 'nau' | 'cort' | 'omplir'

/**
 * Pàgina "Moviment Animals" (agost 2026): flux de 3 passos pensat
 * per a ús ràpid a peu de granja — triar nau, triar cort, i anar
 * afegint animals per DIB un a un (cada afegit es mou a l'instant).
 *
 * @returns Pàgina amb el pas actual del flux
 *
 * @remarks Obert als 3 rols (Admin, Veterinari, Treballador) —
 * diferent de la resta de "moure animals" del mòdul Lots
 * (Admin/Veterinari únicament) perquè aquí MAI es canvia de lot,
 * només de cort/nau. Vegeu docs/16_modul_moviment_animals.md.
 * @remarks En tornar de "cort" a "cort" (botó "Cort següent" dins
 * d'OmplirCort), es manté la nau seleccionada — decisió confirmada
 * amb l'usuari: sempre torna al selector de corts perquè l'usuari
 * triï manualment la següent, no la proposa automàticament.
 */
export default function MovimentAnimalsPage() {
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

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Moviment Animals</h1>

      {isLoading ? (
        <p className="text-sm text-gray-500">Carregant...</p>
      ) : pas === 'nau' ? (
        <SelectorNau ubicacions={ubicacions} onSeleccionar={handleZonaSeleccionada} />
      ) : pas === 'cort' && zona ? (
        <SelectorCort zona={zona} onSeleccionar={handleDestiSeleccionat} onCanviarNau={tornarANau} />
      ) : pas === 'omplir' && desti ? (
        <OmplirCort desti={desti} onCortSeguent={tornarACort} onCanviarNau={tornarANau} />
      ) : null}
    </div>
  )
}
