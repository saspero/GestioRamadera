'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import { DataTable, type ColumnaDataTable } from '@/components/ui/DataTable'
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

function badgeEstat(estat: 'Actiu' | 'Deshabilitat') {
  return (
    <span
      className={`px-2 py-0.5 rounded-full text-xs font-medium ${estat === 'Actiu' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}
    >
      {estat}
    </span>
  )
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
  const columnesSitges: ColumnaDataTable<Sitja>[] = [
    { key: 'nom', label: 'Nom', cellClassName: 'font-medium text-gray-900', render: (s) => s.nom },
    { key: 'granja', label: 'Granja', render: (s) => s.nomUbicacio },
    { key: 'tipus', label: 'Tipus de pinso', render: (s) => s.nomTipusPinso ?? '—' },
    { key: 'estoc', label: 'Estoc (kg)', alinea: 'right', render: (s) => formatNumber(s.estocActualKg) },
    { key: 'estat', label: 'Estat', render: (s) => badgeEstat(s.estat) },
    ...(potGestionar
      ? [
          {
            key: 'accions',
            label: '',
            render: (s: Sitja) => (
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
            ),
          } satisfies ColumnaDataTable<Sitja>,
        ]
      : []),
  ]

  const columnesMagatzems: ColumnaDataTable<MagatzemFarratge>[] = [
    { key: 'nom', label: 'Nom', cellClassName: 'font-medium text-gray-900', render: (m) => m.nom },
    { key: 'granja', label: 'Granja', render: (m) => m.nomUbicacio },
    { key: 'tipus', label: 'Tipus', render: (m) => m.nomTipusMagatzem },
    { key: 'estoc', label: 'Estoc (tones)', alinea: 'right', render: (m) => formatNumber(m.estocActualTones) },
    { key: 'estat', label: 'Estat', render: (m) => badgeEstat(m.estat) },
    ...(potGestionar
      ? [
          {
            key: 'accions',
            label: '',
            render: (m: MagatzemFarratge) => (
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
            ),
          } satisfies ColumnaDataTable<MagatzemFarratge>,
        ]
      : []),
  ]

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Sitges</h3>
        <DataTable
          columnes={columnesSitges}
          dades={sitges}
          keyExtractor={(s) => s.id}
          buitMissatge="Cap sitja creada."
        />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Magatzems</h3>
        <DataTable
          columnes={columnesMagatzems}
          dades={magatzems}
          keyExtractor={(m) => m.id}
          buitMissatge="Cap magatzem creat."
        />
      </div>
    </div>
  )
}
