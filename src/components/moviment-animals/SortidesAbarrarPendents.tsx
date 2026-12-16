'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { formatDate } from '@/lib/format'
import { invalidarAnimals } from '@/lib/query/invalidarAnimals'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'

type SortidaAbarrarPendent = {
  animalId: number
  dib: string
  lotId: number | null
  nomLot: string | null
  dataBaixa: string
  pesEntradaKg: number | null
  pesSortidaKg: number | null
  preuKgFinsLlindar: number | null
  preuKgMesLlindar: number | null
  llindarKg: number
}

/**
 * Sortides d'Abarrar pendents de completar, agrupades per lot — cada
 * grup es pot completar d'un cop amb un preu mitjà per a tot el lot
 * (Preu/kg fins i per sobre del llindar), en lloc de fer-ho animal
 * per animal. El pes de sortida segueix sent propi de cada animal,
 * però es pot editar directament a la mateixa taula.
 */
export function SortidesAbarrarPendents() {
  const { data: sortidesPendents = [] } = useQuery<SortidaAbarrarPendent[]>({
    queryKey: queryKeys.animals.sortidesPendents,
    queryFn: () => fetch('/api/animals/sortides-pendents').then((res) => res.json()).then((j) => j.sortides ?? []),
  })

  if (sortidesPendents.length === 0) return null

  const grups = new Map<string, SortidaAbarrarPendent[]>()
  for (const s of sortidesPendents) {
    const clau = s.lotId !== null ? String(s.lotId) : 'sense-lot'
    grups.set(clau, [...(grups.get(clau) ?? []), s])
  }

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-gray-900">
        Sortides d&apos;Abarrar pendents de completar ({sortidesPendents.length})
      </h2>
      {Array.from(grups.entries()).map(([clau, sortides]) => (
        <GrupLotPendent
          // Els ids a la clau: si s'hi afegeixen sortides, el formulari es torna a crear amb totes.
          key={`${clau}-${sortides.map((s) => s.animalId).join(',')}`}
          nomLot={sortides[0].nomLot ?? 'Sense lot'}
          sortides={sortides}
        />
      ))}
    </div>
  )
}

/** Un lot amb sortides d'Abarrar pendents, amb el seu propi formulari de completar-lo d'un cop. */
function GrupLotPendent({ nomLot, sortides }: { nomLot: string; sortides: SortidaAbarrarPendent[] }) {
  const queryClient = useQueryClient()
  const [desplegat, setDesplegat] = useState(true)
  const [inclosos, setInclosos] = useState<Set<number>>(new Set(sortides.map((s) => s.animalId)))
  const [pesSortida, setPesSortida] = useState<Record<number, string>>(
    Object.fromEntries(sortides.map((s) => [s.animalId, s.pesSortidaKg != null ? String(s.pesSortidaKg) : '']))
  )
  const [llindarKg, setLlindarKg] = useState(String(Number(sortides[0].llindarKg)))
  const [preuKgFinsLlindar, setPreuKgFinsLlindar] = useState('')
  const [preuKgMesLlindar, setPreuKgMesLlindar] = useState('')

  function toggleInclos(animalId: number) {
    setInclosos((prev) => {
      const nou = new Set(prev)
      nou.has(animalId) ? nou.delete(animalId) : nou.add(animalId)
      return nou
    })
  }

  const mutacio = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/animals/abarrar-completar-massiu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preuKgFinsLlindar: preuKgFinsLlindar.trim() ? Number(preuKgFinsLlindar) : undefined,
          preuKgMesLlindar: preuKgMesLlindar.trim() ? Number(preuKgMesLlindar) : undefined,
          llindarKg: llindarKg.trim() ? Number(llindarKg) : undefined,
          animals: sortides
            .filter((s) => inclosos.has(s.animalId))
            .map((s) => ({
              animalId: s.animalId,
              pesSortidaKg: pesSortida[s.animalId]?.trim() ? Number(pesSortida[s.animalId]) : undefined,
            })),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en completar les dades')
      return json
    },
    onSuccess: () => {
      invalidarAnimals(queryClient)
      toastExit(`Dades completades per a ${nomLot}`)
      setPreuKgFinsLlindar('')
      setPreuKgMesLlindar('')
    },
    onError: (err) => toastError(err, 'Error en completar les dades'),
  })

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
      <button
        type="button"
        onClick={() => setDesplegat((prev) => !prev)}
        className="w-full flex items-center justify-between text-sm font-semibold text-gray-900"
      >
        {nomLot} ({sortides.length})
        {desplegat ? (
          <ChevronUp size={16} aria-hidden="true" />
        ) : (
          <ChevronDown size={16} aria-hidden="true" />
        )}
      </button>

      {desplegat && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="py-1.5 pr-2 w-8" />
                  <th className="py-1.5 pr-2">DIB</th>
                  <th className="py-1.5 pr-2">Sortida</th>
                  <th className="py-1.5 pr-2">Pes sortida (kg)</th>
                </tr>
              </thead>
              <tbody>
                {sortides.map((s) => (
                  <tr key={s.animalId} className="border-t border-gray-50">
                    <td className="py-1.5 pr-2">
                      <input
                        type="checkbox"
                        checked={inclosos.has(s.animalId)}
                        onChange={() => toggleInclos(s.animalId)}
                      />
                    </td>
                    <td className="py-1.5 pr-2 font-medium text-gray-900">{s.dib}</td>
                    <td className="py-1.5 pr-2 text-gray-500">{formatDate(s.dataBaixa)}</td>
                    <td className="py-1.5 pr-2">
                      <input
                        type="number"
                        step="0.01"
                        value={pesSortida[s.animalId] ?? ''}
                        onChange={(e) =>
                          setPesSortida((prev) => ({ ...prev, [s.animalId]: e.target.value }))
                        }
                        placeholder="Opcional"
                        className="w-28 px-2 py-1 border border-gray-300 rounded-md"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-gray-400">
            El preu mitjà s&apos;aplica a tots els animals marcats d&apos;aquest lot.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Llindar (kg)</label>
              <input
                type="number"
                step="0.01"
                value={llindarKg}
                onChange={(e) => setLlindarKg(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg fins llindar (€)</label>
              <input
                type="number"
                step="0.01"
                value={preuKgFinsLlindar}
                onChange={(e) => setPreuKgFinsLlindar(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg per sobre (€)</label>
              <input
                type="number"
                step="0.01"
                value={preuKgMesLlindar}
                onChange={(e) => setPreuKgMesLlindar(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
          </div>

          {mutacio.isError && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
              {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
            </p>
          )}

          <button
            type="button"
            onClick={() => mutacio.mutate()}
            disabled={inclosos.size === 0 || mutacio.isPending}
            className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium
                       rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {mutacio.isPending ? 'Desant...' : `Completar lot (${inclosos.size})`}
          </button>
        </>
      )}
    </div>
  )
}
