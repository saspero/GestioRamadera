'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { queryKeys } from '@/lib/query/queryKeys'
import type { SeleccioAnimals } from '@/hooks/useSeleccioAnimals'
import type { FiltresAnimals } from '@/types/animals-extra'

type Mode = 'lot' | 'granja' | 'nau' | 'dib'

const MODES: { id: Mode; label: string }[] = [
  { id: 'lot', label: 'Per lot' },
  { id: 'granja', label: 'Per granja' },
  { id: 'nau', label: 'Per nau' },
  { id: 'dib', label: 'Per DIB' },
]

type SelectorAnimalsProps = {
  seleccio: SeleccioAnimals
  /** Només permet buscar pel DIB, animal a animal (morts). */
  nomesDib?: boolean
}

/**
 * Afegeix animals a la selecció: tot un lot, una granja o una nau, o un
 * a un pel DIB. Les opcions es poden combinar.
 *
 * @param props.seleccio - Selecció compartida (useSeleccioAnimals)
 * @param props.nomesDib - Si true, només mostra el cercador de DIB
 */
export function SelectorAnimals({ seleccio, nomesDib = false }: SelectorAnimalsProps) {
  const [modeTriat, setModeTriat] = useState<Mode>('lot')
  const [cerca, setCerca] = useState('')
  const mode = nomesDib ? 'dib' : modeTriat

  const { data: filtres = { ubicacions: [], zones: [], corts: [], lots: [] } } = useQuery<FiltresAnimals>({
    queryKey: queryKeys.animals.filtres,
    queryFn: () => fetch('/api/animals/filtres').then((res) => res.json()),
  })

  const grups = {
    lot: { text: 'Selecciona un lot', opcions: filtres.lots, camp: 'lotId' },
    granja: { text: 'Selecciona una granja', opcions: filtres.ubicacions, camp: 'ubicacioId' },
    nau: { text: 'Selecciona una nau', opcions: filtres.zones, camp: 'zonaId' },
  } as const
  const grup = mode === 'dib' ? null : grups[mode]

  const jaTriats = new Set(seleccio.seleccionats.map((a) => a.id))
  const terme = cerca.trim().toLowerCase()
  const resultats = terme
    ? seleccio.animals.filter((a) => !jaTriats.has(a.id) && a.dib.toLowerCase().includes(terme)).slice(0, 8)
    : []

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
      <h2 className="text-sm font-semibold text-gray-900">Seleccionar animals</h2>

      {!nomesDib && (
        <div className="flex gap-2 flex-wrap">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModeTriat(m.id)}
              className={`px-3 py-2 rounded-lg text-sm font-medium ${mode === m.id ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      {grup ? (
        // Sempre torna a la primera opció: cada tria AFEGEIX el grup a la selecció.
        <select
          value=""
          aria-label={grup.text}
          onChange={(e) => {
            const id = Number(e.target.value)
            seleccio.afegir(seleccio.animals.filter((a) => a[grup.camp] === id).map((a) => a.id))
          }}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
        >
          <option value="">{grup.text} per afegir-ne els animals</option>
          {grup.opcions.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nom} ({seleccio.animals.filter((a) => a[grup.camp] === o.id).length})
            </option>
          ))}
        </select>
      ) : (
        <>
          <CercadorRapid valor={cerca} onChange={setCerca} placeholder="Cerca pel DIB per afegir-lo..." />
          {resultats.length > 0 && (
            <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 overflow-hidden">
              {resultats.map((animal) => (
                <button
                  key={animal.id}
                  type="button"
                  onClick={() => {
                    seleccio.afegir([animal.id])
                    setCerca('')
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-gray-50"
                >
                  <span className="font-medium text-gray-900">{animal.dib}</span>
                  <span className="text-xs text-gray-500">
                    {animal.codiCort ?? animal.nomZona ?? 'Sense assignar'}
                  </span>
                </button>
              ))}
            </div>
          )}
          {terme && resultats.length === 0 && (
            <p className="text-sm text-gray-400">Cap animal per afegir amb aquest DIB.</p>
          )}
        </>
      )}
    </div>
  )
}
