'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import type { Sitja, MagatzemFarratge } from '@/types/logistica'

type TaulaSitgesMagatzemsProps = {
  sitges: Sitja[]
  magatzems: MagatzemFarratge[]
  potGestionar: boolean
  onEditarSitja: (sitja: Sitja) => void
  onEditarMagatzem: (magatzem: MagatzemFarratge) => void
  onEliminarSitja: (sitja: Sitja) => void
  onEliminarMagatzem: (magatzem: MagatzemFarratge) => void
}

/**
 * Dues taules (Sitges + Magatzems) per a la pestanya "Magatzems".
 *
 * @param props.sitges - Sitges a mostrar
 * @param props.magatzems - Magatzems a mostrar
 * @param props.potGestionar - Si true, mostra els botons d'editar
 * @param props.onEditarSitja - Callback per obrir el modal d'edició d'una sitja
 * @param props.onEditarMagatzem - Callback per obrir el modal d'edició d'un magatzem
 * @returns Dues taules independents
 *
 * @remarks Model ACTUALITZAT juliol 2026 (migració
 * 14_migracio_magatzems_granja_directa.sql): la taula de magatzems
 * ara mostra "Granja" (abans "Zona") i "Tipus" ve del catàleg tancat
 * (abans text lliure).
 */
export function TaulaSitgesMagatzems({
  sitges,
  magatzems,
  potGestionar,
  onEditarSitja,
  onEditarMagatzem,
  onEliminarSitja,
  onEliminarMagatzem,
}: TaulaSitgesMagatzemsProps) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Sitges</h3>
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-2 font-medium">Nom</th>
                <th className="px-4 py-2 font-medium">Granja</th>
                <th className="px-4 py-2 font-medium">Tipus de pinso</th>
                <th className="px-4 py-2 font-medium text-right">Estoc (kg)</th>
                <th className="px-4 py-2 font-medium">Estat</th>
                {potGestionar && <th className="px-4 py-2 font-medium"></th>}
              </tr>
            </thead>
            <tbody>
              {sitges.length === 0 ? (
                <tr><td colSpan={potGestionar ? 6 : 5} className="px-4 py-6 text-center text-gray-500">Cap sitja creada.</td></tr>
              ) : (
                sitges.map((s) => (
                  <tr key={s.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-medium text-gray-900">{s.nom}</td>
                    <td className="px-4 py-2.5 text-gray-700">{s.nomUbicacio}</td>
                    <td className="px-4 py-2.5 text-gray-700">{s.nomTipusPinso ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(s.estocActualKg)}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${s.estat === 'Actiu' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {s.estat}
                      </span>
                    </td>
                    {potGestionar && (
                      <td className="px-4 py-2.5">
                        <div className="flex gap-1">
                          <button
                            onClick={() => onEditarSitja(s)}
                            className="p-1.5 rounded-lg hover:bg-gray-100"
                            aria-label={`Editar ${s.nom}`}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => onEliminarSitja(s)}
                            className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100"
                            aria-label={`Eliminar ${s.nom}`}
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
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Magatzems</h3>
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-2 font-medium">Nom</th>
                <th className="px-4 py-2 font-medium">Granja</th>
                <th className="px-4 py-2 font-medium">Tipus</th>
                <th className="px-4 py-2 font-medium text-right">Estoc (tones)</th>
                <th className="px-4 py-2 font-medium">Estat</th>
                {potGestionar && <th className="px-4 py-2 font-medium"></th>}
              </tr>
            </thead>
            <tbody>
              {magatzems.length === 0 ? (
                <tr><td colSpan={potGestionar ? 6 : 5} className="px-4 py-6 text-center text-gray-500">Cap magatzem creat.</td></tr>
              ) : (
                magatzems.map((m) => (
                  <tr key={m.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-medium text-gray-900">{m.nom}</td>
                    <td className="px-4 py-2.5 text-gray-700">{m.nomUbicacio}</td>
                    <td className="px-4 py-2.5 text-gray-700">{m.nomTipusMagatzem}</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(m.estocActualTones)}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${m.estat === 'Actiu' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {m.estat}
                      </span>
                    </td>
                    {potGestionar && (
                      <td className="px-4 py-2.5">
                        <div className="flex gap-1">
                          <button
                            onClick={() => onEditarMagatzem(m)}
                            className="p-1.5 rounded-lg hover:bg-gray-100"
                            aria-label={`Editar ${m.nom}`}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => onEliminarMagatzem(m)}
                            className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100"
                            aria-label={`Eliminar ${m.nom}`}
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
      </div>
    </div>
  )
}
