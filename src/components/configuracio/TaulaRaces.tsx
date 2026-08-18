'use client'

import { Trash2 } from 'lucide-react'
import { DataTable, type ColumnaDataTable } from '@/components/ui/DataTable'
import type { RacaCataleg } from '@/types/configuracio'

type TaulaRacesProps = {
  races: RacaCataleg[]
  carregant: boolean
  onEliminar: (raca: RacaCataleg) => void
}

/**
 * Taula del catàleg de races: globals (protegides, sense botó
 * d'eliminar) i pròpies del tenant (eliminables).
 *
 * @param props.races - Races a mostrar (globals + pròpies)
 * @param props.carregant - Indica si s'està carregant
 * @param props.onEliminar - Callback per eliminar una raça personalitzada
 * @returns Taula amb nom i origen (Global/Personalitzada)
 */
export function TaulaRaces({ races, carregant, onEliminar }: TaulaRacesProps) {
  const columnes: ColumnaDataTable<RacaCataleg>[] = [
    {
      key: 'nomRaca',
      label: 'Nom',
      cellClassName: 'font-medium text-gray-900',
      render: (r) => r.nomRaca,
    },
    {
      key: 'origen',
      label: 'Origen',
      render: (r) => (
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${r.esGlobal ? 'bg-gray-100 text-gray-600' : 'bg-blue-100 text-blue-700'}`}
        >
          {r.esGlobal ? 'Global' : 'Personalitzada'}
        </span>
      ),
    },
    {
      key: 'accions',
      label: '',
      render: (r) =>
        !r.esGlobal && (
          <button
            onClick={() => onEliminar(r)}
            className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100"
            aria-label={`Eliminar ${r.nomRaca}`}
          >
            <Trash2 size={14} />
          </button>
        ),
    },
  ]

  return (
    <DataTable
      columnes={columnes}
      dades={races}
      keyExtractor={(r) => r.id}
      carregant={carregant}
      buitMissatge="Cap raça al catàleg."
    />
  )
}
