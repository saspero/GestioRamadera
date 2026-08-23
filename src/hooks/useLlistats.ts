'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type {
  CrearLlistatInput,
  DefinicioCampLlistat,
  DefinicioLlistat,
  DefinicioOrigenLlistat,
  LlistatDesat,
  LlistatResum,
  OrigenLlistat,
  ResultatLlistat,
} from '@/types/llistats'

type RespostaCatalegs = {
  origens: DefinicioOrigenLlistat[]
  cataleg: Partial<Record<OrigenLlistat, DefinicioCampLlistat[]>>
}

/**
 * Catàleg de camps disponibles (ja filtrat pel rol al servidor).
 */
export function useCatalegLlistats() {
  return useQuery<RespostaCatalegs>({
    queryKey: queryKeys.llistats.catalegs,
    queryFn: () => fetch('/api/llistats/catalegs').then((res) => res.json()),
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * Llistats desats del tenant (metadades — nom, origen, dates).
 */
export function useLlistatsDesats() {
  return useQuery<LlistatResum[]>({
    queryKey: queryKeys.llistats.desats,
    queryFn: () =>
      fetch('/api/llistats')
        .then((res) => res.json())
        .then((json) => json.llistats),
  })
}

/**
 * Definició completa d'un llistat desat, per obrir-lo a l'editor.
 * @param id - null quan es construeix un llistat nou (no fa cap petició)
 */
export function useDefinicioLlistat(id: number | null) {
  return useQuery<LlistatDesat>({
    queryKey: queryKeys.llistats.definicio(id ?? -1),
    queryFn: () => fetch(`/api/llistats/${id}`).then((res) => res.json()),
    enabled: id !== null,
  })
}

/**
 * Previsualització en viu (o font de dades per a l'exportació, amb
 * `pagina: undefined` i `midaPagina` alta).
 *
 * @remarks Deshabilitada mentre no hi hagi cap columna seleccionada
 * (definicio.columnes.length === 0) — evita cridar l'API amb una
 * definició encara incompleta.
 */
export function usePrevisualitzacioLlistat(
  definicio: DefinicioLlistat,
  pagina: number,
  midaPagina = 20,
  habilitat = true
) {
  return useQuery<ResultatLlistat>({
    queryKey: queryKeys.llistats.previsualitzacio({
      origen: definicio.origen,
      columnes: definicio.columnes,
      filtres: definicio.filtres,
      ordre: definicio.ordre,
      pagina,
    }),
    queryFn: () =>
      fetch('/api/llistats/previsualitzar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...definicio, pagina, midaPagina }),
      }).then(async (res) => {
        const json = await res.json()
        if (!res.ok) throw new Error(json.error ?? 'Error en previsualitzar el llistat')
        return json
      }),
    enabled: habilitat && definicio.columnes.length > 0,
    placeholderData: (dadesAnteriors) => dadesAnteriors,
  })
}

/**
 * Desa un llistat: crea'n un de nou (POST) si `id` és null, o
 * actualitza l'existent (PATCH) si no.
 */
export function useDesarLlistat(id: number | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: CrearLlistatInput) => {
      const res = await fetch(id ? `/api/llistats/${id}` : '/api/llistats', {
        method: id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en desar el llistat')
      return json as { id?: number; ok?: boolean }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.llistats.desats })
      if (id !== null) {
        queryClient.invalidateQueries({ queryKey: queryKeys.llistats.definicio(id) })
      }
      toastExit(id ? 'Llistat actualitzat' : 'Llistat desat')
    },
    onError: (err) => toastError(err, 'Error en desar el llistat'),
  })
}

export function useEliminarLlistat() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/llistats/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const json = await res.json()
        throw new Error(json.error ?? 'Error en eliminar el llistat')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.llistats.desats })
      toastExit('Llistat eliminat')
    },
    onError: (err) => toastError(err, 'Error en eliminar el llistat'),
  })
}
