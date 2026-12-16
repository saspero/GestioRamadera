'use client'

import { useState } from 'react'
import { useSeleccioAnimals } from '@/hooks/useSeleccioAnimals'
import { FormAbarrar } from './FormAbarrar'
import { FormMort } from './FormMort'
import { FormVenda } from './FormVenda'
import { SelectorAnimals } from './SelectorAnimals'
import { SortidesAbarrarPendents } from './SortidesAbarrarPendents'

/** Mateixos noms que a l'Arxiu i que `motiu_baixa_enum` a la BD. */
const TIPUS = ['Venda', 'Abarrar', 'Mort'] as const

/**
 * Pestanya "Sortides" de Moviment Animals, l'únic lloc on es registra
 * que un animal deixa la granja.
 *
 * @param props.animalIds - Animals preseleccionats (arribant des d'Animals)
 *
 * @remarks La selecció es conserva en canviar de tipus de sortida.
 * @remarks Visible només per a Admin/Veterinari — gating fet al pare.
 */
export function SortidesTab({ animalIds }: { animalIds: number[] }) {
  const [tipus, setTipus] = useState<(typeof TIPUS)[number]>('Venda')
  const seleccio = useSeleccioAnimals(animalIds)

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {TIPUS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTipus(t)}
            className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${tipus === t ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            {t}
          </button>
        ))}
      </div>

      <SelectorAnimals seleccio={seleccio} nomesDib={tipus === 'Mort'} />

      {tipus === 'Venda' && <FormVenda seleccio={seleccio} />}
      {tipus === 'Abarrar' && <FormAbarrar seleccio={seleccio} />}
      {tipus === 'Mort' && <FormMort seleccio={seleccio} />}

      <SortidesAbarrarPendents />
    </div>
  )
}
