'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import { DataTable, type ColumnaDataTable } from '@/components/ui/DataTable'
import type { EstocMagatzemComplet, EstatAlerta } from '@/types/logistica'

type TaulaEstocProps = {
  estoc: EstocMagatzemComplet[]
  carregant: boolean
  /** Admin i Treballador: poden editar i eliminar sitges i magatzems. */
  potEditar: boolean
  /** Només Admin: pot deshabilitar o tornar a activar. */
  potCanviarEstat: boolean
  onEditar: (item: EstocMagatzemComplet) => void
  onEliminar: (item: EstocMagatzemComplet) => void
  onCanviarEstat: (item: EstocMagatzemComplet) => void
}

const COLORS_ALERTA: Record<EstatAlerta, string> = {
  Normal: 'bg-gray-100 text-gray-600',
  Baix: 'bg-amber-100 text-amber-700',
  Esgotat: 'bg-red-100 text-red-700',
}

function BarraOcupacio({ item }: { item: EstocMagatzemComplet }) {
  if (!item.capacitat || item.capacitat <= 0) return <>—</>
  const percentatge = Math.min(100, Math.round((item.estocActual / item.capacitat) * 100))
  const color = percentatge >= 80 ? 'bg-green-500' : percentatge >= 30 ? 'bg-amber-500' : 'bg-red-500'
  return (
    <div className="flex items-center gap-2 w-32">
      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${percentatge}%` }} />
      </div>
      <span className="text-xs text-gray-500">{percentatge}%</span>
    </div>
  )
}

/**
 * Taula única de la pestanya Estoc: cada sitja i cada magatzem amb el
 * seu estoc, l'ocupació, l'alerta i les accions (editar, eliminar,
 * deshabilitar).
 *
 * @remarks Fase 6 del replantejament (desembre 2026): substitueix les
 * antigues pestanyes "Control d'Estoc" i "Magatzems", que mostraven
 * els mateixos espais en dues taules diferents.
 */
export function TaulaEstoc({
  estoc,
  carregant,
  potEditar,
  potCanviarEstat,
  onEditar,
  onEliminar,
  onCanviarEstat,
}: TaulaEstocProps) {
  const columnes: ColumnaDataTable<EstocMagatzemComplet>[] = [
    {
      key: 'nom',
      label: 'Nom',
      cellClassName: 'font-medium text-gray-900',
      render: (item) => (
        <>
          {item.nom}
          <span className="block text-xs font-normal text-gray-500">
            {item.tipus === 'sitja' ? 'Sitja' : 'Magatzem'}
          </span>
        </>
      ),
    },
    { key: 'producte', label: 'Producte', render: (item) => item.tipusProducte ?? '—' },
    {
      key: 'estoc',
      label: 'Estoc',
      render: (item) => (
        <>
          {formatNumber(item.estocActual)} {item.unitat}
          {item.capacitat !== null && (
            <span className="text-gray-400"> / {formatNumber(item.capacitat)}</span>
          )}
        </>
      ),
    },
    { key: 'ocupacio', label: 'Ocupació', render: (item) => <BarraOcupacio item={item} /> },
    {
      key: 'alerta',
      label: (
        <span
          className="cursor-help border-b border-dotted border-gray-400"
          title="Normal: estoc per sobre del mínim. Baix: estoc igual o per sota del mínim configurat. Esgotat: estoc a 0."
        >
          Alerta
        </span>
      ),
      render: (item) =>
        item.estat === 'Deshabilitat' ? (
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-200 text-gray-600">
            Deshabilitat
          </span>
        ) : (
          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${COLORS_ALERTA[item.estatAlerta]}`}>
            {item.estatAlerta}
          </span>
        ),
    },
  ]

  if (potEditar || potCanviarEstat) {
    columnes.push({
      key: 'accions',
      label: '',
      render: (item) => (
        <div className="flex items-center justify-end gap-1">
          {potCanviarEstat && (
            <button
              onClick={() => onCanviarEstat(item)}
              className={`text-xs px-2.5 py-1.5 font-medium rounded-lg ${
                item.estat === 'Actiu'
                  ? 'bg-red-100 hover:bg-red-200 text-red-700'
                  : 'bg-green-100 hover:bg-green-200 text-green-700'
              }`}
            >
              {item.estat === 'Actiu' ? 'Deshabilitar' : 'Activar'}
            </button>
          )}
          {potEditar && (
            <>
              <button
                onClick={() => onEditar(item)}
                className="p-1.5 rounded-lg hover:bg-gray-100"
                aria-label={`Editar ${item.nom}`}
              >
                <Pencil size={14} />
              </button>
              <button
                onClick={() => onEliminar(item)}
                className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100"
                aria-label={`Eliminar ${item.nom}`}
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      ),
    })
  }

  return (
    <DataTable
      columnes={columnes}
      dades={estoc}
      keyExtractor={(item) => `${item.tipus}-${item.id}`}
      carregant={carregant}
      buitMissatge="Encara no hi ha cap sitja ni magatzem. Crea'n un amb els botons de dalt."
    />
  )
}
