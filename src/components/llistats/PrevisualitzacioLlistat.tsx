'use client'

import { DataTable, type ColumnaDataTable } from '@/components/ui/DataTable'
import { PaginacioControls } from '@/components/ui/PaginacioControls'
import type { DefinicioCampLlistat, ResultatLlistat } from '@/types/llistats'

type FilaPrevisualitzacio = ResultatLlistat['files'][number] & { __idx: number }

type PrevisualitzacioLlistatProps = {
  columnes: string[]
  cataleg: DefinicioCampLlistat[]
  resultat: ResultatLlistat | undefined
  carregant: boolean
  pagina: number
  midaPagina: number
  onCanviarPagina: (pagina: number) => void
}

/**
 * Previsualització en viu del llistat que s'està construint: mateix
 * `DataTable`/`PaginacioControls` que la resta de l'app, així que
 * l'usuari veu exactament com quedarà abans de desar o exportar —
 * mai "a cegues".
 */
export function PrevisualitzacioLlistat({
  columnes,
  cataleg,
  resultat,
  carregant,
  pagina,
  midaPagina,
  onCanviarPagina,
}: PrevisualitzacioLlistatProps) {
  const labelPerClau = new Map(cataleg.map((c) => [c.key, c.label]))
  const dades: FilaPrevisualitzacio[] = (resultat?.files ?? []).map((f, i) => ({ ...f, __idx: i }))
  const totalPagines = resultat ? Math.max(1, Math.ceil(resultat.total / midaPagina)) : 1

  const columnesTaula: ColumnaDataTable<FilaPrevisualitzacio>[] = columnes.map((clau) => ({
    key: clau,
    label: labelPerClau.get(clau) ?? clau,
    render: (fila) => formatarValor(fila[clau]),
  }))

  if (columnes.length === 0) {
    return (
      <p className="text-sm text-gray-400 border border-dashed border-gray-200 rounded-lg py-8 text-center">
        Selecciona almenys una columna per veure la previsualització.
      </p>
    )
  }

  return (
    <div>
      <DataTable
        columnes={columnesTaula}
        dades={dades}
        keyExtractor={(f) => f.__idx}
        carregant={carregant}
        buitMissatge="Cap resultat amb els filtres actuals."
      />
      <PaginacioControls
        paginaActual={pagina}
        totalPagines={totalPagines}
        totalFiles={resultat?.total ?? 0}
        onAnterior={() => onCanviarPagina(Math.max(1, pagina - 1))}
        onSeguent={() => onCanviarPagina(Math.min(totalPagines, pagina + 1))}
      />
    </div>
  )
}

function formatarValor(valor: string | number | boolean | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  return String(valor)
}
