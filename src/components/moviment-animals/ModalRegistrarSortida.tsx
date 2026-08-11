'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'

type TipusSortida = 'Baixa' | 'Escorxador' | 'Abarrar'

type DadesAbarrarExistents = {
  pesEntradaKg: number | null
  pesSortidaKg: number | null
  preuKgFinsLlindar: number | null
  preuKgMesLlindar: number | null
  llindarKg: number
}

type ModalRegistrarSortidaProps = {
  animalId: number
  animalDib: string
  onTancar: () => void
  onCompletat: () => void
  /** Si s'informa, el modal obre directament en mode "completar dades" d'una sortida Abarrar ja registrada (només camps de pes/preu, PATCH en lloc de POST). */
  dadesExistents?: DadesAbarrarExistents
}

/**
 * Modal per registrar una sortida d'animal des de Moviment Animals:
 * Baixa (mort, motiu 'Mort' a BD), Escorxador (venda, motiu 'Venda'
 * a BD) o Abarrar (contracte de pes guanyat, motiu 'Abarrar').
 *
 * @param props.dadesExistents - Si s'informa, el modal es munta en
 * mode "completar dades" d'una sortida Abarrar ja registrada: només
 * es mostren els camps de pes/preu i el submit fa PATCH.
 *
 * @remarks Reutilitza el mateix endpoint POST /api/animals/[id]/baixa
 * que ModalBaixa (mòdul Animals) — "duplicar accés, no lògica",
 * decisió confirmada amb l'usuari. El PATCH per completar dades
 * d'Abarrar és nou (docs/16_modul_moviment_animals.md).
 * @remarks Abarrar: tots els camps de pes/preu són opcionals, "es pot
 * completar més tard" — el llindar es prellindat a 100kg.
 */
export function ModalRegistrarSortida({
  animalId,
  animalDib,
  onTancar,
  onCompletat,
  dadesExistents,
}: ModalRegistrarSortidaProps) {
  const queryClient = useQueryClient()
  const esCompletar = !!dadesExistents

  const [tipus, setTipus] = useState<TipusSortida>('Escorxador')
  const [dataBaixa, setDataBaixa] = useState(new Date().toISOString().slice(0, 10))

  // Escorxador
  const [pesViuKg, setPesViuKg] = useState('')
  const [pesCanalKg, setPesCanalKg] = useState('')
  const [preuKg, setPreuKg] = useState('')
  const [costTransport, setCostTransport] = useState('')
  const [compradorEscorxador, setCompradorEscorxador] = useState('')

  // Baixa (mort)
  const [causaMort, setCausaMort] = useState('')
  const [codiRecollidaCadavers, setCodiRecollidaCadavers] = useState('')

  // Abarrar
  const [pesEntradaKg, setPesEntradaKg] = useState(
    dadesExistents?.pesEntradaKg != null ? String(dadesExistents.pesEntradaKg) : ''
  )
  const [pesSortidaKg, setPesSortidaKg] = useState(
    dadesExistents?.pesSortidaKg != null ? String(dadesExistents.pesSortidaKg) : ''
  )
  const [preuKgFinsLlindar, setPreuKgFinsLlindar] = useState(
    dadesExistents?.preuKgFinsLlindar != null ? String(dadesExistents.preuKgFinsLlindar) : ''
  )
  const [preuKgMesLlindar, setPreuKgMesLlindar] = useState(
    dadesExistents?.preuKgMesLlindar != null ? String(dadesExistents.preuKgMesLlindar) : ''
  )
  const [llindarKg, setLlindarKg] = useState(
    dadesExistents?.llindarKg != null ? String(dadesExistents.llindarKg) : '100'
  )

  const potConfirmar = esCompletar
    ? true
    : tipus === 'Escorxador'
      ? pesViuKg.trim() !== '' && preuKg.trim() !== ''
      : tipus === 'Baixa'
        ? causaMort.trim() !== '' && codiRecollidaCadavers.trim() !== ''
        : dataBaixa.trim() !== ''

  const mutacio = useMutation({
    mutationFn: async () => {
      if (esCompletar) {
        const res = await fetch(`/api/animals/${animalId}/baixa`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pesEntradaKg: pesEntradaKg.trim() ? Number(pesEntradaKg) : undefined,
            pesSortidaKg: pesSortidaKg.trim() ? Number(pesSortidaKg) : undefined,
            preuKgFinsLlindar: preuKgFinsLlindar.trim() ? Number(preuKgFinsLlindar) : undefined,
            preuKgMesLlindar: preuKgMesLlindar.trim() ? Number(preuKgMesLlindar) : undefined,
            llindarKg: llindarKg.trim() ? Number(llindarKg) : undefined,
          }),
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error ?? 'Error en completar les dades')
        return json
      }

      const body =
        tipus === 'Escorxador'
          ? {
              motiu: 'Venda' as const,
              dataBaixa,
              pesViuKg: Number(pesViuKg),
              pesCanalKg: pesCanalKg.trim() ? Number(pesCanalKg) : undefined,
              preuKg: Number(preuKg),
              costTransport: costTransport.trim() ? Number(costTransport) : undefined,
              compradorEscorxador: compradorEscorxador.trim() || undefined,
            }
          : tipus === 'Baixa'
            ? {
                motiu: 'Mort' as const,
                dataBaixa,
                causaMort,
                codiRecollidaCadavers,
              }
            : {
                motiu: 'Abarrar' as const,
                dataBaixa,
                pesEntradaKg: pesEntradaKg.trim() ? Number(pesEntradaKg) : undefined,
                pesSortidaKg: pesSortidaKg.trim() ? Number(pesSortidaKg) : undefined,
                preuKgFinsLlindar: preuKgFinsLlindar.trim() ? Number(preuKgFinsLlindar) : undefined,
                preuKgMesLlindar: preuKgMesLlindar.trim() ? Number(preuKgMesLlindar) : undefined,
                llindarKg: llindarKg.trim() ? Number(llindarKg) : undefined,
              }

      const res = await fetch(`/api/animals/${animalId}/baixa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en registrar la sortida')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.fitxa(animalId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.sortidesPendents })
      queryClient.invalidateQueries({ queryKey: queryKeys.lots.all })
      toastExit(esCompletar ? `Dades completades per a ${animalDib}` : `Sortida registrada per a ${animalDib}`)
      onCompletat()
    },
    onError: (err) => toastError(err, esCompletar ? 'Error en completar les dades' : 'Error en registrar la sortida'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar={esCompletar ? 'Desar dades' : 'Registrar sortida'}
      textEnviant={esCompletar ? 'Desant...' : 'Registrant...'}
      enviant={mutacio.isPending}
      disabled={!potConfirmar}
      variant={tipus === 'Baixa' && !esCompletar ? 'perill' : 'primary'}
    />
  )

  const camposAbarrar = (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Pes d&apos;entrada (kg)</label>
          <input
            type="number"
            step="0.01"
            value={pesEntradaKg}
            onChange={(e) => setPesEntradaKg(e.target.value)}
            placeholder="Opcional"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Pes de sortida (kg)</label>
          <input
            type="number"
            step="0.01"
            value={pesSortidaKg}
            onChange={(e) => setPesSortidaKg(e.target.value)}
            placeholder="Opcional"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Llindar (kg)</label>
        <input
          type="number"
          step="0.01"
          value={llindarKg}
          onChange={(e) => setLlindarKg(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg fins al llindar (€)</label>
          <input
            type="number"
            step="0.01"
            value={preuKgFinsLlindar}
            onChange={(e) => setPreuKgFinsLlindar(e.target.value)}
            placeholder="Opcional"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg per sobre del llindar (€)</label>
          <input
            type="number"
            step="0.01"
            value={preuKgMesLlindar}
            onChange={(e) => setPreuKgMesLlindar(e.target.value)}
            placeholder="Opcional"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>
      </div>
      <p className="text-xs text-gray-400">
        Tots els camps de pes i preu són opcionals — es poden completar més tard.
      </p>
    </>
  )

  return (
    <Modal
      titol={esCompletar ? `Completar sortida — ${animalDib}` : `Registrar sortida — ${animalDib}`}
      onTancar={onTancar}
      peu={peu}
    >
      <div className="space-y-4">
        {!esCompletar && (
          <>
            <div className="flex gap-2">
              {(['Baixa', 'Escorxador', 'Abarrar'] as TipusSortida[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTipus(t)}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${tipus === t ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Data de sortida *</label>
              <input
                type="date"
                value={dataBaixa}
                onChange={(e) => setDataBaixa(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
          </>
        )}

        {!esCompletar && tipus === 'Escorxador' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Pes en viu (kg) *</label>
              <input
                type="number"
                step="0.01"
                value={pesViuKg}
                onChange={(e) => setPesViuKg(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Pes en canal (kg)</label>
              <input
                type="number"
                step="0.01"
                value={pesCanalKg}
                onChange={(e) => setPesCanalKg(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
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
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cost de transport (€)</label>
              <input
                type="number"
                step="0.01"
                value={costTransport}
                onChange={(e) => setCostTransport(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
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
              />
            </div>
          </>
        )}

        {!esCompletar && tipus === 'Baixa' && (
          <>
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
          </>
        )}

        {(esCompletar || tipus === 'Abarrar') && camposAbarrar}

        {mutacio.isError && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
            {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
          </p>
        )}
      </div>
    </Modal>
  )
}
