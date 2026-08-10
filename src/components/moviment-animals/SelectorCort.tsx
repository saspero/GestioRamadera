'use client'

import { ChevronLeft } from 'lucide-react'
import type { ZonaAmbComptador } from '@/types/infraestructura'
import type { DestiMoviment } from '@/types/moviment'

type SelectorCortProps = {
  zona: ZonaAmbComptador
  onSeleccionar: (desti: DestiMoviment) => void
  onCanviarNau: () => void
}

/**
 * Pas 2 del flux "Moviment Animals": tria de la cort dins la nau ja
 * seleccionada, o l'opció "Sense cort concreta" quan no cal precisar
 * (assigna l'animal directament a la nau).
 *
 * @remarks Cada botó mostra ja el nombre d'animals actuals de la
 * cort — permet fer-se una idea abans d'entrar-hi, útil quan
 * l'objectiu és només consultar (docs/16_modul_moviment_animals.md).
 */
export function SelectorCort({ zona, onSeleccionar, onCanviarNau }: SelectorCortProps) {
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onCanviarNau}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ChevronLeft size={16} aria-hidden="true" />
        Canviar de nau
      </button>

      <p className="text-sm text-gray-500">
        Nau: <span className="font-medium text-gray-900">{zona.nom}</span> — selecciona la cort
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {zona.corts.map((cort) => (
          <button
            key={cort.id}
            type="button"
            onClick={() =>
              onSeleccionar({
                tipus: 'cort',
                id: cort.id,
                etiqueta: cort.codiCort,
                zonaId: zona.id,
                zonaNom: zona.nom,
              })
            }
            className="bg-white border border-gray-200 rounded-lg p-4 hover:border-primary-400
                       hover:bg-primary-50 text-center min-h-[72px] flex flex-col items-center justify-center gap-1"
          >
            <span className="font-semibold text-gray-900">{cort.codiCort}</span>
            <span className="text-xs text-gray-500">{cort.nombreAnimals} animals</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() =>
            onSeleccionar({
              tipus: 'zona',
              id: zona.id,
              etiqueta: 'Tota la nau',
              zonaId: zona.id,
              zonaNom: zona.nom,
            })
          }
          className="bg-gray-50 border border-dashed border-gray-300 rounded-lg p-4 hover:border-primary-400
                     hover:bg-primary-50 text-center min-h-[72px] flex flex-col items-center justify-center gap-1"
        >
          <span className="font-semibold text-gray-700">Sense cort concreta</span>
          <span className="text-xs text-gray-500">Tota la nau</span>
        </button>
      </div>

      {zona.corts.length === 0 && (
        <p className="text-sm text-gray-400">Aquesta nau encara no té cap cort creada.</p>
      )}
    </div>
  )
}
