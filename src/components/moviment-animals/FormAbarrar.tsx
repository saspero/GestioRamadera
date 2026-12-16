'use client'

import { useState } from 'react'
import { useRegistrarSortida } from '@/hooks/useRegistrarSortida'
import type { SeleccioAnimals } from '@/hooks/useSeleccioAnimals'
import type { AnimalActiu } from '@/types/db'
import { avui, CampSortida, numeroOBuit, PeuSortida } from './CampSortida'
import { TaulaPesos } from './TaulaPesos'

type Pesos = { pesEntradaKg?: string; pesSortidaKg?: string }

/**
 * Sortida per Abarrar (contracte de pes guanyat) d'un o més animals.
 * Pesos i preus són opcionals: es poden completar més tard des de
 * SortidesAbarrarPendents.
 *
 * @param props.seleccio - Animals seleccionats
 * @remarks El pes d'entrada és el darrer pes registrat de l'animal
 * mentre no es corregeixi (decisió confirmada amb l'usuari: "el pes
 * entrada ha d'agafar el que ja tenim registrat").
 */
export function FormAbarrar({ seleccio }: { seleccio: SeleccioAnimals }) {
  const [pesos, setPesos] = useState<Record<number, Pesos>>({})
  const [dataBaixa, setDataBaixa] = useState(avui)
  const [pesMitja, setPesMitja] = useState('')
  const [llindarKg, setLlindarKg] = useState('100')
  const [preuFins, setPreuFins] = useState('')
  const [preuMes, setPreuMes] = useState('')
  const mutacio = useRegistrarSortida('/api/animals/abarrar-massiva', () => {
    seleccio.buidar()
    setPesos({})
    setPesMitja('')
  })

  const animals = seleccio.seleccionats
  const valor = (a: AnimalActiu, clau: keyof Pesos): string =>
    pesos[a.id]?.[clau] ?? (clau === 'pesEntradaKg' && a.ultimPesKg != null ? String(a.ultimPesKg) : '')

  /** Posa el pes mitjà a tots els animals seleccionats; després encara es poden corregir un a un. */
  function aplicarPesMitja() {
    setPesos((prev) => ({
      ...prev,
      ...Object.fromEntries(animals.map((a) => [a.id, { ...prev[a.id], pesSortidaKg: pesMitja }])),
    }))
  }

  return (
    <div className="space-y-4">
      <TaulaPesos
        seleccio={seleccio}
        columnes={[
          { clau: 'pesEntradaKg', label: 'Pes entrada (kg)', placeholder: 'Opcional' },
          { clau: 'pesSortidaKg', label: 'Pes sortida (kg)', placeholder: 'Opcional' },
        ]}
        valor={valor}
        onCanvi={(id, clau, v) => setPesos((prev) => ({ ...prev, [id]: { ...prev[id], [clau]: v } }))}
      >
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <CampSortida
              label="Pes de sortida mitjà (kg)"
              valor={pesMitja}
              onChange={setPesMitja}
              placeholder="El mateix pes per a tots"
            />
          </div>
          <button
            type="button"
            onClick={aplicarPesMitja}
            disabled={!pesMitja.trim()}
            className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium
                       rounded-lg min-h-[42px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Aplicar a tots
          </button>
        </div>
        <p className="text-xs text-gray-400">
          El pes d&apos;entrada és el darrer pes registrat de cada animal; es pot corregir.
        </p>
      </TaulaPesos>

      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900">Dades de la sortida</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CampSortida label="Data de sortida *" tipus="date" valor={dataBaixa} onChange={setDataBaixa} />
          <CampSortida label="Llindar (kg)" valor={llindarKg} onChange={setLlindarKg} />
          <CampSortida
            label="Preu/kg fins llindar (€)"
            valor={preuFins}
            onChange={setPreuFins}
            placeholder="Opcional"
          />
          <CampSortida
            label="Preu/kg per sobre (€)"
            valor={preuMes}
            onChange={setPreuMes}
            placeholder="Opcional"
          />
        </div>
        <p className="text-xs text-gray-400">Els pesos i els preus es poden completar més tard.</p>
        <PeuSortida
          error={mutacio.error}
          enviant={mutacio.isPending}
          disabled={animals.length === 0 || dataBaixa === ''}
          text={`Registrar sortida (${animals.length})`}
          onEnviar={() =>
            mutacio.mutate({
              dataBaixa,
              llindarKg: numeroOBuit(llindarKg),
              preuKgFinsLlindar: numeroOBuit(preuFins),
              preuKgMesLlindar: numeroOBuit(preuMes),
              animals: animals.map((a) => ({
                animalId: a.id,
                pesEntradaKg: numeroOBuit(valor(a, 'pesEntradaKg')),
                pesSortidaKg: numeroOBuit(valor(a, 'pesSortidaKg')),
              })),
            })
          }
        />
      </div>
    </div>
  )
}
