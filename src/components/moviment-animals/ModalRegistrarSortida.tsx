'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'

type ModalRegistrarSortidaProps = {
  animalId: number
  animalDib: string
  onTancar: () => void
  onCompletat: () => void
}

/**
 * Modal per registrar una Baixa (mort) individual, DIB a DIB, des de
 * Moviment Animals. Escorxador i Abarrar (creació massiva i
 * completar dades pendents) es fan des de SortidaMassivaForm /
 * SortidesAbarrarPendents (SortidesTab.tsx), no des d'aquest modal.
 *
 * @remarks Reutilitza el mateix endpoint POST /api/animals/[id]/baixa
 * que ModalBaixa (mòdul Animals) — "duplicar accés, no lògica",
 * decisió confirmada amb l'usuari.
 */
export function ModalRegistrarSortida({
  animalId,
  animalDib,
  onTancar,
  onCompletat,
}: ModalRegistrarSortidaProps) {
  const queryClient = useQueryClient()

  const [dataBaixa, setDataBaixa] = useState(new Date().toISOString().slice(0, 10))
  const [causaMort, setCausaMort] = useState('')
  const [codiRecollidaCadavers, setCodiRecollidaCadavers] = useState('')

  const potConfirmar = causaMort.trim() !== '' && codiRecollidaCadavers.trim() !== ''

  const mutacio = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/animals/${animalId}/baixa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          motiu: 'Mort' as const,
          dataBaixa,
          causaMort,
          codiRecollidaCadavers,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en registrar la sortida')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.fitxa(animalId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.lots.all })
      toastExit(`Sortida registrada per a ${animalDib}`)
      onCompletat()
    },
    onError: (err) => toastError(err, 'Error en registrar la sortida'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar="Registrar sortida"
      textEnviant="Registrant..."
      enviant={mutacio.isPending}
      disabled={!potConfirmar}
      variant="perill"
    />
  )

  return (
    <Modal titol={`Donar de baixa — ${animalDib}`} onTancar={onTancar} peu={peu}>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Data de sortida *</label>
          <input
            type="date"
            value={dataBaixa}
            onChange={(e) => setDataBaixa(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Causa de la mort *</label>
          <select
            value={causaMort}
            onChange={(e) => setCausaMort(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          >
            <option value="">Selecciona una causa</option>
            <option value="Malaltia respiratòria">Malaltia respiratòria</option>
            <option value="Malaltia digestiva">Malaltia digestiva</option>
            <option value="Accident">Accident</option>
            <option value="Part complicat">Part complicat</option>
            <option value="Causa desconeguda">Causa desconeguda</option>
            <option value="Altra">Altra (especificar)</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Codi de recollida de cadàvers *
          </label>
          <input
            type="text"
            value={codiRecollidaCadavers}
            onChange={(e) => setCodiRecollidaCadavers(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
          <p className="text-xs text-gray-400 mt-1">
            Necessari per a tràmits d&apos;assegurança i DARP.
          </p>
        </div>

        {mutacio.isError && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
            {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
          </p>
        )}
      </div>
    </Modal>
  )
}
