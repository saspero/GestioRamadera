import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'
import type { AnimalEnSupressioBlock } from '@/types/dashboard'

const LIMIT_VISIBLE = 5

/**
 * Llista d'animals actualment en període de supressió (bloqueig
 * comercial actiu per tractament veterinari).
 *
 * @param props.dades - Array d'animals en supressió
 * @returns Llista amb els animals, o missatge si no n'hi ha cap
 *
 * @remarks Control d'accés: visible per Admin i Veterinari, filtrat
 * prèviament al backend (àmbit sanitari).
 * @remarks Només es mostren els primers 5; si n'hi ha més, el títol
 * esdevé un enllaç cap al llistat d'Animals amb el filtre "En
 * supressió" ja aplicat (?filtre=supressio).
 */
export function AnimalsEnSupressioList({ dades }: { dades: AnimalEnSupressioBlock[] }) {
  const visibles = dades.slice(0, LIMIT_VISIBLE)
  const hiHaMes = dades.length > LIMIT_VISIBLE

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      {hiHaMes ? (
        <Link
          href="/animals?filtre=supressio"
          className="font-semibold text-gray-900 mb-3 flex items-center gap-2 hover:text-primary-700 hover:underline w-fit"
        >
          <ShieldAlert size={18} aria-hidden="true" />
          Animals en període de supressió
        </Link>
      ) : (
        <h2 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <ShieldAlert size={18} aria-hidden="true" />
          Animals en període de supressió
        </h2>
      )}
      {dades.length === 0 ? (
        <p className="text-sm text-gray-500">Cap animal amb bloqueig comercial actiu.</p>
      ) : (
        <ul className="space-y-2">
          {visibles.map((a) => (
            <li key={a.animalId} className="flex items-center justify-between text-sm">
              <span className="text-gray-700">
                <strong>{a.dib}</strong> — {a.nomMedicament}
              </span>
              <span className="text-amber-700 font-medium">
                {a.diesRestants} {a.diesRestants === 1 ? 'dia' : 'dies'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
