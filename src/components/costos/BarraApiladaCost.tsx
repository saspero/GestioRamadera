'use client'

import { CATEGORIES_COST } from '@/lib/costos/colors'
import { LlegendaCost } from './LlegendaCost'
import { CostTooltip, useCostTooltip } from './CostTooltip'

type BarraApiladaCostProps = {
  etiquetaGrup: string
  costAdquisicio: number
  costSanitari: number
  costAlimentacio: number
}

/**
 * Barra apilada horitzontal única: desglossament part-a-tot del cost
 * (Adquisició/Sanitari/Alimentació) d'un sol element — pestanya
 * "Resum" del mòdul de Costos.
 *
 * @remarks Forma triada segons dataviz skill (choosing-a-form.md):
 * "Part-to-whole → stacked bar", color categòric. Amb un sol element
 * no cal escala/eix — la barra sempre representa el 100% del cost
 * total, així que els amples es calculen com a percentatge directe.
 * @remarks Gap de 2px entre segments (color de superfície) en lloc
 * d'una vora — el mecanisme de separació que demana la skill
 * (marks-and-anatomy.md), no una línia dibuixada.
 */
export function BarraApiladaCost({
  etiquetaGrup,
  costAdquisicio,
  costSanitari,
  costAlimentacio,
}: BarraApiladaCostProps) {
  const { tooltip, mostrar, amagar } = useCostTooltip()
  const valors: Record<string, number> = {
    adquisicio: costAdquisicio,
    sanitari: costSanitari,
    alimentacio: costAlimentacio,
  }
  const total = costAdquisicio + costSanitari + costAlimentacio

  return (
    <div className="relative space-y-2" data-cost-chart-root>
      {total <= 0 ? (
        <div className="h-6 w-full rounded-md bg-gray-100 flex items-center justify-center">
          <span className="text-xs text-gray-400">Sense dades de cost en aquest període</span>
        </div>
      ) : (
        <div className="flex h-6 w-full gap-[2px] rounded-md overflow-hidden">
          {CATEGORIES_COST.map((c) => {
            const valor = valors[c.key]
            if (valor <= 0) return null
            return (
              <button
                key={c.key}
                type="button"
                className="h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-gray-400"
                style={{ width: `${(valor / total) * 100}%`, backgroundColor: c.color }}
                onMouseEnter={(e) =>
                  mostrar(e, { etiquetaGrup, etiquetaCategoria: c.label, valor, color: c.color })
                }
                onMouseLeave={amagar}
                onFocus={(e) =>
                  mostrar(e, { etiquetaGrup, etiquetaCategoria: c.label, valor, color: c.color })
                }
                onBlur={amagar}
                aria-label={`${c.label}: ${valor.toFixed(2)} €`}
              />
            )
          })}
        </div>
      )}
      <LlegendaCost />
      <CostTooltip tooltip={tooltip} />
    </div>
  )
}
