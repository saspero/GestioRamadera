'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { formatNumber, formatDate } from '@/lib/format'
import { PaginacioControls } from '@/components/ui/PaginacioControls'
import { usePaginacio } from '@/hooks/usePaginacio'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { queryKeys } from '@/lib/query/queryKeys'
import type { ConsumHistorial, TipusOrigen } from '@/types/logistica'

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
 * @remarks El filtre de tipus d'origen i el cercador de text es
 * resolen al client (mateix criteri que costos.ts: volum de dades
 * petit per a una sola granja) — només el rang de dates es passa al
 * backend, ja que és el que limita realment la mida del dataset.
 * @remarks Control d'accés: Admin i Treballador. Veterinari sense
 * accés a tot el mòdul (ja filtrat a la pàgina pare).
 */
export function TaulaHistorialConsums() {
  const [dataInici, setDataInici] = useState(fa3Mesos())
  const [dataFi, setDataFi] = useState(avui())
  const [tipusOrigen, setTipusOrigen] = useState<'Tots' | TipusOrigen>('Tots')
  const [cerca, setCerca] = useState('')

  const potConsultar = dataInici !== '' && dataFi !== '' && dataInici <= dataFi

  const { data: historial = [], isFetching } = useQuery<ConsumHistorial[]>({
    queryKey: queryKeys.logistica.historial(dataInici, dataFi),
    queryFn: () =>
      fetch(`/api/logistica/historial?dataInici=${dataInici}&dataFi=${dataFi}`)
        .then((res) => res.json())
        .then((j) => j.historial ?? []),
    enabled: potConsultar,
  })

  const cercaNormalitzada = cerca.trim().toLowerCase()
  const filesFiltrades = historial.filter((h) => {
    if (tipusOrigen !== 'Tots' && h.tipusOrigen !== tipusOrigen) return false
    if (!cercaNormalitzada) return true
    return (
      h.nomOrigen.toLowerCase().includes(cercaNormalitzada) ||
      h.nomDesti.toLowerCase().includes(cercaNormalitzada) ||
      (h.tipusProducte?.toLowerCase().includes(cercaNormalitzada) ?? false)
    )
  })

  const { dadesPagina, paginaActual, totalPagines, totalFiles, paginaAnterior, paginaSeguent } =
    usePaginacio(filesFiltrades, 25)

  return (
    <div className="space-y-4">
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
              </tr>
            </thead>
            <tbody>
              {isFetching ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-gray-500">Carregant...</td>
                </tr>
              ) : dadesPagina.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-gray-500">Cap consum registrat en aquest període.</td>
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
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <PaginacioControls
            paginaActual={paginaActual}
            totalPagines={totalPagines}
            totalFiles={totalFiles}
            onAnterior={paginaAnterior}
            onSeguent={paginaSeguent}
          />
        </div>
      )}
    </div>
  )
}
