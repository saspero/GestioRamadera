'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { Sitja, MagatzemFarratge, TipusOrigen, TipusPinso } from '@/types/logistica'

type ModalEntradaEstocProps = {
  onTancar: () => void
  onRegistrat: () => void
}

type FilaRepartiment = {
  id: number | ''
  quantitat: string
  preuValor: string
  /** 'total' = preuValor és el cost total de la fila; 'unitat' = preu per kg/tona, es multiplica per la quantitat en confirmar. */
  preuMode: 'total' | 'unitat'
  nombreBales: string
}

/**
 * Modal per registrar una entrada d'estoc repartida manualment entre
 * diversos silos o magatzems del mateix tipus — per exemple, un
 * camió de 16 tones que es reparteix entre 3 sitges diferents.
 *
 * @param props.onTancar - Callback per tancar sense confirmar
 * @param props.onRegistrat - Callback en confirmar amb èxit
 * @returns Modal amb selector de tipus i files afegibles/eliminables
 * de destinatari + quantitat
 *
 * @remarks Repartiment MANUAL (decisió confirmada amb l'usuari):
 * l'usuari indica explícitament la quantitat exacta que va a
 * cadascun dels silos/magatzems triats — no hi ha repartiment
 * automàtic ni equitatiu.
 * @remarks Aquesta operació NOMÉS incrementa l'estoc — mai
 * descompta ni implica cap animal (l'aliment encara no s'ha
 * consumit). No té relació amb el Destí/nau vinculada del formulari
 * de Consums Massius.
 * @remarks Tipus de pinso (bug corregit, juliol 2026): un únic
 * desplegable opcional, només visible en mode Sitges, aplicable a
 * TOTES les sitges de l'entrada alhora (no un per sitja) — abans no
 * hi havia manera d'assignar el tipus de pinso des d'aquest
 * formulari.
 * @remarks Etiqueta de magatzems (fix juliol 2026): després de la
 * migració 14_migracio_magatzems_granja_directa.sql, els camps
 * `tipusFarratge` i `nomZona` ja no existeixen a MagatzemFarratge.
 * L'etiqueta usa ara `nom` — `nomUbicacio`, en simetria amb les
 * sitges.
 * @remarks Control d'accés: només es munta des de pantalles ja
 * protegides per a Admin/Treballador.
 * @remarks Preu (agost 2026, mòdul de Costos): cada fila té un camp
 * opcional de preu pagat, amb el qual el servidor recalcula el preu
 * mitjà ponderat de la sitja/magatzem. Deixar-lo buit el deixa
 * "pendent" (FIX agost 2026: ja NO equival a 0) — completable més
 * tard des de "Entrades pendents de preu" a la pestanya Historial.
 * @remarks Preu per unitat (agost 2026): el preu de cada fila es pot
 * introduir com a total de la fila o com a preu per kg/tona
 * (`preuMode`) — en confirmar, si el mode és "unitat" es multiplica
 * pel valor de `quantitat` abans d'enviar `preuTotal` al servidor
 * (que sempre espera el total, per al càlcul del preu mitjà
 * ponderat).
 * @remarks Data (agost 2026): seleccionable, per defecte avui —
 * permet registrar una entrada que va arribar fa uns dies. Cada fila
 * del repartiment queda datada a `entrades_estoc`.
 * @remarks Nombre de bales (agost 2026): camp addicional opcional per
 * fila, només visible quan el magatzem triat és de tipus "Palla" —
 * purament informatiu d'aquella entrada concreta, no afecta l'estoc
 * ni el cost (que segueixen calculant-se en tones).
 */
export function ModalEntradaEstoc({ onTancar, onRegistrat }: ModalEntradaEstocProps) {
  const queryClient = useQueryClient()
  const [tipus, setTipus] = useState<TipusOrigen>('sitja')
  const [data, setData] = useState(new Date().toISOString().slice(0, 10))
  const [files, setFiles] = useState<FilaRepartiment[]>([
    { id: '', quantitat: '', preuValor: '', preuMode: 'total', nombreBales: '' },
  ])

  const { data: sitges = [] } = useQuery<Sitja[]>({
    queryKey: queryKeys.logistica.sitges,
    queryFn: () => fetch('/api/logistica/sitges').then((res) => res.json()).then((j) => j.sitges),
  })
  const { data: magatzems = [] } = useQuery<MagatzemFarratge[]>({
    queryKey: queryKeys.logistica.magatzems,
    queryFn: () => fetch('/api/logistica/magatzems').then((res) => res.json()).then((j) => j.magatzems),
  })
  const { data: tipusPinso = [] } = useQuery<TipusPinso[]>({
    queryKey: queryKeys.logistica.tipusPinso,
    queryFn: () => fetch('/api/logistica/tipus-pinso').then((res) => res.json()).then((j) => j.tipusPinso),
  })
  const [tipusPinsoId, setTipusPinsoId] = useState<number | ''>('')

  const opcions =
    tipus === 'sitja'
      ? sitges.map((s) => ({ id: s.id, etiqueta: `${s.nom} — ${s.nomUbicacio}` }))
      : magatzems.map((m) => ({ id: m.id, etiqueta: `${m.nom} — ${m.nomUbicacio}` }))

  function handleTipusChange(nouTipus: TipusOrigen) {
    setTipus(nouTipus)
    setFiles([{ id: '', quantitat: '', preuValor: '', preuMode: 'total', nombreBales: '' }])
    setTipusPinsoId('')
  }

  function actualitzarFila(idx: number, camp: keyof FilaRepartiment, valor: string) {
    setFiles((prev) =>
      prev.map((f, i) => (i === idx ? { ...f, [camp]: camp === 'id' ? (valor ? Number(valor) : '') : valor } : f))
    )
  }

  /** Canvia el mode de preu d'una fila (total / per unitat) — es buida el valor per evitar interpretar-lo malament. */
  function canviarPreuMode(idx: number, mode: FilaRepartiment['preuMode']) {
    setFiles((prev) => prev.map((f, i) => (i === idx ? { ...f, preuMode: mode, preuValor: '' } : f)))
  }

  function afegirFila() {
    setFiles((prev) => [...prev, { id: '', quantitat: '', preuValor: '', preuMode: 'total', nombreBales: '' }])
  }

  function eliminarFila(idx: number) {
    setFiles((prev) => prev.filter((_, i) => i !== idx))
  }

  /** Nombre de bales només té sentit per a magatzems de tipus "Palla" — purament informatiu, no afecta estoc/cost. */
  function esMagatzemDePalla(id: number | ''): boolean {
    if (tipus !== 'magatzem' || id === '') return false
    return magatzems.find((m) => m.id === id)?.nomTipusMagatzem === 'Palla'
  }

  const filesValides = files.filter((f) => f.id !== '' && f.quantitat.trim() !== '' && Number(f.quantitat) > 0)
  const totalRepartit = filesValides.reduce((acc, f) => acc + Number(f.quantitat), 0)
  const unitatLabel = tipus === 'sitja' ? 'kg' : 'tones'
  const unitatPreuLabel = tipus === 'sitja' ? 'kg' : 'tona'
  const potConfirmar = filesValides.length > 0

  const mutacio = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/logistica/entrada-estoc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipus,
          data,
          repartiment: filesValides.map((f) => ({
            id: Number(f.id),
            quantitat: Number(f.quantitat),
            preuTotal: f.preuValor.trim()
              ? f.preuMode === 'unitat'
                ? Number(f.preuValor) * Number(f.quantitat)
                : Number(f.preuValor)
              : undefined,
            nombreBales: esMagatzemDePalla(f.id) && f.nombreBales.trim() ? Number(f.nombreBales) : undefined,
          })),
          tipusPinsoId: tipus === 'sitja' && tipusPinsoId ? Number(tipusPinsoId) : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en registrar l\'entrada d\'estoc')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.sitges })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.catalegs })
      toastExit('Entrada d\'estoc registrada correctament')
      onRegistrat()
    },
    onError: (err) => toastError(err, 'Error en registrar l\'entrada d\'estoc'),
  })

  const peu = (
    <ModalAccions
      onCancelar={onTancar}
      onConfirmar={() => mutacio.mutate()}
      textConfirmar="Registrar entrada"
      textEnviant="Registrant..."
      enviant={mutacio.isPending}
      disabled={!potConfirmar}
    />
  )

  return (
    <Modal titol="Registrar entrada d'estoc" onTancar={onTancar} mida="lg" peu={peu}>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tipus *</label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleTipusChange('sitja')}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${tipus === 'sitja' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              disabled={mutacio.isPending}
            >
              Sitges (pinso)
            </button>
            <button
              type="button"
              onClick={() => handleTipusChange('magatzem')}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${tipus === 'magatzem' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              disabled={mutacio.isPending}
            >
              Magatzems (farratge)
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Data d&apos;entrada *</label>
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            disabled={mutacio.isPending}
          />
        </div>

        {tipus === 'sitja' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tipus de pinso
              <span className="font-normal text-gray-400"> (opcional — s&apos;aplica a totes les sitges d&apos;aquesta entrada)</span>
            </label>
            <select
              value={tipusPinsoId}
              onChange={(e) => setTipusPinsoId(e.target.value ? Number(e.target.value) : '')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={mutacio.isPending}
            >
              <option value="">Sense canviar</option>
              {tipusPinso.map((t) => (
                <option key={t.id} value={t.id}>{t.codi} — {t.nom}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Repartiment ({unitatLabel})
            <span className="font-normal text-gray-400"> — el preu és opcional (es podrà completar més tard) i es pot indicar com a total o com a preu per {unitatPreuLabel}</span>
          </label>
          <div className="space-y-2">
            {files.map((f, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex gap-2 items-center">
                  <select
                    value={f.id}
                    onChange={(e) => actualitzarFila(idx, 'id', e.target.value)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-base"
                    disabled={mutacio.isPending}
                  >
                    <option value="">Selecciona {tipus === 'sitja' ? 'una sitja' : 'un magatzem'}</option>
                    {opcions.map((o) => (
                      <option key={o.id} value={o.id}>{o.etiqueta}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={f.quantitat}
                    onChange={(e) => actualitzarFila(idx, 'quantitat', e.target.value)}
                    placeholder={unitatLabel}
                    className="w-28 px-3 py-2 border border-gray-300 rounded-lg text-base"
                    disabled={mutacio.isPending}
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={f.preuValor}
                    onChange={(e) => actualitzarFila(idx, 'preuValor', e.target.value)}
                    placeholder={f.preuMode === 'unitat' ? `€/${unitatPreuLabel}` : 'Preu total (€)'}
                    className="w-28 px-3 py-2 border border-gray-300 rounded-lg text-base"
                    disabled={mutacio.isPending}
                  />
                  <div className="flex rounded-lg border border-gray-300 overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() => canviarPreuMode(idx, 'total')}
                      disabled={mutacio.isPending}
                      className={`px-2 py-2 text-xs font-medium ${f.preuMode === 'total' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}
                    >
                      Total
                    </button>
                    <button
                      type="button"
                      onClick={() => canviarPreuMode(idx, 'unitat')}
                      disabled={mutacio.isPending}
                      className={`px-2 py-2 text-xs font-medium ${f.preuMode === 'unitat' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}
                    >
                      €/{unitatPreuLabel}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => eliminarFila(idx)}
                    disabled={files.length === 1 || mutacio.isPending}
                    className="p-2 text-gray-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label="Eliminar fila"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                {f.preuMode === 'unitat' && f.preuValor.trim() && f.quantitat.trim() && (
                  <p className="text-xs text-gray-500 pl-1">
                    = {(Number(f.preuValor) * Number(f.quantitat)).toLocaleString('ca-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € en total
                  </p>
                )}
                {esMagatzemDePalla(f.id) && (
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={f.nombreBales}
                    onChange={(e) => actualitzarFila(idx, 'nombreBales', e.target.value)}
                    placeholder="Nombre de bales (opcional)"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                    disabled={mutacio.isPending}
                  />
                )}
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
            Afegir fila
          </button>
        </div>

        {filesValides.length > 0 && (
          <p className="text-sm text-gray-600 bg-gray-50 rounded-lg px-3 py-2">
            Total a repartir: {totalRepartit.toLocaleString('ca-ES')} {unitatLabel}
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
