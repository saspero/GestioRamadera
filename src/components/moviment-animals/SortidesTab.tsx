'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRightLeft } from 'lucide-react'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { ModalRegistrarSortida } from '@/components/moviment-animals/ModalRegistrarSortida'
import { queryKeys } from '@/lib/query/queryKeys'
import type { AnimalActiu } from '@/types/db'

type SortidaAbarrarPendent = {
  animalId: number
  dib: string
  dataBaixa: string
  pesEntradaKg: number | null
  pesSortidaKg: number | null
  preuKgFinsLlindar: number | null
  preuKgMesLlindar: number | null
  llindarKg: number
}

/**
 * Pestanya "Sortides" de Moviment Animals: cerca un animal per DIB i
 * registra la seva sortida (Baixa/Escorxador/Abarrar), i llista les
 * sortides d'Abarrar pendents de completar (pes de sortida i/o preus
 * encara no informats).
 *
 * @remarks Visible només per a Admin/Veterinari — gating fet al pare
 * (src/app/(app)/moviment-animals/page.tsx), com ja fa el mòdul Animals.
 * @remarks Reutilitza el mateix endpoint que la baixa individual del
 * mòdul Animals (POST /api/animals/[id]/baixa) via ModalRegistrarSortida
 * — duplicació d'accés, no de lògica (decisió confirmada amb l'usuari).
 */
export function SortidesTab() {
  const [cerca, setCerca] = useState('')
  const [animalSeleccionat, setAnimalSeleccionat] = useState<AnimalActiu | null>(null)
  const [sortidaACompletar, setSortidaACompletar] = useState<SortidaAbarrarPendent | null>(null)

  const { data: animals = [] } = useQuery<AnimalActiu[]>({
    queryKey: queryKeys.animals.llistat(''),
    queryFn: () => fetch('/api/animals').then((res) => res.json()).then((j) => j.animals ?? []),
  })

  const { data: sortidesPendents = [] } = useQuery<SortidaAbarrarPendent[]>({
    queryKey: queryKeys.animals.sortidesPendents,
    queryFn: () => fetch('/api/animals/sortides-pendents').then((res) => res.json()).then((j) => j.sortides ?? []),
  })

  const cercaNormalitzada = cerca.trim().toLowerCase()
  const resultats =
    cercaNormalitzada.length > 0
      ? animals.filter((a) => a.dib.toLowerCase().includes(cercaNormalitzada)).slice(0, 8)
      : []

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900">Registrar una sortida</h2>
        <CercadorRapid valor={cerca} onChange={setCerca} placeholder="Cerca l'animal pel DIB..." />

        {resultats.length > 0 && (
          <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 overflow-hidden">
            {resultats.map((animal) => (
              <button
                key={animal.id}
                type="button"
                onClick={() => {
                  setAnimalSeleccionat(animal)
                  setCerca('')
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-gray-50"
              >
                <div>
                  <p className="font-medium text-gray-900">{animal.dib}</p>
                  <p className="text-xs text-gray-500">{animal.codiCort ?? animal.nomZona ?? 'Sense assignar'}</p>
                </div>
                <ArrowRightLeft size={16} className="text-gray-300" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}

        {cercaNormalitzada.length > 0 && resultats.length === 0 && (
          <p className="text-sm text-gray-400">Cap animal trobat amb aquest DIB.</p>
        )}
      </div>

      {sortidesPendents.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-900 mb-2">
            Sortides d&apos;Abarrar pendents de completar ({sortidesPendents.length})
          </h2>
          <ul className="divide-y divide-gray-100">
            {sortidesPendents.map((s) => (
              <li key={s.animalId} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <p className="font-medium text-gray-900">{s.dib}</p>
                  <p className="text-xs text-gray-500">Sortida: {s.dataBaixa}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSortidaACompletar(s)}
                  className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                >
                  Completar dades
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {animalSeleccionat && (
        <ModalRegistrarSortida
          animalId={animalSeleccionat.id}
          animalDib={animalSeleccionat.dib}
          onTancar={() => setAnimalSeleccionat(null)}
          onCompletat={() => setAnimalSeleccionat(null)}
        />
      )}

      {sortidaACompletar && (
        <ModalRegistrarSortida
          animalId={sortidaACompletar.animalId}
          animalDib={sortidaACompletar.dib}
          onTancar={() => setSortidaACompletar(null)}
          onCompletat={() => setSortidaACompletar(null)}
          dadesExistents={{
            pesEntradaKg: sortidaACompletar.pesEntradaKg,
            pesSortidaKg: sortidaACompletar.pesSortidaKg,
            preuKgFinsLlindar: sortidaACompletar.preuKgFinsLlindar,
            preuKgMesLlindar: sortidaACompletar.preuKgMesLlindar,
            llindarKg: sortidaACompletar.llindarKg,
          }}
        />
      )}
    </div>
  )
}
