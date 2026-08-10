'use client'

import { formatNumber } from '@/lib/format'
import { CATEGORIES_COST } from '@/lib/costos/colors'
import { calcularMarquesEix } from '@/lib/costos/escala'
import { LlegendaCost } from './LlegendaCost'
import { CostTooltip, useCostTooltip } from './CostTooltip'

const ALCADA_GRAFIC = 180
const AMPLE_BARRA = 24

/** Element comparat al gràfic: un lot o un any, amb el seu desglossament de cost. */
export type ItemComparativaCost = {
  clau: string | number
  etiqueta: string
  costAdquisicio: number
  costSanitari: number
  costAlimentacio: number
  costTotal: number
}

/**
 * Gràfic de columnes apilades per comparar el cost de diversos lots o
 * anys — pestanya "Comparativa" del mòdul de Costos (Entre lots /
 * Entre anys, mateix component reutilitzat).
 *
 * @remarks Forma triada segons dataviz skill (choosing-a-form.md):
 * combina "part-to-whole" (desglossament per categoria dins de cada
 * columna) i "compare magnitude" (alçada total entre columnes) —
 * l'ús habitual d'una barra apilada per entitat.
 * @remarks Eix Y amb marques "netes" (`calcularMarquesEix`) i
 * gridlines hairline, mai number-on-every-point: només s'etiqueta el
 * total a la part superior de cada columna (el "cap"); el
 * desglossament per categoria viu a la llegenda i al tooltip.
 * @remarks Aquesta vista és el complement visual — la taula existent
 * es manté sota el gràfic com la seva "table view" (accessibilitat i
 * xifres exactes), no se substitueix.
 */
export function GraficComparativaCost({ items }: { items: ItemComparativaCost[] }) {
  const { tooltip, mostrar, amagar } = useCostTooltip()

  const maxTotal = Math.max(0, ...items.map((i) => i.costTotal))
  const { maxEix, marques } = calcularMarquesEix(maxTotal)

  return (
    <div className="relative" data-cost-chart-root>
      <div className="flex">
        <div
          className="flex flex-col justify-between text-xs text-gray-400 pr-2 text-right shrink-0"
          style={{ height: ALCADA_GRAFIC }}
        >
          {[...marques].reverse().map((m) => (
            <span key={m}>{formatNumber(m, 0)}</span>
          ))}
        </div>

        <div className="relative flex-1 min-w-0">
          <div className="absolute inset-x-0 top-0" style={{ height: ALCADA_GRAFIC }}>
            {marques.map((m) => (
              <div
                key={m}
                className="absolute left-0 right-0 border-t border-gray-100"
                style={{ bottom: `${(m / maxEix) * 100}%` }}
              />
            ))}
          </div>

          <div
            className="relative flex items-end justify-around gap-1 px-1"
            style={{ height: ALCADA_GRAFIC }}
          >
            {items.map((item) => {
              const alcadaBarra = maxEix > 0 ? (item.costTotal / maxEix) * ALCADA_GRAFIC : 0
              return (
                <div key={item.clau} className="flex flex-col items-center">
                  <span className="text-xs font-medium text-gray-700 mb-1 whitespace-nowrap">
                    {item.costTotal > 0 ? `${formatNumber(item.costTotal, 0)} €` : ''}
                  </span>
                  <div
                    className="flex flex-col gap-[2px] rounded-t-sm overflow-hidden"
                    style={{ width: AMPLE_BARRA, height: Math.max(alcadaBarra, item.costTotal > 0 ? 2 : 0) }}
                  >
                    {[...CATEGORIES_COST].reverse().map((c) => {
                      const valor =
                        c.key === 'adquisicio'
                          ? item.costAdquisicio
                          : c.key === 'sanitari'
                            ? item.costSanitari
                            : item.costAlimentacio
                      if (valor <= 0 || item.costTotal <= 0) return null
                      return (
                        <button
                          key={c.key}
                          type="button"
                          className="w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-gray-400"
                          style={{
                            height: `${(valor / item.costTotal) * 100}%`,
                            backgroundColor: c.color,
                          }}
                          onMouseEnter={(e) =>
                            mostrar(e, {
                              etiquetaGrup: item.etiqueta,
                              etiquetaCategoria: c.label,
                              valor,
                              color: c.color,
                            })
                          }
                          onMouseLeave={amagar}
                          onFocus={(e) =>
                            mostrar(e, {
                              etiquetaGrup: item.etiqueta,
                              etiquetaCategoria: c.label,
                              valor,
                              color: c.color,
                            })
                          }
                          onBlur={amagar}
                          aria-label={`${item.etiqueta} — ${c.label}: ${valor.toFixed(2)} €`}
                        />
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex">
        <div className="shrink-0" style={{ width: 32 }} />
        <div className="flex-1 flex justify-around gap-1 px-1 mt-1">
          {items.map((item) => (
            <span
              key={item.clau}
              className="text-xs text-gray-500 text-center truncate"
              style={{ maxWidth: 80 }}
              title={item.etiqueta}
            >
              {item.etiqueta}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-3">
        <LlegendaCost />
      </div>

      <CostTooltip tooltip={tooltip} />
    </div>
  )
}
