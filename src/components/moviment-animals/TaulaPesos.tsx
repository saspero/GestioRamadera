'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import type { SeleccioAnimals } from '@/hooks/useSeleccioAnimals'
import type { AnimalActiu } from '@/types/db'

type TaulaPesosProps<C extends string> = {
  seleccio: SeleccioAnimals
  columnes: { clau: C; label: string; placeholder?: string }[]
  valor: (animal: AnimalActiu, clau: C) => string
  onCanvi: (animalId: number, clau: C, valor: string) => void
  /** Contingut addicional sobre la taula (per exemple, un pes per a tots). */
  children?: React.ReactNode
}

/** Animals seleccionats, amb els pesos editables de cadascun i un botó per treure'ls. */
export function TaulaPesos<C extends string>({ seleccio, columnes, valor, onCanvi, children }: TaulaPesosProps<C>) {
  const [desplegat, setDesplegat] = useState(true)
  if (seleccio.seleccionats.length === 0) return null
  const Icona = desplegat ? ChevronUp : ChevronDown

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
      <button
        type="button"
        onClick={() => setDesplegat((prev) => !prev)}
        className="w-full flex items-center justify-between text-sm font-semibold text-gray-900"
      >
        Animals seleccionats ({seleccio.seleccionats.length})
        <Icona size={16} aria-hidden="true" />
      </button>

      {desplegat && (
        <>
          {children}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="py-1.5 pr-2">DIB</th>
                  {columnes.map((c) => (
                    <th key={c.clau} className="py-1.5 pr-2">{c.label}</th>
                  ))}
                  <th className="py-1.5 w-8" />
                </tr>
              </thead>
              <tbody>
                {seleccio.seleccionats.map((animal) => (
                  <tr key={animal.id} className="border-t border-gray-50">
                    <td className="py-1.5 pr-2 font-medium text-gray-900">{animal.dib}</td>
                    {columnes.map((c) => (
                      <td key={c.clau} className="py-1.5 pr-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`${c.label} de ${animal.dib}`}
                          value={valor(animal, c.clau)}
                          onChange={(e) => onCanvi(animal.id, c.clau, e.target.value)}
                          placeholder={c.placeholder}
                          className="w-24 px-2 py-1 border border-gray-300 rounded-md"
                        />
                      </td>
                    ))}
                    <td className="py-1.5">
                      <button
                        type="button"
                        onClick={() => seleccio.treure(animal.id)}
                        className="text-gray-400 hover:text-red-600"
                        aria-label={`Treure ${animal.dib}`}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
