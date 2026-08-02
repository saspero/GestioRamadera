'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { useBaixaMassiva } from '@/hooks/useBaixaMassiva'

type AnimalSeleccionat = { id: number; dib: string }

type ModalBaixaMassivaProps = {
  animals: AnimalSeleccionat[]
  onTancar: () => void
  onConfirmada: () => void
}

type FilaPes = { pesViuKg: string; pesCanalKg: string }

/**
 * Modal de baixa massiva per venda (escorxador) d'un o més animals
 * alhora: camps de la venda compartits per a tot el lot (data, preu
 * per kg, cost de transport, comprador/escorxador) + pes propi
 * (viu i en canal) per a cada animal seleccionat.
 *
 * @param props.animals - Animals seleccionats (id + DIB, per mostrar
 * la fila de pes de cadascun)
 * @param props.onTancar - Callback per tancar el modal sense confirmar
 * @param props.onConfirmada - Callback en confirmar amb èxit
 * @returns Modal amb formulari compartit + una fila de pes per animal
 *
 * @remarks Només per a motiu Venda — a diferència de la baixa
 * individual (ModalBaixa.tsx), no hi ha equivalent massiu per a Mort
 * (les morts es detecten i registren d'una en una, no en lot).
 * @remarks Control d'accés: es munta des de TaulaAnimals.tsx quan
 * rol === 'Admin' || 'Veterinari'. L'endpoint torna a validar el rol
 * i el bloqueig comercial de cada animal igualment.
 * @remarks Si algun animal seleccionat té bloqueig comercial actiu,
 * l'endpoint rebutja TOT el lot amb 409 (no només l'animal afectat),
 * amb el mateix missatge mostrat tal qual en toast i dins del modal.
 */
export function ModalBaixaMassiva({ animals, onTancar, onConfirmada }: ModalBaixaMassivaProps) {
  const { estat, errorMsg, confirmarBaixaMassiva } = useBaixaMassiva()

  const [dataBaixa, setDataBaixa] = useState(new Date().toISOString().slice(0, 10))
  const [preuKg, setPreuKg] = useState('')
  const [costTransport, setCostTransport] = useState('')
  const [compradorEscorxador, setCompradorEscorxador] = useState('')
  const [pesos, setPesos] = useState<Record<number, FilaPes>>(() =>
    Object.fromEntries(animals.map((a) => [a.id, { pesViuKg: '', pesCanalKg: '' }]))
  )

  function actualitzarPes(animalId: number, camp: keyof FilaPes, valor: string) {
    setPesos((prev) => ({ ...prev, [animalId]: { ...prev[animalId], [camp]: valor } }))
  }

  const totsElsPesosViuOmplerts = animals.every((a) => pesos[a.id]?.pesViuKg.trim() !== '')
  const potConfirmar = dataBaixa !== '' && preuKg.trim() !== '' && totsElsPesosViuOmplerts

  async function handleConfirmar() {
    if (!potConfirmar) return
    try {
      await confirmarBaixaMassiva({
        animals: animals.map((a) => ({
          animalId: a.id,
          pesViuKg: Number(pesos[a.id].pesViuKg),
          pesCanalKg: pesos[a.id].pesCanalKg.trim() ? Number(pesos[a.id].pesCanalKg) : undefined,
        })),
        dataBaixa,
        preuKg: Number(preuKg),
        costTransport: costTransport.trim() ? Number(costTransport) : undefined,
        compradorEscorxador: compradorEscorxador.trim() || undefined,
      })
      onConfirmada()
    } catch {
      // L'error ja queda reflectit a errorMsg del hook
    }
  }

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={handleConfirmar}
      textConfirmar="Confirmar baixa"
      textEnviant="Registrant..."
      enviant={estat === 'enviant'}
      disabled={!potConfirmar}
      variant="perill"
    />
  )

  return (
    <Modal
      titol={`Donar de baixa — ${animals.length === 1 ? '1 animal' : `${animals.length} animals`}`}
      onTancar={onTancar}
      peu={peu}
      mida="lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Data de baixa *</label>
            <input
              type="date"
              value={dataBaixa}
              onChange={(e) => setDataBaixa(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={estat === 'enviant'}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Preu per kg (€) *</label>
            <input
              type="number"
              step="0.01"
              value={preuKg}
              onChange={(e) => setPreuKg(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={estat === 'enviant'}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Cost de transport (€)</label>
            <input
              type="number"
              step="0.01"
              value={costTransport}
              onChange={(e) => setCostTransport(e.target.value)}
              placeholder="Opcional"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={estat === 'enviant'}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Comprador / Escorxador</label>
            <input
              type="text"
              value={compradorEscorxador}
              onChange={(e) => setCompradorEscorxador(e.target.value)}
              placeholder="Opcional"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={estat === 'enviant'}
            />
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">
            Pes de cada animal <span className="font-normal text-gray-400">(pes en canal opcional)</span>
          </p>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {animals.map((a) => (
              <div key={a.id} className="flex items-center gap-2">
                <span className="w-28 shrink-0 text-sm text-gray-700 truncate">{a.dib}</span>
                <input
                  type="number"
                  step="0.01"
                  value={pesos[a.id]?.pesViuKg ?? ''}
                  onChange={(e) => actualitzarPes(a.id, 'pesViuKg', e.target.value)}
                  placeholder="Pes viu (kg) *"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-base"
                  disabled={estat === 'enviant'}
                />
                <input
                  type="number"
                  step="0.01"
                  value={pesos[a.id]?.pesCanalKg ?? ''}
                  onChange={(e) => actualitzarPes(a.id, 'pesCanalKg', e.target.value)}
                  placeholder="Pes canal (kg)"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-base"
                  disabled={estat === 'enviant'}
                />
              </div>
            ))}
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
            {errorMsg}
          </p>
        )}
      </div>
    </Modal>
  )
}
