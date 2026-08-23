'use client'

import { ArrowUp, ArrowDown, X } from 'lucide-react'
import type { DefinicioCampLlistat } from '@/types/llistats'

type SelectorColumnesProps = {
  cataleg: DefinicioCampLlistat[]
  seleccionades: string[]
  onCanviar: (columnes: string[]) => void
}

/**
 * Pas 2 del constructor: selector de columnes en dues zones ben
 * diferenciades — catàleg disponible (esquerra, agrupat per temàtica)
 * i columnes triades (dreta, en l'ordre real de sortida). L'usuari
 * sempre veu clarament què sortirà i en quin ordre, en lloc d'una
 * llista plana de checkboxes on l'ordre de sortida quedaria implícit
 * i difícil de controlar.
 */
export function SelectorColumnes({ cataleg, seleccionades, onCanviar }: SelectorColumnesProps) {
  const grups = agruparPerGrup(cataleg)
  const labelPerClau = new Map(cataleg.map((c) => [c.key, c.label]))

  function alternar(clau: string) {
    if (seleccionades.includes(clau)) {
      onCanviar(seleccionades.filter((c) => c !== clau))
    } else {
      onCanviar([...seleccionades, clau])
    }
  }

  function moure(index: number, delta: -1 | 1) {
    const desti = index + delta
    if (desti < 0 || desti >= seleccionades.length) return
    const noves = [...seleccionades]
    ;[noves[index], noves[desti]] = [noves[desti], noves[index]]
    onCanviar(noves)
  }

  function eliminar(clau: string) {
    onCanviar(seleccionades.filter((c) => c !== clau))
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <h4 className="text-sm font-medium text-gray-700 mb-2">Camps disponibles</h4>
        <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-80 overflow-y-auto">
          {Object.entries(grups).map(([grup, camps]) => (
            <details key={grup} open className="p-3">
              <summary className="text-sm font-medium text-gray-600 cursor-pointer select-none">
                {grup}
              </summary>
              <div className="mt-2 space-y-1.5">
                {camps.map((c) => (
                  <label key={c.key} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={seleccionades.includes(c.key)}
                      onChange={() => alternar(c.key)}
                    />
                    {c.label}
                  </label>
                ))}
              </div>
            </details>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-medium text-gray-700 mb-2">
          Columnes seleccionades ({seleccionades.length})
        </h4>
        <div className="border border-gray-200 rounded-lg max-h-80 overflow-y-auto">
          {seleccionades.length === 0 ? (
            <p className="text-sm text-gray-400 p-4 text-center">
              Marca camps de l&apos;esquerra per afegir-los aquí.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {seleccionades.map((clau, index) => (
                <li key={clau} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700">
                  <span className="flex-1">{labelPerClau.get(clau) ?? clau}</span>
                  <button
                    type="button"
                    onClick={() => moure(index, -1)}
                    disabled={index === 0}
                    className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label="Moure amunt"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moure(index, 1)}
                    disabled={index === seleccionades.length - 1}
                    className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label="Moure avall"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => eliminar(clau)}
                    className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-red-600"
                    aria-label="Eliminar columna"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function agruparPerGrup(cataleg: DefinicioCampLlistat[]): Record<string, DefinicioCampLlistat[]> {
  const grups: Record<string, DefinicioCampLlistat[]> = {}
  for (const camp of cataleg) {
    ;(grups[camp.grup] ??= []).push(camp)
  }
  return grups
}
