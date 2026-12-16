'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/queryKeys'
import type { UbicacioAmbJerarquia } from '@/types/infraestructura'
import type { DestiMoviment } from '@/types/moviment'
import { MoureEnGrup } from './MoureEnGrup'
import { OmplirCort } from './OmplirCort'
import { SelectorCort } from './SelectorCort'
import { SelectorNau } from './SelectorNau'

type MovimentsTabProps = {
  /** Animals preseleccionats: si n'hi ha, s'obre directament "En grup". */
  animalIds: number[]
  /** Admin/Veterinari: pot moure en grup i canviar de lot. */
  potMoureEnGrup: boolean
}

/**
 * Pestanya "Moviments" de Moviment Animals. "Un a un" és el flux a peu
 * de cort (Nau → Cort → Omplir), obert als 3 rols perquè mai canvia de
 * lot; "En grup" també permet canviar de lot i és només per a
 * Admin/Veterinari.
 */
export function MovimentsTab({ animalIds, potMoureEnGrup }: MovimentsTabProps) {
  const [enGrup, setEnGrup] = useState(potMoureEnGrup && animalIds.length > 0)

  const { data: ubicacions = [], isLoading } = useQuery<UbicacioAmbJerarquia[]>({
    queryKey: queryKeys.infraestructura.all,
    queryFn: () => fetch('/api/infraestructura').then((res) => res.json()).then((j) => j.ubicacions ?? []),
  })

  return (
    <div className="space-y-4">
      {potMoureEnGrup && (
        <div className="flex gap-2">
          {[false, true].map((grup) => (
            <button
              key={String(grup)}
              type="button"
              onClick={() => setEnGrup(grup)}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${enGrup === grup ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              {grup ? 'En grup' : 'Un a un'}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-gray-500">Carregant...</p>
      ) : enGrup ? (
        <MoureEnGrup animalIds={animalIds} ubicacions={ubicacions} />
      ) : (
        <UnAUn ubicacions={ubicacions} />
      )}
    </div>
  )
}

/**
 * Flux de 3 passos: triar nau, triar cort i anar-hi afegint animals.
 *
 * @remarks Només es guarda l'id de la nau: les dades es llegeixen
 * sempre de `ubicacions`, perquè els comptadors s'actualitzin després
 * de cada moviment.
 */
function UnAUn({ ubicacions }: { ubicacions: UbicacioAmbJerarquia[] }) {
  const [zonaId, setZonaId] = useState<number | null>(null)
  const [desti, setDesti] = useState<DestiMoviment | null>(null)
  const zona = ubicacions.flatMap((u) => u.zones).find((z) => z.id === zonaId)

  function canviarNau() {
    setZonaId(null)
    setDesti(null)
  }

  if (!zona) return <SelectorNau ubicacions={ubicacions} onSeleccionar={(z) => setZonaId(z.id)} />
  if (!desti) return <SelectorCort zona={zona} onSeleccionar={setDesti} onCanviarNau={canviarNau} />
  return <OmplirCort desti={desti} onCortSeguent={() => setDesti(null)} onCanviarNau={canviarNau} />
}
