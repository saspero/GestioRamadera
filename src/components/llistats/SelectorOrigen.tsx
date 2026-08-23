'use client'

import type { DefinicioOrigenLlistat, OrigenLlistat } from '@/types/llistats'

type SelectorOrigenProps = {
  origens: DefinicioOrigenLlistat[]
  seleccionat: OrigenLlistat | null
  onSeleccionar: (origen: OrigenLlistat) => void
}

/**
 * Pas 1 del constructor: tria de l'entitat base del llistat ("una
 * fila = un X"). Targetes en lloc d'un desplegable perquè la
 * descripció de cada origen sigui visible d'un cop d'ull — la
 * decisió més important de tot el constructor mereix ser la més
 * visible.
 */
export function SelectorOrigen({ origens, seleccionat, onSeleccionar }: SelectorOrigenProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {origens.map((o) => {
        const actiu = o.key === seleccionat
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onSeleccionar(o.key)}
            className={`text-left rounded-lg border p-4 transition-colors ${
              actiu
                ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600'
                : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
            }`}
          >
            <p className={`font-medium ${actiu ? 'text-primary-700' : 'text-gray-900'}`}>{o.label}</p>
            <p className="text-sm text-gray-500 mt-0.5">{o.descripcio}</p>
          </button>
        )
      })}
    </div>
  )
}
