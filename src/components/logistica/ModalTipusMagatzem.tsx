'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { CategoriaCostMagatzem, TipusMagatzem } from '@/types/logistica'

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
 * @remarks Categoria de cost (agost 2026): decideix si els magatzems
 * d'aquest tipus imputen cost a "Cost alimentació" a Costos, i sota
 * quina columna del desglossament (Farratge/Llet) — "No és
 * alimentació" els exclou (Ex: palla per a jaç). Per defecte
 * "Farratge".
 * @remarks Control d'accés: només es munta des de pantalles ja
 * protegides per a Admin/Treballador.
 */
export function ModalTipusMagatzem({ tipusExistent, onTancar, onSalvat }: ModalTipusMagatzemProps) {
  const queryClient = useQueryClient()
  const [nom, setNom] = useState(tipusExistent?.nom ?? '')
  const [categoriaCost, setCategoriaCost] = useState<CategoriaCostMagatzem>(
    tipusExistent?.categoriaCost ?? 'Farratge'
  )

  const mutacio = useMutation({
    mutationFn: async () => {
      const url = tipusExistent
        ? `/api/logistica/tipus-magatzem/${tipusExistent.id}`
        : '/api/logistica/tipus-magatzem'
      const res = await fetch(url, {
        method: tipusExistent ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nom: nom.trim(), categoriaCost }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en desar el tipus')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusMagatzem })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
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

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Categoria de cost *</label>
          <select
            value={categoriaCost}
            onChange={(e) => setCategoriaCost(e.target.value as CategoriaCostMagatzem)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          >
            <option value="Farratge">Farratge</option>
            <option value="Llet">Llet</option>
            <option value="Cap">No és alimentació</option>
          </select>
          <p className="text-xs text-gray-400 mt-1">
            Decideix si el cost dels magatzems d&apos;aquest tipus compta a &quot;Cost alimentació&quot; a
            Costos, i sota quina columna del desglossament (Farratge/Llet). &quot;No és alimentació&quot;
            l&apos;exclou (Ex: palla per a jaç).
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
