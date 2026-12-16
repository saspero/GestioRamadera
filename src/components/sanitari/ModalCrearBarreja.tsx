'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { formatNumber } from '@/lib/format'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { Medicament } from '@/types/sanitari'

type ModalCrearBarrejaProps = {
  onTancar: () => void
  onDesat: () => void
}

type FilaComponent = {
  medicamentOrigenId: number | ''
  quantitatUtilitzada: string
}

/**
 * Modal per crear una barreja ("porro") a partir de l'estoc de
 * diversos medicaments existents.
 *
 * @param props.onTancar - Callback per tancar sense desar
 * @param props.onDesat - Callback en confirmar amb èxit
 * @returns Modal amb files dinàmiques de medicaments origen + dades
 * de la nova entrada resultant
 *
 * @remarks Els dies de supressió i el preu de la barreja NO
 * s'introdueixen a mà — els calcula sempre el servidor (màxim dels
 * medicaments origen / cost proporcional consumit). Aquí es mostra
 * una previsualització abans de confirmar, calculada igual que ho
 * farà el servidor.
 * @remarks Tots els medicaments origen han de tenir la mateixa unitat
 * de contingut (Ex: tots en ml) — es filtra el desplegable de la
 * segona fila en endavant un cop triat el primer origen.
 * @remarks Control d'accés: només es munta des de la pàgina de
 * Sanitari quan rol === 'Admin' || 'Veterinari'.
 */
export function ModalCrearBarreja({ onTancar, onDesat }: ModalCrearBarrejaProps) {
  const queryClient = useQueryClient()

  const { data: medicaments = [] } = useQuery<Medicament[]>({
    queryKey: queryKeys.sanitari.medicaments,
    queryFn: () => fetch('/api/sanitari/medicaments').then((res) => res.json()).then((j) => j.medicaments),
  })

  const medicamentsAmbEstoc = medicaments.filter((m) => m.quantitatEstocTotal > 0)

  const [nomMedicament, setNomMedicament] = useState('')
  const [lot, setLot] = useState('')
  const [nombreUnitats, setNombreUnitats] = useState('1')
  const [unitatPaquet, setUnitatPaquet] = useState('pot')
  const [posologiaStandard, setPosologiaStandard] = useState('')
  const [files, setFiles] = useState<FilaComponent[]>([
    { medicamentOrigenId: '', quantitatUtilitzada: '' },
    { medicamentOrigenId: '', quantitatUtilitzada: '' },
  ])

  function afegirFila() {
    setFiles((f) => [...f, { medicamentOrigenId: '', quantitatUtilitzada: '' }])
  }

  function treureFila(index: number) {
    setFiles((f) => f.filter((_, i) => i !== index))
  }

  function actualitzarFila(index: number, canvi: Partial<FilaComponent>) {
    setFiles((f) => f.map((fila, i) => (i === index ? { ...fila, ...canvi } : fila)))
  }

  const medicamentSeleccionat = (id: number | '') => medicamentsAmbEstoc.find((m) => m.id === id)

  const primerOrigenId = files.find((f) => f.medicamentOrigenId !== '')?.medicamentOrigenId ?? ''
  const unitatContingutComuna = primerOrigenId
    ? medicamentSeleccionat(primerOrigenId)?.unitatContingut ?? null
    : null

  const idsSeleccionats = new Set(files.map((f) => f.medicamentOrigenId).filter((id) => id !== ''))

  const filesValides = files.filter(
    (f) => f.medicamentOrigenId !== '' && f.quantitatUtilitzada.trim() !== '' && Number(f.quantitatUtilitzada) > 0
  )

  const errorEstoc = filesValides
    .map((f) => {
      const med = medicamentSeleccionat(f.medicamentOrigenId)
      if (!med) return null
      const quantitat = Number(f.quantitatUtilitzada)
      if (quantitat > med.quantitatEstocTotal) {
        return `No hi ha prou estoc de "${med.nomMedicament}" (disponible: ${formatNumber(med.quantitatEstocTotal)} ${med.unitatContingut})`
      }
      return null
    })
    .find((e) => e !== null)

  const quantitatTotal = filesValides.reduce((acc, f) => acc + Number(f.quantitatUtilitzada), 0)
  const preuPrevist = filesValides.reduce((acc, f) => {
    const med = medicamentSeleccionat(f.medicamentOrigenId)
    if (!med) return acc
    return acc + (Number(f.quantitatUtilitzada) / med.quantitatPerUnitat) * med.preuCompra
  }, 0)
  const diesSupressioPrevist = filesValides.reduce((acc, f) => {
    const med = medicamentSeleccionat(f.medicamentOrigenId)
    return med ? Math.max(acc, med.diesSupressio) : acc
  }, 0)
  const quantitatPerUnitatPrevista =
    Number(nombreUnitats) > 0 && quantitatTotal > 0 ? quantitatTotal / Number(nombreUnitats) : null

  const potConfirmar =
    nomMedicament.trim() !== '' &&
    lot.trim() !== '' &&
    nombreUnitats.trim() !== '' &&
    Number(nombreUnitats) > 0 &&
    unitatPaquet.trim() !== '' &&
    filesValides.length >= 2 &&
    idsSeleccionats.size === filesValides.length &&
    !errorEstoc

  const mutacio = useMutation({
    mutationFn: async () => {
      const body = {
        nomMedicament: nomMedicament.trim(),
        lot: lot.trim(),
        nombreUnitats: Number(nombreUnitats),
        unitatPaquet: unitatPaquet.trim(),
        posologiaStandard: posologiaStandard.trim() || undefined,
        components: filesValides.map((f) => ({
          medicamentOrigenId: Number(f.medicamentOrigenId),
          quantitatUtilitzada: Number(f.quantitatUtilitzada),
        })),
      }
      const res = await fetch('/api/sanitari/medicaments/barreges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en crear la barreja')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sanitari.medicaments })
      queryClient.invalidateQueries({ queryKey: queryKeys.sanitari.medicamentsCataleg })
      toastExit('Barreja creada correctament')
      onDesat()
    },
    onError: (err) => toastError(err, 'Error en crear la barreja'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar="Crear barreja"
      enviant={mutacio.isPending}
      disabled={!potConfirmar}
    />
  )

  return (
    <Modal titol="Crear barreja de medicaments" onTancar={onTancar} peu={peu} mida="lg">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (potConfirmar) mutacio.mutate()
        }}
        className="space-y-4"
      >
        <div>
          <p className="text-sm text-gray-600 bg-gray-50 rounded-lg px-3 py-2">
            Selecciona almenys dos medicaments de l&apos;estoc i la quantitat de cadascun que es fa
            servir a la barreja. Els dies de supressió i el preu de la barreja es calculen
            automàticament (dies de supressió = el més alt dels medicaments seleccionats).
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">Medicaments origen *</label>
          {files.map((fila, index) => {
            const medFila = medicamentSeleccionat(fila.medicamentOrigenId)
            const opcions = medicamentsAmbEstoc.filter(
              (m) =>
                (m.id === fila.medicamentOrigenId || !idsSeleccionats.has(m.id)) &&
                (!unitatContingutComuna || m.unitatContingut === unitatContingutComuna)
            )
            return (
              <div key={index} className="flex gap-2 items-start">
                <select
                  value={fila.medicamentOrigenId}
                  onChange={(e) =>
                    actualitzarFila(index, {
                      medicamentOrigenId: e.target.value ? Number(e.target.value) : '',
                    })
                  }
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  disabled={mutacio.isPending}
                >
                  <option value="">Selecciona un medicament</option>
                  {opcions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nomMedicament} — lot {m.lot} ({formatNumber(m.quantitatEstocTotal)} {m.unitatContingut} disp.)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.001"
                  value={fila.quantitatUtilitzada}
                  onChange={(e) => actualitzarFila(index, { quantitatUtilitzada: e.target.value })}
                  placeholder={medFila ? `Quantitat (${medFila.unitatContingut})` : 'Quantitat'}
                  className="w-40 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  disabled={mutacio.isPending}
                />
                <button
                  type="button"
                  onClick={() => treureFila(index)}
                  disabled={files.length <= 2 || mutacio.isPending}
                  className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100 disabled:opacity-30"
                  aria-label="Treure fila"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )
          })}
          <button
            type="button"
            onClick={afegirFila}
            className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700 font-medium"
            disabled={mutacio.isPending}
          >
            <Plus size={14} aria-hidden="true" />
            Afegir un altre medicament
          </button>
          {errorEstoc && <p className="text-sm text-red-600">{errorEstoc}</p>}
        </div>

        {quantitatTotal > 0 && (
          <p className="text-sm text-gray-600 bg-gray-50 rounded-lg px-3 py-2">
            Total barrejat: {formatNumber(quantitatTotal)} {unitatContingutComuna} · Preu previst:{' '}
            {formatNumber(preuPrevist, 2)} € · Dies de supressió previstos: {diesSupressioPrevist}
            {quantitatPerUnitatPrevista !== null && (
              <>
                {' '}
                · {formatNumber(quantitatPerUnitatPrevista)} {unitatContingutComuna} per {unitatPaquet || 'unitat'}
              </>
            )}
          </p>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nom de la barreja *</label>
          <input
            type="text"
            value={nomMedicament}
            onChange={(e) => setNomMedicament(e.target.value)}
            placeholder="Ex: Porro engreix vedells"
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Lot *</label>
          <input
            type="text"
            value={lot}
            onChange={(e) => setLot(e.target.value)}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre d&apos;unitats resultants *</label>
            <input
              type="number"
              step="0.001"
              value={nombreUnitats}
              onChange={(e) => setNombreUnitats(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Unitat de paquet *</label>
            <input
              type="text"
              value={unitatPaquet}
              onChange={(e) => setUnitatPaquet(e.target.value)}
              placeholder="pot, xeringa..."
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Posologia (opcional)</label>
          <textarea
            value={posologiaStandard}
            onChange={(e) => setPosologiaStandard(e.target.value)}
            rows={2}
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
