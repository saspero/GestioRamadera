'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { LotResum } from '@/types/lots'

type ModalEditarLotProps = {
  lot: LotResum
  onTancar: () => void
  onDesat: () => void
}

/**
 * Modal d'edició d'un lot: nom, i opcionalment pes mitjà (kg) i cost
 * per animal (€), aplicats a tots els animals actius d'aquest lot.
 *
 * @param props.lot - Lot a editar (el nom actual precompleta el camp)
 * @param props.onTancar - Callback per tancar sense desar
 * @param props.onDesat - Callback en confirmar amb èxit
 * @returns Modal amb el formulari d'edició
 *
 * @remarks Pes mitjà (agost 2026): es desa com un nou pesatge
 * (`registre_pes`) per a cada animal actiu del lot — no sobreescriu
 * l'historial de pesos. Cost per animal: SOBREESCRIU
 * `animals.preu_compra` de cada animal actiu del lot (mateix criteri
 * que l'alta massiva) — a diferència del pes, és un valor únic per
 * animal.
 * @remarks Data d'entrada (agost 2026): SOBREESCRIU
 * `distribucio_animals.data_entrada` de la distribució vigent de cada
 * animal actiu del lot — mateix camp que s'informa a l'alta massiva,
 * per corregir-lo a posteriori. Deixar-lo buit el manté sense canvis.
 * @remarks Control d'accés: només es munta des de la pàgina de Lots
 * quan rol === 'Admin' || 'Veterinari'.
 */
export function ModalEditarLot({ lot, onTancar, onDesat }: ModalEditarLotProps) {
  const queryClient = useQueryClient()
  const [nomLot, setNomLot] = useState(lot.nomLot)
  const [pesMigKg, setPesMigKg] = useState('')
  const [preuPerAnimal, setPreuPerAnimal] = useState('')
  const [dataEntrada, setDataEntrada] = useState('')

  const mutacio = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/lots/${lot.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomLot: nomLot.trim(),
          pesMigKg: pesMigKg.trim() ? Number(pesMigKg) : undefined,
          preuPerAnimal: preuPerAnimal.trim() ? Number(preuPerAnimal) : undefined,
          dataEntrada: dataEntrada || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en desar el lot')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.lots.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.all })
      toastExit('Lot actualitzat correctament')
      onDesat()
    },
    onError: (err) => toastError(err, 'Error en desar el lot'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar="Desar"
      enviant={mutacio.isPending}
      disabled={!nomLot.trim()}
    />
  )

  return (
    <Modal titol={`Editar lot "${lot.nomLot}"`} onTancar={onTancar} mida="sm" peu={peu}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (nomLot.trim()) mutacio.mutate()
        }}
        className="space-y-4"
      >
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nom del lot *</label>
          <input
            type="text"
            value={nomLot}
            onChange={(e) => setNomLot(e.target.value)}
            required
            autoFocus
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Pes mitjà (kg)
            <span className="font-normal text-gray-400"> (opcional — es desa com a nou pesatge de cada animal del lot)</span>
          </label>
          <input
            type="number"
            step="0.1"
            min="0"
            value={pesMigKg}
            onChange={(e) => setPesMigKg(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Cost per animal (€)
            <span className="font-normal text-gray-400"> (opcional — es té en compte al mòdul de Costos)</span>
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={preuPerAnimal}
            onChange={(e) => setPreuPerAnimal(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
          <p className="text-xs text-gray-400 mt-1">
            S&apos;aplica als {lot.nombreAnimals} animals actius del lot i sobreescriu el preu de compra que ja tinguessin.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Data d&apos;entrada
            <span className="font-normal text-gray-400"> (opcional — deixa-la buida per no canviar-la)</span>
          </label>
          <input
            type="date"
            value={dataEntrada}
            onChange={(e) => setDataEntrada(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
          <p className="text-xs text-gray-400 mt-1">
            S&apos;aplica als {lot.nombreAnimals} animals actius del lot (data d&apos;entrada de la seva distribució vigent).
          </p>
        </div>

        {mutacio.isError && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
            {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
          </p>
        )}
      </form>
    </Modal>
  )
}
