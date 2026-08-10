'use client'

import { Warehouse } from 'lucide-react'
import type { UbicacioAmbJerarquia, ZonaAmbComptador } from '@/types/infraestructura'

type SelectorNauProps = {
  ubicacions: UbicacioAmbJerarquia[]
  onSeleccionar: (zona: ZonaAmbComptador) => void
}

/**
 * Pas 1 del flux "Moviment Animals": tria de la nau (zona de tipus
 * NAU_ANIMALS) on es vol treballar.
 *
 * @remarks Botons grans (mínim 64px d'alçada), pensats per tocar amb
 * el dit a peu de granja, no per a ratolí.
 * @remarks El nom de la granja només es mostra si el tenant en té
 * més d'una — amb una sola granja seria soroll repetit a cada botó.
 */
export function SelectorNau({ ubicacions, onSeleccionar }: SelectorNauProps) {
  const mostrarGranja = ubicacions.length > 1
  const naus = ubicacions.flatMap((u) =>
    u.zones.filter((z) => z.tipusZona === 'NAU_ANIMALS').map((z) => ({ zona: z, nomUbicacio: u.nom }))
  )

  if (naus.length === 0) {
    return (
      <div className="text-center py-10 text-gray-500">
        Encara no hi ha cap nau d&apos;animals donada d&apos;alta. Crea-la des de Granja / Corts.
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-500">Selecciona la nau on vols treballar</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {naus.map(({ zona, nomUbicacio }) => (
          <button
            key={zona.id}
            type="button"
            onClick={() => onSeleccionar(zona)}
            className="flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-4
                       hover:border-primary-400 hover:bg-primary-50 text-left min-h-[64px]"
          >
            <Warehouse size={28} className="text-primary-600 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 truncate">{zona.nom}</p>
              <p className="text-xs text-gray-500">
                {mostrarGranja ? `${nomUbicacio} · ` : ''}
                {zona.nombreAnimals} animals · {zona.corts.length} corts
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
