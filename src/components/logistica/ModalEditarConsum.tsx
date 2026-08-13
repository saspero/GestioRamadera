'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { ConsumHistorial } from '@/types/logistica'

type ModalEditarConsumProps = {
  consum: ConsumHistorial
  onTancar: () => void
  onDesat: () => void
}

/**
 * Modal per editar la data i la quantitat d'un consum ja registrat,
 * en cas d'error.
 *
 * @remarks NOMÉS data/quantitat/unitat són editables — l'origen i el
 * destí no canvien (per canviar-los, eliminar el consum i tornar-lo a
 * crear). L'estoc de l'origen es reajusta al servidor amb la
 * diferència entre la quantitat antiga i la nova, i `cost_total` es
 * recalcula amb el preu mitjà ACTUAL de l'origen.
 * @remarks Control d'accés: només es munta des de pantalles ja
 * protegides per a Admin/Treballador.
 */
export function ModalEditarConsum({ consum, onTancar, onDesat }: ModalEditarConsumProps) {
  const queryClient = useQueryClient()
  const [data, setData] = useState(consum.data.slice(0, 10))
  const [quantitat, setQuantitat] = useState(String(consum.quantitat))
  const [unitat, setUnitat] = useState(consum.unitat)

  const potConfirmar = data.trim() !== '' && quantitat.trim() !== '' && Number(quantitat) > 0

  const mutacio = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/logistica/consum/${consum.tipusOrigen}/${consum.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data,
          quantitat: Number(quantitat),
          unitat: consum.tipusOrigen === 'magatzem' ? unitat : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en editar el consum')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistica', 'historial'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.sitges })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      toastExit('Consum actualitzat')
      onDesat()
    },
    onError: (err) => toastError(err, 'Error en editar el consum'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar="Desar"
      enviant={mutacio.isPending}
      disabled={!potConfirmar}
    />
  )

  return (
    <Modal titol={`Editar consum — ${consum.nomOrigen}`} onTancar={onTancar} peu={peu}>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Data *</label>
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Quantitat *</label>
            <input
              type="number"
              step="0.01"
              value={quantitat}
              onChange={(e) => setQuantitat(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
          {consum.tipusOrigen === 'magatzem' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Unitat</label>
              <select
                value={unitat}
                onChange={(e) => setUnitat(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                disabled={mutacio.isPending}
              >
                <option value="kg">kg</option>
                <option value="Tones">Tones</option>
                <option value="Unitats">Unitats</option>
              </select>
            </div>
          )}
        </div>

        <p className="text-xs text-gray-400">
          L&apos;estoc de {consum.nomOrigen} es reajusta amb la diferència entre la quantitat antiga i la nova.
        </p>

        {mutacio.isError && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
            {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
          </p>
        )}
      </div>
    </Modal>
  )
}
