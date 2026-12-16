'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useMoureAnimals } from '@/hooks/useMoureAnimals'
import { useSeleccioAnimals } from '@/hooks/useSeleccioAnimals'
import { queryKeys } from '@/lib/query/queryKeys'
import type { UbicacioAmbJerarquia } from '@/types/infraestructura'
import type { LotResum } from '@/types/lots'
import { SelectorAnimals } from './SelectorAnimals'

type MoureEnGrupProps = {
  /** Animals preseleccionats (arribant des d'Animals o Lots). */
  animalIds: number[]
  ubicacions: UbicacioAmbJerarquia[]
}

/**
 * Mou un grup d'animals a un altre lot, a una altra nau/cort, o totes
 * dues coses alhora. El que no es tria es manté com estava.
 *
 * @param props.animalIds - Animals preseleccionats
 * @param props.ubicacions - Granges amb les seves naus i corts
 *
 * @remarks Nau sense cort: els animals queden assignats a la nau i es
 * poden repartir per corts més endavant (decisió confirmada amb l'usuari).
 * @remarks Control d'accés: canvia de lot, per tant només Admin i
 * Veterinari — gating fet al pare; POST /api/lots/moure torna a validar el rol.
 */
export function MoureEnGrup({ animalIds, ubicacions }: MoureEnGrupProps) {
  const seleccio = useSeleccioAnimals(animalIds)
  const { estat, errorMsg, moureAnimals } = useMoureAnimals()
  const [lotId, setLotId] = useState('')
  const [zonaId, setZonaId] = useState('')
  const [cortId, setCortId] = useState('')

  const { data: lots = [] } = useQuery<LotResum[]>({
    queryKey: queryKeys.lots.llistat,
    queryFn: () => fetch('/api/lots').then((res) => res.json()).then((json) => json.lots),
  })

  const naus = ubicacions.flatMap((u) =>
    u.zones
      .filter((z) => z.tipusZona === 'NAU_ANIMALS')
      .map((z) => ({ ...z, nom: ubicacions.length > 1 ? `${u.nom} · ${z.nom}` : z.nom }))
  )
  const corts = naus.find((z) => String(z.id) === zonaId)?.corts ?? []
  const { seleccionats } = seleccio
  const enviant = estat === 'enviant'

  async function handleMoure() {
    try {
      await moureAnimals({
        animalIds: seleccionats.map((a) => a.id),
        lotDestiId: lotId ? Number(lotId) : undefined,
        cortDestiId: cortId ? Number(cortId) : undefined,
        zonaDestiId: zonaId && !cortId ? Number(zonaId) : undefined,
      })
      seleccio.buidar()
    } catch {
      // L'error ja queda reflectit a errorMsg del hook
    }
  }

  const classeSelect = 'mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-base font-normal'

  return (
    <div className="space-y-4">
      <SelectorAnimals seleccio={seleccio} />

      {seleccionats.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-gray-900">
            Animals seleccionats ({seleccionats.length})
          </h2>
          <ul className="flex gap-2 flex-wrap max-h-48 overflow-y-auto">
            {seleccionats.map((a) => (
              <li key={a.id} className="flex items-center gap-1 pl-2.5 pr-1 py-1 bg-gray-100 rounded-lg text-sm">
                <span className="font-medium text-gray-900">{a.dib}</span>
                <span className="text-gray-500">
                  {[a.nomLot, a.nomZona, a.codiCort].filter(Boolean).join(' · ')}
                </span>
                <button
                  type="button"
                  onClick={() => seleccio.treure(a.id)}
                  className="p-1 text-gray-400 hover:text-red-600"
                  aria-label={`Treure ${a.dib}`}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900">Destí</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block text-sm font-medium text-gray-700">
            Lot
            <select value={lotId} onChange={(e) => setLotId(e.target.value)} className={classeSelect}>
              <option value="">Mantenir el lot actual</option>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>{l.nomLot}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Nau
            <select
              value={zonaId}
              onChange={(e) => {
                setZonaId(e.target.value)
                setCortId('')
              }}
              className={classeSelect}
            >
              <option value="">Mantenir la nau i la cort</option>
              {naus.map((z) => (
                <option key={z.id} value={z.id}>{z.nom}</option>
              ))}
            </select>
          </label>
          {zonaId && (
            <label className="block text-sm font-medium text-gray-700">
              Cort
              <select value={cortId} onChange={(e) => setCortId(e.target.value)} className={classeSelect}>
                <option value="">Sense cort concreta</option>
                {corts.map((c) => (
                  <option key={c.id} value={c.id}>{c.codiCort}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        {errorMsg && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">{errorMsg}</p>
        )}

        <button
          type="button"
          onClick={handleMoure}
          disabled={enviant || seleccionats.length === 0 || (!lotId && !zonaId)}
          className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium
                     rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {enviant ? 'Movent...' : `Moure (${seleccionats.length})`}
        </button>
      </div>
    </div>
  )
}
