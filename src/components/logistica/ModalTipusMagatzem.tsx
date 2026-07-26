'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { TipusMagatzem } from '@/types/logistica'

type ModalTipusMagatzemProps = {
  tipusExistent?: TipusMagatzem
  onTancar: () => void
  onSalvat: () => void
}

/**
 * Modal de creació/edició d'un tipus de magatzem (catàleg tancat:
 * Palla, Alfals, Llet en pols...).
 *
 * @param props.tipusExistent - Si es passa, actua en mode edició
 * @param props.onTancar - Callback per tancar sense desar
 * @param props.onSalvat - Callback en confirmar amb èxit
 * @returns Modal amb un únic camp de nom
 *
 * @remarks Nou juliol 2026 — substitueix el camp de text lliure
 * "tipus_farratge" d'un magatzem.
 * @remarks Control d'accés: només es munta des de pantalles ja
 * protegides per a Admin/Treballador.
 */
export function ModalTipusMagatzem({ tipusExistent, onTancar, onSalvat }: ModalTipusMagatzemProps) {
  const queryClient = useQueryClient()
  const [nom, setNom] = useState(tipusExistent?.nom ?? '')

  const mutacio = useMutation({
    mutationFn: async () => {
      const url = tipusExistent
        ? `/api/logistica/tipus-magatzem/${tipusExistent.id}`
        : '/api/logistica/tipus-magatzem'
      const res = await fetch(url, {
        method: tipusExistent ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nom: nom.trim() }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en desar el tipus')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusMagatzem })
      toastExit(tipusExistent ? 'Tipus actualitzat' : 'Tipus creat correctament')
      onSalvat()
    },
    onError: (err) => toastError(err, 'Error en desar el tipus'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar={tipusExistent ? 'Desar' : 'Crear tipus'}
      enviant={mutacio.isPending}
      disabled={!nom.trim()}
    />
  )

  return (
    <Modal titol={tipusExistent ? 'Editar tipus de magatzem' : 'Nou tipus de magatzem'} onTancar={onTancar} mida="sm" peu={peu}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (nom.trim()) mutacio.mutate()
        }}
        className="space-y-4"
      >
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nom *</label>
          <input
            type="text"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Ex: Palla, Alfals, Llet en pols..."
            required
            autoFocus
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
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
