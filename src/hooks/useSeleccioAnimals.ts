'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/queryKeys'
import type { AnimalActiu } from '@/types/db'

export type SeleccioAnimals = {
  /** Tots els animals actius. */
  animals: AnimalActiu[]
  /** Animals triats que continuen actius, ordenats per DIB. */
  seleccionats: AnimalActiu[]
  afegir: (ids: number[]) => void
  treure: (id: number) => void
  buidar: () => void
}

/**
 * Selecció d'animals compartida per "Moure en grup" i "Sortides" de
 * Moviment Animals.
 *
 * @param inicials - Ids preseleccionats (arribant des d'Animals o Lots)
 * @returns Animals actius, selecció actual i accions per modificar-la
 *
 * @remarks `seleccionats` surt sempre de creuar els ids amb els animals
 * actius: un animal que ja ha sortit desapareix sol de la selecció en
 * refrescar-se el llistat i no es pot tornar a enviar.
 */
export function useSeleccioAnimals(inicials: number[] = []): SeleccioAnimals {
  const [ids, setIds] = useState<number[]>(inicials)

  const { data: animals = [] } = useQuery<AnimalActiu[]>({
    queryKey: queryKeys.animals.llistat(''),
    queryFn: () => fetch('/api/animals').then((res) => res.json()).then((j) => j.animals ?? []),
  })

  const seleccionats = useMemo(() => {
    const triats = new Set(ids)
    return animals.filter((a) => triats.has(a.id)).sort((a, b) => a.dib.localeCompare(b.dib))
  }, [animals, ids])

  return {
    animals,
    seleccionats,
    afegir: (nous) => setIds((prev) => Array.from(new Set([...prev, ...nous]))),
    treure: (id) => setIds((prev) => prev.filter((x) => x !== id)),
    buidar: () => setIds([]),
  }
}
