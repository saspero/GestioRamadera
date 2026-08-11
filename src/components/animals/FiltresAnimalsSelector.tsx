'use client'

import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/queryKeys'
import type { FiltresAnimals } from '@/types/animals-extra'

export type ValorsFiltre = {
  ubicacioId: number | null
  zonaId: number | null
  cortId: number | null
  lotId: number | null
  enSupressio: boolean
}

type FiltresAnimalsProps = {
  valors: ValorsFiltre
  onChange: (valors: ValorsFiltre) => void
}

/**
 * Desplegables de filtre en cascada: Granja → Cobert → Cort, i Lot
 * en paral·lel.
 *
 * @param props.valors - Valors actuals dels quatre filtres
 * @param props.onChange - Callback cridat en canviar qualsevol filtre
 * @returns Quatre desplegables (Lot no depèn de Granja/Cobert/Cort)
 *
 * @remarks "Cobert" és el terme que fa servir l'usuari per al que el
 * codi anomena Zona/Nau (Bloc 4, agost 2026) — el tipus de dades no
 * s'ha renombrat, només l'etiqueta visible.
 * @remarks MIGRACIÓ REACT QUERY: useQuery en comptes de
 * fetch+useEffect. Amb staleTime de 30s (configuració per defecte
 * del QueryProvider), si l'usuari obre i tanca la taula d'animals
 * diverses vegades en poc temps, els catàlegs no es tornen a
 * demanar.
 * @remarks Els filtres funcionen sobre les dades ja carregades a la
 * pàgina pare — aquest component només gestiona els valors
 * seleccionats; el filtratge real es fa a TaulaAnimals.
 */
export function FiltresAnimalsSelector({ valors, onChange }: FiltresAnimalsProps) {
  const { data: filtres = { ubicacions: [], zones: [], corts: [], lots: [] } } = useQuery<FiltresAnimals>({
    queryKey: queryKeys.animals.filtres,
    queryFn: () => fetch('/api/animals/filtres').then((res) => res.json()),
  })

  const zonesFiltrades = valors.ubicacioId
    ? filtres.zones.filter((z) => z.ubicacioId === valors.ubicacioId)
    : filtres.zones

  const cortsFiltrades = valors.zonaId
    ? filtres.corts.filter((c) => c.zonaId === valors.zonaId)
    : filtres.corts

  function handleUbicacioChange(value: string) {
    const nouUbicacioId = value ? Number(value) : null
    const zonaActualValida = filtres.zones.find(
      (z) => z.id === valors.zonaId && z.ubicacioId === nouUbicacioId
    )
    const nouZonaId = zonaActualValida ? valors.zonaId : null
    const cortActualValida = filtres.corts.find(
      (c) => c.id === valors.cortId && c.zonaId === nouZonaId
    )
    onChange({
      ...valors,
      ubicacioId: nouUbicacioId,
      zonaId: nouZonaId,
      cortId: cortActualValida ? valors.cortId : null,
    })
  }

  function handleZonaChange(value: string) {
    const nouZonaId = value ? Number(value) : null
    const cortActualValida = filtres.corts.find(
      (c) => c.id === valors.cortId && c.zonaId === nouZonaId
    )
    onChange({ ...valors, zonaId: nouZonaId, cortId: cortActualValida ? valors.cortId : null })
  }

  return (
    <div className="flex flex-wrap gap-2">
      <select
        value={valors.ubicacioId ?? ''}
        onChange={(e) => handleUbicacioChange(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
      >
        <option value="">Totes les granges</option>
        {filtres.ubicacions.map((u) => (
          <option key={u.id} value={u.id}>{u.nom}</option>
        ))}
      </select>

      <select
        value={valors.zonaId ?? ''}
        onChange={(e) => handleZonaChange(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
      >
        <option value="">Tots els coberts</option>
        {zonesFiltrades.map((z) => (
          <option key={z.id} value={z.id}>{z.nom}</option>
        ))}
      </select>

      <select
        value={valors.cortId ?? ''}
        onChange={(e) =>
          onChange({ ...valors, cortId: e.target.value ? Number(e.target.value) : null })
        }
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
      >
        <option value="">Totes les corts</option>
        {cortsFiltrades.map((c) => (
          <option key={c.id} value={c.id}>{c.nom}</option>
        ))}
      </select>

      <select
        value={valors.lotId ?? ''}
        onChange={(e) =>
          onChange({ ...valors, lotId: e.target.value ? Number(e.target.value) : null })
        }
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
      >
        <option value="">Tots els lots</option>
        {filtres.lots.map((l) => (
          <option key={l.id} value={l.id}>{l.nom}</option>
        ))}
      </select>

      <label className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white cursor-pointer">
        <input
          type="checkbox"
          checked={valors.enSupressio}
          onChange={(e) => onChange({ ...valors, enSupressio: e.target.checked })}
        />
        En supressió
      </label>
    </div>
  )
}
