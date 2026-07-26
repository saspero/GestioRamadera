'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { TipusLlet } from '@/types/logistica'

type ModalTipusLletProps = {
  tipusExistent?: TipusLlet
  onTancar: () => void
  onSalvat: () => void
}

type FilaComponent = { nomComponent: string; percentatge: string }

/**
 * Modal de creació/edició d'un tipus de llet en pols (fórmula amb
 * composició), mateix patró que ModalTipusPinso.
 *
 * @param props.tipusExistent - Si es passa, actua en mode edició
 * (substitueix TOTA la composició, no fa un diff parcial)
 * @param props.onTancar - Callback per tancar sense desar
 * @param props.onSalvat - Callback en confirmar amb èxit
 * @returns Modal amb codi, nom i files afegibles/eliminables de components
 *
 * @remarks Nou juliol 2026 — pensat per a un futur mòdul de costos
 * de vedells mamons, NO vinculat directament a cap magatzem (a
 * diferència de Tipus de Pinso, que sí que ho està a sitges).
 * @remarks La suma dels percentatges es mostra en temps real com a
 * ajuda visual, però NO bloqueja el desat si no arriba a 100 —
 * permet desar una composició encara incompleta.
 * @remarks Control d'accés: només es munta des de pantalles ja
 * protegides per a Admin/Treballador.
 */
export function ModalTipusLlet({ tipusExistent, onTancar, onSalvat }: ModalTipusLletProps) {
  const queryClient = useQueryClient()
  const [codi, setCodi] = useState(tipusExistent?.codi ?? '')
  const [nom, setNom] = useState(tipusExistent?.nom ?? '')
  const [components, setComponents] = useState<FilaComponent[]>(
    tipusExistent && tipusExistent.components.length > 0
      ? tipusExistent.components.map((c) => ({ nomComponent: c.nomComponent, percentatge: String(c.percentatge) }))
      : [{ nomComponent: '', percentatge: '' }]
  )

  function actualitzarFila(idx: number, camp: keyof FilaComponent, valor: string) {
    setComponents((prev) => prev.map((c, i) => (i === idx ? { ...c, [camp]: valor } : c)))
  }

  function afegirFila() {
    setComponents((prev) => [...prev, { nomComponent: '', percentatge: '' }])
  }

  function eliminarFila(idx: number) {
    setComponents((prev) => prev.filter((_, i) => i !== idx))
  }

  const componentsValids = components.filter((c) => c.nomComponent.trim() && c.percentatge.trim())
  const sumaPercentatges = componentsValids.reduce((acc, c) => acc + Number(c.percentatge), 0)

  const potConfirmar = codi.trim() !== '' && nom.trim() !== '' && componentsValids.length > 0

  const mutacio = useMutation({
    mutationFn: async () => {
      const body = {
        codi: codi.trim(),
        nom: nom.trim(),
        components: componentsValids.map((c) => ({
          nomComponent: c.nomComponent.trim(),
          percentatge: Number(c.percentatge),
        })),
      }
      const url = tipusExistent
        ? `/api/logistica/tipus-llet/${tipusExistent.id}`
        : '/api/logistica/tipus-llet'
      const res = await fetch(url, {
        method: tipusExistent ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en desar el tipus de llet')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusLlet })
      toastExit(tipusExistent ? 'Tipus de llet actualitzat' : 'Tipus de llet creat correctament')
      onSalvat()
    },
    onError: (err) => toastError(err, 'Error en desar el tipus de llet'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar={tipusExistent ? 'Desar' : 'Crear tipus de llet'}
      enviant={mutacio.isPending}
      disabled={!potConfirmar}
    />
  )

  return (
    <Modal titol={tipusExistent ? 'Editar tipus de llet' : 'Nou tipus de llet'} onTancar={onTancar} mida="lg" peu={peu}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Codi *</label>
            <input
              type="text"
              value={codi}
              onChange={(e) => setCodi(e.target.value)}
              placeholder="Ex: LP-INICI-01"
              required
              autoFocus
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nom *</label>
            <input
              type="text"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Components *</label>
          <div className="space-y-2">
            {components.map((c, idx) => (
              <div key={idx} className="flex gap-2 items-center">
                <input
                  type="text"
                  value={c.nomComponent}
                  onChange={(e) => actualitzarFila(idx, 'nomComponent', e.target.value)}
                  placeholder="Ingredient"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-base"
                  disabled={mutacio.isPending}
                />
                <input
                  type="number"
                  step="0.01"
                  value={c.percentatge}
                  onChange={(e) => actualitzarFila(idx, 'percentatge', e.target.value)}
                  placeholder="%"
                  className="w-24 px-3 py-2 border border-gray-300 rounded-lg text-base"
                  disabled={mutacio.isPending}
                />
                <button
                  type="button"
                  onClick={() => eliminarFila(idx)}
                  disabled={components.length === 1 || mutacio.isPending}
                  className="p-2 text-gray-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label="Eliminar component"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={afegirFila}
            disabled={mutacio.isPending}
            className="flex items-center gap-1 mt-2 text-sm text-primary-600 hover:text-primary-700 font-medium"
          >
            <Plus size={16} aria-hidden="true" />
            Afegir component
          </button>
        </div>

        {componentsValids.length > 0 && (
          <p className={`text-sm rounded-lg px-3 py-2 ${sumaPercentatges === 100 ? 'bg-green-50 text-green-700' : 'bg-gray-50 text-gray-600'}`}>
            Suma dels percentatges: {sumaPercentatges.toLocaleString('ca-ES')}%
            {sumaPercentatges !== 100 && ' (no cal que arribi a 100 per desar)'}
          </p>
        )}

        {mutacio.isError && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
            {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
          </p>
        )}
      </div>
    </Modal>
  )
}
