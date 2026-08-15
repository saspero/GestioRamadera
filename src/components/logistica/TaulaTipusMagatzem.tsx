'use client'

import { Pencil, Trash2 } from 'lucide-react'
import type { CategoriaCostMagatzem, TipusMagatzem } from '@/types/logistica'

type TaulaTipusMagatzemProps = {
  tipusMagatzem: TipusMagatzem[]
  carregant: boolean
  potGestionar: boolean
  onEditar: (tipus: TipusMagatzem) => void
  onEliminar: (tipus: TipusMagatzem) => void
}

const COLORS_CATEGORIA: Record<CategoriaCostMagatzem, string> = {
  Farratge: 'bg-amber-100 text-amber-700',
  Llet: 'bg-blue-100 text-blue-700',
  Cap: 'bg-gray-100 text-gray-500',
}
const ETIQUETES_CATEGORIA: Record<CategoriaCostMagatzem, string> = {
  Farratge: 'Farratge',
  Llet: 'Llet',
  Cap: 'No és alimentació',
}

/**
 * Taula del catàleg tancat de Tipus de Magatzem.
 *
 * @param props.tipusMagatzem - Tipus a mostrar
 * @param props.carregant - Indica si s'està carregant
 * @param props.potGestionar - Si true, mostra els botons d'editar/eliminar
 * @param props.onEditar - Callback per obrir el modal d'edició
 * @param props.onEliminar - Callback per eliminar un tipus del catàleg
 * @returns Taula senzilla amb el nom de cada tipus
 */
export function TaulaTipusMagatzem({ tipusMagatzem, carregant, potGestionar, onEditar, onEliminar }: TaulaTipusMagatzemProps) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
            <th className="px-4 py-2 font-medium">Nom</th>
            <th className="px-4 py-2 font-medium">Categoria de cost</th>
            {potGestionar && <th className="px-4 py-2 font-medium"></th>}
          </tr>
        </thead>
        <tbody>
          {carregant ? (
            <tr><td colSpan={potGestionar ? 3 : 2} className="px-4 py-6 text-center text-gray-500">Carregant...</td></tr>
          ) : tipusMagatzem.length === 0 ? (
            <tr><td colSpan={potGestionar ? 3 : 2} className="px-4 py-6 text-center text-gray-500">Cap tipus al catàleg.</td></tr>
          ) : (
            tipusMagatzem.map((t) => (
              <tr key={t.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                <td className="px-4 py-2.5 font-medium text-gray-900">{t.nom}</td>
                <td className="px-4 py-2.5">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${COLORS_CATEGORIA[t.categoriaCost]}`}>
                    {ETIQUETES_CATEGORIA[t.categoriaCost]}
                  </span>
                </td>
                {potGestionar && (
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1">
                      <button
                        onClick={() => onEditar(t)}
                        className="p-1.5 rounded-lg hover:bg-gray-100"
                        aria-label={`Editar ${t.nom}`}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => onEliminar(t)}
                        className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100"
                        aria-label={`Eliminar ${t.nom}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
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
