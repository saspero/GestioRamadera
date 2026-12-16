'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { FileSpreadsheet, UserPlus } from 'lucide-react'
import { ModalAltaIndividual } from '@/components/animals/ModalAltaIndividual'

// Càrrega diferida: ModalAltaMassiva inclou la llibreria xlsx (~140 kB),
// que només cal quan s'obre aquest modal.
const ModalAltaMassiva = dynamic(
  () => import('@/components/animals/ModalAltaMassiva').then((m) => m.ModalAltaMassiva),
  { ssr: false }
)

type AltesTabProps = {
  /** Només Admin: importar animals des d'un Excel. */
  potAltaMassiva: boolean
}

/**
 * Pestanya "Altes" de Moviment Animals, l'únic lloc on es donen d'alta
 * animals: un a un o important un Excel.
 *
 * @remarks Visible només per a Admin/Veterinari — gating fet al pare.
 */
export function AltesTab({ potAltaMassiva }: AltesTabProps) {
  const [modal, setModal] = useState<'individual' | 'massiva' | null>(null)
  const tancar = () => setModal(null)

  const opcions = [
    {
      id: 'individual' as const,
      icona: UserPlus,
      titol: 'Alta individual',
      text: 'Un animal, amb un formulari.',
      visible: true,
    },
    {
      id: 'massiva' as const,
      icona: FileSpreadsheet,
      titol: 'Alta massiva',
      text: 'Molts animals alhora, des d\'un Excel.',
      visible: potAltaMassiva,
    },
  ]

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {opcions
          .filter((o) => o.visible)
          .map(({ id, icona: Icona, titol, text }) => (
            <button
              key={id}
              type="button"
              onClick={() => setModal(id)}
              className="flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-4
                         hover:border-primary-400 hover:bg-primary-50 text-left min-h-[64px]"
            >
              <Icona size={28} className="text-primary-600 shrink-0" aria-hidden="true" />
              <span>
                <span className="block font-semibold text-gray-900">{titol}</span>
                <span className="block text-xs text-gray-500">{text}</span>
              </span>
            </button>
          ))}
      </div>

      {modal === 'massiva' && <ModalAltaMassiva onTancar={tancar} onImportacioCompletada={tancar} />}
      {modal === 'individual' && <ModalAltaIndividual onTancar={tancar} onAltaCompletada={tancar} />}
    </>
  )
}
