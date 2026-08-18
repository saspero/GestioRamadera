'use client'

import { ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'

export type ColumnaDataTable<T> = {
  /** Identificador únic de la columna — clau de React i valor passat a `onOrdenar`. */
  key: string
  label: React.ReactNode
  alinea?: 'right'
  /** Si true (i `onOrdenar` és present), la capçalera esdevé un botó amb icona d'ordenació. */
  ordenable?: boolean
  /**
   * Classes addicionals per a la cel·la (p. ex. `'font-medium text-gray-900'`
   * per a la columna principal). Per defecte `'text-gray-700'`.
   */
  cellClassName?: string
  render: (fila: T) => React.ReactNode
}

export type OrdreDataTable = { columna: string; direccio: 'asc' | 'desc' }

type ColumnaInicial<T> = {
  /** Contingut de la capçalera d'aquesta columna (p. ex. checkbox "seleccionar tots"). */
  capçalera: React.ReactNode
  render: (fila: T) => React.ReactNode
}

type DataTableProps<T> = {
  columnes: ColumnaDataTable<T>[]
  dades: T[]
  keyExtractor: (fila: T) => string | number
  carregant?: boolean
  buitMissatge?: string
  cercaActiva?: boolean
  /** Missatge quan no hi ha resultats PER una cerca activa (`cercaActiva`), en lloc de `buitMissatge`. */
  buitCercaMissatge?: string
  onFilaClick?: (fila: T) => void
  ordre?: OrdreDataTable | null
  onOrdenar?: (columna: string) => void
  /**
   * Columna extra al principi, sense entrar al càlcul de `colSpan` amb
   * la resta — pensada per a checkboxes de selecció múltiple (p. ex.
   * TaulaAnimals). Els clics dins d'aquesta columna no propaguen a
   * `onFilaClick`.
   */
  columnaInicial?: ColumnaInicial<T>
}

/**
 * Taula genèrica reutilitzable: esquelet (contenidor, capçalera,
 * estat de càrrega, estat buit, files) + ordenació de columnes
 * opcional. Cada columna decideix el seu propi contingut via
 * `render` — la mateixa flexibilitat que abans (badges, botons,
 * barres de progrés...), però sense repetir l'esquelet a cada taula.
 *
 * @remarks Extret l'agost 2026 arran de ~20 taules que reimplementaven
 * aquest mateix esquelet a mà (docs — informe d'arquitectura). NOMÉS
 * cobreix l'estructura visual; la paginació (real o client) i els
 * filtres es queden a cada taula que la fa servir.
 * @remarks NO gestiona selecció múltiple genèricament — només ofereix
 * el forat (`columnaInicial`) perquè la taula que ho necessiti (p. ex.
 * checkboxes) hi encaixi el seu propi contingut i capçalera.
 */
export function DataTable<T>({
  columnes,
  dades,
  keyExtractor,
  carregant = false,
  buitMissatge = 'Cap registre.',
  cercaActiva = false,
  buitCercaMissatge,
  onFilaClick,
  ordre,
  onOrdenar,
  columnaInicial,
}: DataTableProps<T>) {
  const totalColumnes = columnes.length + (columnaInicial ? 1 : 0)
  const missatgeBuit = cercaActiva && buitCercaMissatge ? buitCercaMissatge : buitMissatge

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
            {columnaInicial && <th className="px-4 py-2 w-8">{columnaInicial.capçalera}</th>}
            {columnes.map((c) => (
              <th
                key={c.key}
                className={`px-4 py-2 font-medium ${c.alinea === 'right' ? 'text-right' : ''}`}
              >
                {c.ordenable && onOrdenar ? (
                  <button
                    onClick={() => onOrdenar(c.key)}
                    className={`inline-flex items-center gap-1 hover:text-gray-900 ${
                      c.alinea === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    {c.label}
                    <IconaOrdre activa={ordre?.columna === c.key} direccio={ordre?.direccio} />
                  </button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {carregant ? (
            <tr>
              <td colSpan={totalColumnes} className="px-4 py-6 text-center text-gray-500">
                Carregant...
              </td>
            </tr>
          ) : dades.length === 0 ? (
            <tr>
              <td colSpan={totalColumnes} className="px-4 py-6 text-center text-gray-500">
                {missatgeBuit}
              </td>
            </tr>
          ) : (
            dades.map((fila) => (
              <tr
                key={keyExtractor(fila)}
                className={`border-b border-gray-50 last:border-0 hover:bg-gray-50 ${
                  onFilaClick ? 'cursor-pointer' : ''
                }`}
                onClick={onFilaClick ? () => onFilaClick(fila) : undefined}
              >
                {columnaInicial && (
                  <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                    {columnaInicial.render(fila)}
                  </td>
                )}
                {columnes.map((c) => (
                  <td
                    key={c.key}
                    className={`px-4 py-2.5 ${c.alinea === 'right' ? 'text-right' : ''} ${
                      c.cellClassName ?? 'text-gray-700'
                    }`}
                  >
                    {c.render(fila)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function IconaOrdre({ activa, direccio }: { activa?: boolean; direccio?: 'asc' | 'desc' }) {
  if (!activa) return <ArrowUpDown size={12} className="text-gray-300" />
  return direccio === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
}
