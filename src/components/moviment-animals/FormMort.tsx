'use client'

import { useState } from 'react'
import { useRegistrarSortida } from '@/hooks/useRegistrarSortida'
import type { SeleccioAnimals } from '@/hooks/useSeleccioAnimals'
import { avui, CampSortida, PeuSortida } from './CampSortida'

const ALTRA = 'Altra'
const CAUSES = [
  'Malaltia respiratòria',
  'Malaltia digestiva',
  'Accident',
  'Part complicat',
  'Causa desconeguda',
  ALTRA,
]

/**
 * Sortida per Mort, sempre d'un animal a la vegada: les morts es
 * registren a mesura que es detecten (decisió confirmada amb l'usuari).
 *
 * @param props.seleccio - Animals seleccionats; si n'hi ha més d'un, cal triar de quin es tracta
 */
export function FormMort({ seleccio }: { seleccio: SeleccioAnimals }) {
  const [triatId, setTriatId] = useState<number | null>(null)
  const [dataBaixa, setDataBaixa] = useState(avui)
  const [causa, setCausa] = useState('')
  const [causaAltra, setCausaAltra] = useState('')
  const [codi, setCodi] = useState('')

  const { seleccionats } = seleccio
  const animal =
    seleccionats.length === 1 ? seleccionats[0] : seleccionats.find((a) => a.id === triatId)

  const mutacio = useRegistrarSortida(`/api/animals/${animal?.id}/baixa`, () => {
    if (animal) seleccio.treure(animal.id)
    setCausa('')
    setCausaAltra('')
    setCodi('')
  })

  if (seleccionats.length === 0) return null

  const causaMort = causa === ALTRA ? causaAltra.trim() : causa

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
      {seleccionats.length > 1 && (
        <div className="space-y-2">
          <p className="text-sm text-gray-500">Les morts es registren d&apos;una en una. Quin animal és?</p>
          <div className="flex gap-2 flex-wrap">
            {seleccionats.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setTriatId(a.id)}
                className={`px-3 py-2 rounded-lg text-sm font-medium ${animal?.id === a.id ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              >
                {a.dib}
              </button>
            ))}
          </div>
        </div>
      )}

      {animal && (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-900">Mort de l&apos;animal {animal.dib}</h2>
            <button
              type="button"
              onClick={() => seleccio.treure(animal.id)}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              Treure
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <CampSortida label="Data de sortida *" tipus="date" valor={dataBaixa} onChange={setDataBaixa} />
            <label className="block text-sm font-medium text-gray-700">
              Causa de la mort *
              <select
                value={causa}
                onChange={(e) => setCausa(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-base font-normal"
              >
                <option value="">Selecciona una causa</option>
                {CAUSES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            {causa === ALTRA && (
              <CampSortida label="Quina causa? *" tipus="text" valor={causaAltra} onChange={setCausaAltra} />
            )}
            <CampSortida label="Codi de recollida de cadàvers *" tipus="text" valor={codi} onChange={setCodi} />
          </div>
          <p className="text-xs text-gray-400">
            El codi és necessari per a tràmits d&apos;assegurança i DARP.
          </p>
          <PeuSortida
            error={mutacio.error}
            enviant={mutacio.isPending}
            disabled={dataBaixa === '' || causaMort === '' || codi.trim() === ''}
            text="Registrar mort"
            onEnviar={() =>
              mutacio.mutate({ motiu: 'Mort', dataBaixa, causaMort, codiRecollidaCadavers: codi.trim() })
            }
          />
        </>
      )}
    </div>
  )
}
