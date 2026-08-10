import { CATEGORIES_COST } from '@/lib/costos/colors'

/**
 * Llegenda de les tres categories de cost (Adquisició/Sanitari/
 * Alimentació), compartida pels gràfics de Resum i Comparativa.
 *
 * @remarks Sempre present quan hi ha ≥2 sèries en un gràfic — és el
 * canal d'identitat fiable, no s'ha de confiar només en el color
 * (dataviz skill, marks-and-anatomy.md).
 */
export function LlegendaCost() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {CATEGORIES_COST.map((c) => (
        <div key={c.key} className="flex items-center gap-1.5 text-xs text-gray-600">
          <span
            className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: c.color }}
            aria-hidden="true"
          />
          {c.label}
        </div>
      ))}
    </div>
  )
}
