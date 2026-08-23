'use client'

import Link from 'next/link'
import { Pencil, Trash2, FileSpreadsheet, FileText } from 'lucide-react'
import { DataTable, type ColumnaDataTable } from '@/components/ui/DataTable'
import { ORIGENS } from '@/lib/llistats/catalegCamps'
import type { LlistatResum } from '@/types/llistats'

type TaulaLlistatsDesatsProps = {
  llistats: LlistatResum[]
  carregant: boolean
  onEliminar: (llistat: LlistatResum) => void
  onExportar: (llistat: LlistatResum, format: 'excel' | 'pdf') => void
}

function labelOrigen(origen: string): string {
  return ORIGENS.find((o) => o.key === origen)?.label ?? origen
}

/**
 * Taula dels llistats desats del tenant (pàgina principal del mòdul
 * Llistats). Cada fila enllaça a l'editor per obrir-lo; les accions
 * d'exportació i eliminar es fan directament des d'aquí sense haver
 * d'obrir l'editor.
 */
export function TaulaLlistatsDesats({
  llistats,
  carregant,
  onEliminar,
  onExportar,
}: TaulaLlistatsDesatsProps) {
  const columnes: ColumnaDataTable<LlistatResum>[] = [
    {
      key: 'nom',
      label: 'Nom',
      cellClassName: 'font-medium text-gray-900',
      render: (l) => (
        <Link href={`/llistats/${l.id}`} className="hover:text-primary-600 hover:underline">
          {l.nom}
        </Link>
      ),
    },
    { key: 'origen', label: 'Origen', render: (l) => labelOrigen(l.origen) },
    { key: 'creatPerNom', label: 'Creat per', render: (l) => l.creatPerNom ?? '—' },
    {
      key: 'actualitzatEl',
      label: 'Última modificació',
      render: (l) => new Date(l.actualitzatEl).toLocaleDateString('ca-ES'),
    },
    {
      key: 'accions',
      label: '',
      alinea: 'right',
      render: (l) => (
        <div className="flex justify-end gap-1">
          <button
            onClick={() => onExportar(l, 'excel')}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-green-700"
            aria-label={`Exportar ${l.nom} a Excel`}
            title="Exportar a Excel"
          >
            <FileSpreadsheet size={16} />
          </button>
          <button
            onClick={() => onExportar(l, 'pdf')}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-red-700"
            aria-label={`Exportar ${l.nom} a PDF`}
            title="Exportar a PDF"
          >
            <FileText size={16} />
          </button>
          <Link
            href={`/llistats/${l.id}`}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-900"
            aria-label={`Editar ${l.nom}`}
            title="Editar"
          >
            <Pencil size={16} />
          </Link>
          <button
            onClick={() => onEliminar(l)}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-red-700"
            aria-label={`Eliminar ${l.nom}`}
            title="Eliminar"
          >
            <Trash2 size={16} />
          </button>
        </div>
      ),
    },
  ]

  return (
    <DataTable
      columnes={columnes}
      dades={llistats}
      keyExtractor={(l) => l.id}
      carregant={carregant}
      buitMissatge="Encara no has creat cap llistat."
    />
  )
}
