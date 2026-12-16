import type { QueryClient } from '@tanstack/react-query'
import { queryKeys } from './queryKeys'

/**
 * Refresca tot el que depèn d'on són els animals i de quins són
 * actius: llistats i fitxes, lots, comptadors de granja/naus/corts i
 * arxiu. S'ha de cridar després de qualsevol alta, moviment o sortida.
 *
 * @param queryClient - Client de React Query
 */
export function invalidarAnimals(queryClient: QueryClient): void {
  for (const queryKey of [
    queryKeys.animals.all,
    queryKeys.lots.all,
    queryKeys.infraestructura.all,
    queryKeys.arxiu.all,
  ]) {
    queryClient.invalidateQueries({ queryKey })
  }
}
