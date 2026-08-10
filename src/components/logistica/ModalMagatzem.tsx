'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { MagatzemFarratge, TipusMagatzem } from '@/types/logistica'
import type { Ubicacio, ZonaInfraestructura } from '@/types/infraestructura'

type ModalMagatzemProps = {
  magatzemExistent?: MagatzemFarratge
  ubicacions: (Ubicacio & { zones: ZonaInfraestructura[] })[]
  onTancar: () => void
  onSalvat: () => void
}

/**
 * Modal de creació/edició d'un magatzem.
 *
 * @param props.magatzemExistent - Si es passa, actua en mode edició
 * (la granja no es pot canviar)
 * @param props.ubicacions - Jerarquia de granges/zones ja carregada,
 * per als desplegables de Granja i Nau vinculada
 * @param props.onTancar - Callback per tancar sense desar
 * @param props.onSalvat - Callback en confirmar amb èxit
 * @returns Modal amb el formulari del magatzem
 *
 * @remarks Model ACTUALITZAT juliol 2026 (migració
 * 14_migracio_magatzems_granja_directa.sql, decisió confirmada amb
 * l'usuari): un magatzem ja NO viu dins d'una zona/cobert — es
 * vincula directament a una GRANJA (`ubicacioId`). `nom` és ara un
 * camp propi obligatori (abans es mostrava el nom de la zona, que
 * ja no existeix). El tipus ve d'un catàleg tancat
 * (`tipusMagatzemId` — Palla, Alfals, Llet en pols...), no de text
 * lliure.
 * @remarks `zonaVinculadaId` (nau/pastura on s'acredita el consum,
 * per a la precompleció del Destí als Consums Massius) és un
 * concepte DIFERENT d'`ubicacioId` i es manté sense canvis.
 * @remarks Control d'accés: només es munta des de pantalles ja
 * protegides per a Admin/Treballador.
 */
export function ModalMagatzem({ magatzemExistent, ubicacions, onTancar, onSalvat }: ModalMagatzemProps) {
  const queryClient = useQueryClient()

  const { data: tipusMagatzem = [] } = useQuery<TipusMagatzem[]>({
    queryKey: queryKeys.logistica.tipusMagatzem,
    queryFn: () => fetch('/api/logistica/tipus-magatzem').then((res) => res.json()).then((j) => j.tipusMagatzem),
  })

  const zonesConsum = ubicacions.flatMap((u) =>
    u.zones
      .filter((z) => z.tipusZona === 'NAU_ANIMALS' || z.tipusZona === 'PASTURA')
      .map((z) => ({ ...z, nomUbicacio: u.nom }))
  )

  const [nom, setNom] = useState(magatzemExistent?.nom ?? '')
  const [ubicacioId, setUbicacioId] = useState<number | ''>(magatzemExistent?.ubicacioId ?? '')
  const [tipusMagatzemId, setTipusMagatzemId] = useState<number | ''>(magatzemExistent?.tipusMagatzemId ?? '')
  const [capacitatMaximaTones, setCapacitatMaximaTones] = useState(
    magatzemExistent?.capacitatMaximaTones !== null && magatzemExistent?.capacitatMaximaTones !== undefined
      ? String(magatzemExistent.capacitatMaximaTones)
      : ''
  )
  const [estocActualTones, setEstocActualTones] = useState(
    magatzemExistent ? String(magatzemExistent.estocActualTones) : '0'
  )
  const [estocMinimTones, setEstocMinimTones] = useState(
    magatzemExistent?.estocMinimTones !== null && magatzemExistent?.estocMinimTones !== undefined
      ? String(magatzemExistent.estocMinimTones)
      : ''
  )
  const [pesMitjaBalaKg, setPesMitjaBalaKg] = useState(
    magatzemExistent?.pesMitjaBalaKg !== null && magatzemExistent?.pesMitjaBalaKg !== undefined
      ? String(magatzemExistent.pesMitjaBalaKg)
      : ''
  )
  const [zonaVinculadaId, setZonaVinculadaId] = useState<number | ''>(
    magatzemExistent?.zonaVinculadaId ?? ''
  )
  const [preuMitjaTona, setPreuMitjaTona] = useState(
    magatzemExistent ? String(magatzemExistent.preuMitjaTona) : ''
  )

  const potConfirmar =
    nom.trim() !== '' &&
    (magatzemExistent || ubicacioId !== '') &&
    tipusMagatzemId !== '' &&
    estocActualTones.trim() !== ''

  const mutacio = useMutation({
    mutationFn: async () => {
      const bodyComu = {
        nom: nom.trim(),
        tipusMagatzemId: Number(tipusMagatzemId),
        capacitatMaximaTones: capacitatMaximaTones.trim() ? Number(capacitatMaximaTones) : undefined,
        estocActualTones: Number(estocActualTones),
        estocMinimTones: estocMinimTones.trim() ? Number(estocMinimTones) : undefined,
        pesMitjaBalaKg: pesMitjaBalaKg.trim() ? Number(pesMitjaBalaKg) : undefined,
        zonaVinculadaId: zonaVinculadaId || undefined,
      }
      const url = magatzemExistent
        ? `/api/logistica/magatzems/${magatzemExistent.id}`
        : '/api/logistica/magatzems'
      const body = magatzemExistent
        ? { ...bodyComu, preuMitjaTona: preuMitjaTona.trim() ? Number(preuMitjaTona) : undefined }
        : { ...bodyComu, ubicacioId: Number(ubicacioId) }
      const res = await fetch(url, {
        method: magatzemExistent ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en desar el magatzem')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.catalegs })
      toastExit(magatzemExistent ? 'Magatzem actualitzat' : 'Magatzem creat correctament')
      onSalvat()
    },
    onError: (err) => toastError(err, 'Error en desar el magatzem'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar={magatzemExistent ? 'Desar' : 'Crear magatzem'}
      enviant={mutacio.isPending}
      disabled={!potConfirmar}
    />
  )

  return (
    <Modal titol={magatzemExistent ? 'Editar magatzem' : 'Nou magatzem'} onTancar={onTancar} peu={peu}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (potConfirmar) mutacio.mutate()
        }}
        className="space-y-4"
      >
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nom *</label>
          <input
            type="text"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            required
            autoFocus
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Granja *</label>
          {magatzemExistent ? (
            <p className="w-full px-3 py-2 bg-gray-50 rounded-lg text-base text-gray-700">
              {magatzemExistent.nomUbicacio}
            </p>
          ) : (
            <select
              value={ubicacioId}
              onChange={(e) => setUbicacioId(e.target.value ? Number(e.target.value) : '')}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            >
              <option value="">Selecciona una granja</option>
              {ubicacions.map((u) => (
                <option key={u.id} value={u.id}>{u.nom}</option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tipus *</label>
          <select
            value={tipusMagatzemId}
            onChange={(e) => setTipusMagatzemId(e.target.value ? Number(e.target.value) : '')}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          >
            <option value="">Selecciona un tipus</option>
            {tipusMagatzem.map((t) => (
              <option key={t.id} value={t.id}>{t.nom}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Estoc actual (tones) *</label>
            <input
              type="number"
              step="0.001"
              value={estocActualTones}
              onChange={(e) => setEstocActualTones(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Capacitat (tones)</label>
            <input
              type="number"
              step="0.001"
              value={capacitatMaximaTones}
              onChange={(e) => setCapacitatMaximaTones(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Estoc mínim (tones)</label>
            <input
              type="number"
              step="0.001"
              value={estocMinimTones}
              onChange={(e) => setEstocMinimTones(e.target.value)}
              placeholder="Global si buit"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Pes mitjà per bala (kg)</label>
            <input
              type="number"
              step="0.01"
              value={pesMitjaBalaKg}
              onChange={(e) => setPesMitjaBalaKg(e.target.value)}
              placeholder="Opcional"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
        </div>

        {magatzemExistent && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Preu mitjà (€/tona)
              <span className="font-normal text-gray-400"> (per informar-lo si no es va indicar en cap entrada d&apos;estoc)</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={preuMitjaTona}
              onChange={(e) => setPreuMitjaTona(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            />
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Nau vinculada
            <span className="font-normal text-gray-400"> (precompleta el Destí als consums)</span>
          </label>
          <select
            value={zonaVinculadaId}
            onChange={(e) => setZonaVinculadaId(e.target.value ? Number(e.target.value) : '')}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          >
            <option value="">Sense vincular</option>
            {zonesConsum.map((z) => (
              <option key={z.id} value={z.id}>{z.nomUbicacio} — {z.nom}</option>
            ))}
          </select>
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
