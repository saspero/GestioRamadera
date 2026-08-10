'use client'

import { useState, useCallback, type MouseEvent, type FocusEvent } from 'react'
import { formatNumber } from '@/lib/format'

type EstatTooltip = {
  etiquetaGrup: string
  etiquetaCategoria: string
  valor: number
  color: string
  x: number
  y: number
} | null

/**
 * Hook per gestionar l'estat d'un tooltip de gràfic (posició +
 * contingut), reutilitzat pel gràfic de Resum i el de Comparativa.
 *
 * @remarks El punt de referència és el propi element de la marca
 * (`currentTarget`), no el punter — un `focus` de teclat no té
 * coordenades de ratolí (dataviz skill, interaction.md: "same
 * details on keyboard focus as on hover").
 */
export function useCostTooltip() {
  const [tooltip, setTooltip] = useState<EstatTooltip>(null)

  const mostrar = useCallback(
    (
      e: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>,
      contingut: { etiquetaGrup: string; etiquetaCategoria: string; valor: number; color: string }
    ) => {
      const contenidor = e.currentTarget.closest('[data-cost-chart-root]') as HTMLElement | null
      const rectContenidor = contenidor?.getBoundingClientRect()
      const rectMarca = e.currentTarget.getBoundingClientRect()
      if (!rectContenidor) return
      setTooltip({
        ...contingut,
        x: rectMarca.left + rectMarca.width / 2 - rectContenidor.left,
        y: rectMarca.top - rectContenidor.top,
      })
    },
    []
  )

  const amagar = useCallback(() => setTooltip(null), [])

  return { tooltip, mostrar, amagar }
}

/**
 * Renderitza el tooltip flotant. El contenidor pare ha de ser
 * `relative` i tenir l'atribut `data-cost-chart-root`.
 *
 * @remarks "Values lead, labels follow": el valor és l'element fort,
 * la categoria és secundària (dataviz skill, interaction.md).
 */
export function CostTooltip({ tooltip }: { tooltip: EstatTooltip }) {
  if (!tooltip) return null
  return (
    <div
      className="absolute z-10 -translate-x-1/2 -translate-y-full -mt-2 pointer-events-none
                 bg-gray-900 text-white text-xs rounded-md px-2.5 py-1.5 shadow-lg whitespace-nowrap"
      style={{ left: tooltip.x, top: tooltip.y }}
      role="tooltip"
    >
      <div className="flex items-center gap-1.5">
        <span
          className="inline-block w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: tooltip.color }}
          aria-hidden="true"
        />
        <span className="font-semibold">{formatNumber(tooltip.valor, 2)} €</span>
        <span className="text-gray-300">{tooltip.etiquetaCategoria}</span>
      </div>
      <div className="text-gray-400">{tooltip.etiquetaGrup}</div>
    </div>
  )
}
