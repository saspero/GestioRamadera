'use client'

import { useState, useEffect } from 'react'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { formatNumber, formatDate } from '@/lib/format'
import { PaginacioControls } from '@/components/ui/PaginacioControls'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import { ModalEditarConsum } from '@/components/logistica/ModalEditarConsum'
import type { ConsumHistorial, EntradaPendent, TipusOrigen } from '@/types/logistica'

const MIDA_PAGINA = 25

function fa3Mesos(): string {
  const d = new Date()
  d.setMonth(d.getMonth() - 3)
  return d.toISOString().slice(0, 10)
}
function avui(): string {
  return new Date().toISOString().slice(0, 10)
}

/**
 * Pestanya "Historial" del mòdul Magatzems: tots els consums (pinso
 * de sitja + farratge/palla de magatzem) dins d'un rang de dates,
 * amb origen, tipus de producte (Ex: "Palla"), destí (nau/pastura) i
 * cost — per saber on i quan s'ha fet cada consum.
 *
 * @remarks PAGINACIÓ REAL (agost 2026, FIX): abans el rang de dates
 * era l'únic paràmetre enviat al backend — el filtre de tipus
 * d'origen i el cercador de text es resolien al client assumint un
 * dataset petit, una assumpció que deixa de complir-se amb rangs
 * amplis en una granja amb molt volum. Ara tipusOrigen, cerca i la
 * paginació (LIMIT/OFFSET) també viatgen al backend.
 * @remarks Control d'accés: Admin i Treballador. Veterinari sense
 * accés a tot el mòdul (ja filtrat a la pàgina pare).
 */
export function TaulaHistorialConsums() {
  const queryClient = useQueryClient()
  const [dataInici, setDataInici] = useState(fa3Mesos())
  const [dataFi, setDataFi] = useState(avui())
  const [tipusOrigen, setTipusOrigen] = useState<'Tots' | TipusOrigen>('Tots')
  const [cerca, setCerca] = useState('')
  const [cercaDebounced, setCercaDebounced] = useState('')
  const [pagina, setPagina] = useState(1)
  const [consumAEditar, setConsumAEditar] = useState<ConsumHistorial | null>(null)

  const potConsultar = dataInici !== '' && dataFi !== '' && dataInici <= dataFi

  useEffect(() => {
    const timeout = setTimeout(() => setCercaDebounced(cerca), 250)
    return () => clearTimeout(timeout)
  }, [cerca])

  useEffect(() => {
    setPagina(1)
  }, [dataInici, dataFi, tipusOrigen, cercaDebounced])

  const queryParams = {
    dataInici,
    dataFi,
    tipusOrigen,
    cerca: cercaDebounced,
    pagina,
    midaPagina: MIDA_PAGINA,
  }

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.logistica.historial(queryParams),
    queryFn: () => {
      const sp = new URLSearchParams({ dataInici, dataFi, pagina: String(pagina), midaPagina: String(MIDA_PAGINA) })
      if (tipusOrigen !== 'Tots') sp.set('tipusOrigen', tipusOrigen)
      if (cercaDebounced) sp.set('cerca', cercaDebounced)
      return fetch(`/api/logistica/historial?${sp.toString()}`).then((res) => res.json())
    },
    enabled: potConsultar,
    placeholderData: keepPreviousData,
  })

  const dadesPagina: ConsumHistorial[] = data?.historial ?? []
  const totalFiles: number = data?.total ?? 0
  const totalPagines = Math.max(1, Math.ceil(totalFiles / MIDA_PAGINA))

  const eliminarMutacio = useMutation({
    mutationFn: async (consum: ConsumHistorial) => {
      const res = await fetch(`/api/logistica/consum/${consum.tipusOrigen}/${consum.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en eliminar el consum')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['logistica', 'historial'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.sitges })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      toastExit('Consum eliminat')
    },
    onError: (err) => toastError(err, 'Error en eliminar el consum'),
  })

  function handleEliminar(consum: ConsumHistorial) {
    if (window.confirm(`Eliminar aquest consum de ${consum.nomOrigen}? L'estoc es restaurarà.`)) {
      eliminarMutacio.mutate(consum)
    }
  }


  return (
    <div className="space-y-4">
      <EntradesPendentsPreu />

      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Des de</label>
            <input
              type="date"
              value={dataInici}
              onChange={(e) => setDataInici(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fins a</label>
            <input
              type="date"
              value={dataFi}
              onChange={(e) => setDataFi(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            />
          </div>
        </div>

        <CercadorRapid valor={cerca} onChange={setCerca} placeholder="Cercar per origen, tipus o destí..." />

        <div className="flex gap-2">
          {(['Tots', 'sitja', 'magatzem'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTipusOrigen(t)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${tipusOrigen === t ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              {t === 'Tots' ? 'Tots' : t === 'sitja' ? 'Sitges' : 'Magatzems'}
            </button>
          ))}
        </div>
      </div>

      {!potConsultar ? (
        <p className="text-sm text-gray-400">Selecciona un rang de dates vàlid per veure l&apos;historial.</p>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-2 font-medium">Data</th>
                <th className="px-4 py-2 font-medium">Origen</th>
                <th className="px-4 py-2 font-medium">Tipus</th>
                <th className="px-4 py-2 font-medium">Destí</th>
                <th className="px-4 py-2 font-medium text-right">Quantitat</th>
                <th className="px-4 py-2 font-medium text-right">Cost</th>
                <th className="px-4 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-gray-500">Carregant...</td>
                </tr>
              ) : dadesPagina.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-gray-500">Cap consum registrat en aquest període.</td>
                </tr>
              ) : (
                dadesPagina.map((h) => (
                  <tr key={`${h.tipusOrigen}-${h.id}`} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-2.5 text-gray-700">{formatDate(h.data)}</td>
                    <td className="px-4 py-2.5 font-medium text-gray-900">{h.nomOrigen}</td>
                    <td className="px-4 py-2.5 text-gray-700">{h.tipusProducte ?? '—'}</td>
                    <td className="px-4 py-2.5 text-gray-700">{h.nomDesti}</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">
                      {formatNumber(h.quantitat, h.unitat === 'kg' ? 1 : 3)} {h.unitat}
                    </td>
                    <td className="px-4 py-2.5 text-right text-gray-700">
                      {h.costTotal !== null ? `${formatNumber(h.costTotal, 2)} €` : '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1 justify-end">
                        <button
                          onClick={() => setConsumAEditar(h)}
                          className="p-1.5 rounded-lg hover:bg-gray-100"
                          aria-label={`Editar consum de ${h.nomOrigen}`}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleEliminar(h)}
                          disabled={eliminarMutacio.isPending}
                          className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-red-600 disabled:opacity-50"
                          aria-label={`Eliminar consum de ${h.nomOrigen}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <PaginacioControls
            paginaActual={pagina}
            totalPagines={totalPagines}
            totalFiles={totalFiles}
            onAnterior={() => setPagina((p) => Math.max(1, p - 1))}
            onSeguent={() => setPagina((p) => Math.min(totalPagines, p + 1))}
          />
        </div>
      )}

      {consumAEditar && (
        <ModalEditarConsum
          consum={consumAEditar}
          onTancar={() => setConsumAEditar(null)}
          onDesat={() => setConsumAEditar(null)}
        />
      )}
    </div>
  )
}

/** Fila per completar el preu d'una entrada pendent, amb el seu propi camp i mutació. */
function FilaEntradaPendent({ entrada }: { entrada: EntradaPendent }) {
  const queryClient = useQueryClient()
  const [preuTotal, setPreuTotal] = useState('')

  const mutacio = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/logistica/entrades-pendents/${entrada.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preuTotal: Number(preuTotal) }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en completar el preu')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.entradesPendents })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.sitges })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      queryClient.invalidateQueries({ queryKey: ['logistica', 'historial'] })
      toastExit(`Preu completat per a ${entrada.nomOrigen}`)
    },
    onError: (err) => toastError(err, 'Error en completar el preu'),
  })

  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <div>
        <p className="font-medium text-gray-900">{entrada.nomOrigen}</p>
        <p className="text-xs text-gray-500">
          {formatDate(entrada.data)} · {formatNumber(entrada.quantitat)} {entrada.unitat}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step="0.01"
          value={preuTotal}
          onChange={(e) => setPreuTotal(e.target.value)}
          placeholder="Preu pagat (€)"
          className="w-32 px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          disabled={mutacio.isPending}
        />
        <button
          type="button"
          onClick={() => mutacio.mutate()}
          disabled={!preuTotal.trim() || Number(preuTotal) <= 0 || mutacio.isPending}
          className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium
                     rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {mutacio.isPending ? 'Desant...' : 'Completar'}
        </button>
      </div>
    </li>
  )
}

/**
 * Entrades d'estoc registrades sense preu, amb un camp per completar-lo
 * directament — repercuteix el preu al preu mitjà de la sitja/magatzem
 * i als consums ja registrats des de la data d'aquella entrada (veure
 * completarPreuEntrada, src/lib/db/queries/logistica.ts).
 */
function EntradesPendentsPreu() {
  const { data: entrades = [] } = useQuery<EntradaPendent[]>({
    queryKey: queryKeys.logistica.entradesPendents,
    queryFn: () =>
      fetch('/api/logistica/entrades-pendents').then((res) => res.json()).then((j) => j.entrades ?? []),
  })

  if (entrades.length === 0) return null

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <h2 className="text-sm font-semibold text-gray-900 mb-2">
        Entrades pendents de preu ({entrades.length})
      </h2>
      <ul className="divide-y divide-gray-100">
        {entrades.map((e) => (
          <FilaEntradaPendent key={`${e.tipus}-${e.id}`} entrada={e} />
        ))}
      </ul>
    </div>
  )
}
