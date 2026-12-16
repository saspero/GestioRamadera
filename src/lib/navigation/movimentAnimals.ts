/** Pestanyes de la pantalla Moviment Animals. */
export type TabMoviment = 'altes' | 'moviments' | 'sortides'

/**
 * Construeix l'enllaç a Moviment Animals, l'únic lloc on es fan altes,
 * moviments i sortides. La resta de pantalles (Animals, Lots) hi
 * porten amb els animals ja seleccionats.
 *
 * @param tab - Pestanya a obrir
 * @param animalIds - Animals a preseleccionar, opcional
 * @returns Ruta relativa, per exemple `/moviment-animals?tab=sortides&animals=3,8`
 */
export function enllacMovimentAnimals(tab: TabMoviment, animalIds: number[] = []): string {
  const base = `/moviment-animals?tab=${tab}`
  return animalIds.length > 0 ? `${base}&animals=${animalIds.join(',')}` : base
}

/**
 * Llegeix els paràmetres creats per `enllacMovimentAnimals`.
 *
 * @param params - Paràmetres de la URL
 * @returns Pestanya (per defecte 'moviments') i ids vàlids, sense repetits
 */
export function llegirMovimentAnimals(params: { get(nom: string): string | null }): {
  tab: TabMoviment
  animalIds: number[]
} {
  const tab = params.get('tab')
  const animalIds = (params.get('animals') ?? '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
  return {
    tab: tab === 'altes' || tab === 'sortides' ? tab : 'moviments',
    animalIds: Array.from(new Set(animalIds)),
  }
}
