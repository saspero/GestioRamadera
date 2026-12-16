'use client'

import { useState } from 'react'
import { useRegistrarSortida } from '@/hooks/useRegistrarSortida'
import type { SeleccioAnimals } from '@/hooks/useSeleccioAnimals'
import { avui, CampSortida, numeroOBuit, PeuSortida } from './CampSortida'
import { TaulaPesos } from './TaulaPesos'

type Pesos = { pesViuKg?: string; pesCanalKg?: string }

/**
 * Sortida per Venda d'un o més animals: data, preu i comprador comuns, i
 * pes propi de cada animal.
 *
 * @param props.seleccio - Animals seleccionats
 * @remarks Si algun animal està en supressió o té bloqueig de moviment,
 * l'endpoint rebutja tot el grup (409) i se'n mostra el motiu.
 */
export function FormVenda({ seleccio }: { seleccio: SeleccioAnimals }) {
  const [pesos, setPesos] = useState<Record<number, Pesos>>({})
  const [dataBaixa, setDataBaixa] = useState(avui)
  const [preuKg, setPreuKg] = useState('')
  const [costTransport, setCostTransport] = useState('')
  const [comprador, setComprador] = useState('')
  const mutacio = useRegistrarSortida('/api/animals/baixa-massiva', () => {
    seleccio.buidar()
    setPesos({})
  })

  const animals = seleccio.seleccionats
  const potEnviar =
    animals.length > 0 &&
    dataBaixa !== '' &&
    Number(preuKg) > 0 &&
    animals.every((a) => Number(pesos[a.id]?.pesViuKg) > 0)

  return (
    <div className="space-y-4">
      <TaulaPesos
        seleccio={seleccio}
        columnes={[
          { clau: 'pesViuKg', label: 'Pes viu (kg) *' },
          { clau: 'pesCanalKg', label: 'Pes canal (kg)', placeholder: 'Opcional' },
        ]}
        valor={(a, clau) => pesos[a.id]?.[clau] ?? ''}
        onCanvi={(id, clau, v) => setPesos((prev) => ({ ...prev, [id]: { ...prev[id], [clau]: v } }))}
      />

      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900">Dades de la venda</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CampSortida label="Data de sortida *" tipus="date" valor={dataBaixa} onChange={setDataBaixa} />
          <CampSortida label="Preu per kg (€) *" valor={preuKg} onChange={setPreuKg} />
          <CampSortida
            label="Comprador / Escorxador"
            tipus="text"
            valor={comprador}
            onChange={setComprador}
            placeholder="Opcional"
          />
          <CampSortida
            label="Cost de transport (€)"
            valor={costTransport}
            onChange={setCostTransport}
            placeholder="Opcional"
          />
        </div>
        <PeuSortida
          error={mutacio.error}
          enviant={mutacio.isPending}
          disabled={!potEnviar}
          text={`Registrar venda (${animals.length})`}
          onEnviar={() =>
            mutacio.mutate({
              dataBaixa,
              preuKg: Number(preuKg),
              costTransport: numeroOBuit(costTransport),
              compradorEscorxador: comprador.trim() || undefined,
              animals: animals.map((a) => ({
                animalId: a.id,
                pesViuKg: Number(pesos[a.id]?.pesViuKg),
                pesCanalKg: numeroOBuit(pesos[a.id]?.pesCanalKg),
              })),
            })
          }
        />
      </div>
    </div>
  )
}
