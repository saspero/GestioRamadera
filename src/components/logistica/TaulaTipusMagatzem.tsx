'use client'

import { Pencil } from 'lucide-react'
import type { TipusMagatzem } from '@/types/logistica'

type TaulaTipusMagatzemProps = {
  tipusMagatzem: TipusMagatzem[]
  carregant: boolean
  potGestionar: boolean
  onEditar: (tipus: TipusMagatzem) => void
}

/**
 * Taula del catàleg tancat de Tipus de Magatzem.
 *
 * @param props.tipusMagatzem - Tipus a mostrar
 * @param props.carregant - Indica si s'està carregant
 * @param props.potGestionar - Si true, mostra el botó d'editar
 * @param props.onEditar - Callback per obrir el modal d'edició
 * @returns Taula senzilla amb el nom de cada tipus
 */
export function TaulaTipusMagatzem({ tipusMagatzem, carregant, potGestionar, onEditar }: TaulaTipusMagatzemProps) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
            <th className="px-4 py-2 font-medium">Nom</th>
            {potGestionar && <th className="px-4 py-2 font-medium"></th>}
          </tr>
        </thead>
        <tbody>
          {carregant ? (
            <tr><td colSpan={potGestionar ? 2 : 1} className="px-4 py-6 text-center text-gray-500">Carregant...</td></tr>
          ) : tipusMagatzem.length === 0 ? (
            <tr><td colSpan={potGestionar ? 2 : 1} className="px-4 py-6 text-center text-gray-500">Cap tipus al catàleg.</td></tr>
          ) : (
            tipusMagatzem.map((t) => (
              <tr key={t.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                <td className="px-4 py-2.5 font-medium text-gray-900">{t.nom}</td>
                {potGestionar && (
                  <td className="px-4 py-2.5">
                    <button
                      onClick={() => onEditar(t)}
                      className="p-1.5 rounded-lg hover:bg-gray-100"
                      aria-label={`Editar ${t.nom}`}
                    >
                      <Pencil size={14} />
                    </button>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
