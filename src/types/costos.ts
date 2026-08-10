/**
 * Dimensió per la qual es pot consultar el cost: animal, lot, cobert
 * o granja (ubicació).
 * @remarks "Cobert" és el terme que fa servir l'usuari per al que el
 * codi anomena Zona/Nau (mateix criteri que
 * `FiltresAnimalsSelector.tsx`, Bloc 4 agost 2026) — el tipus de
 * dades no es renombra, només l'etiqueta visible.
 * @remarks El cost sanitari i el cost d'adquisició són sempre exactes
 * (directes per animal: `tractaments.cost_calculat` i
 * `animals.preu_compra`). El cost d'alimentació és exacte a nivell de
 * GRANJA i de COBERT (els consums es registren directament per
 * zona/cobert, que pertany a una única granja) — només a nivell
 * d'ANIMAL i de LOT és una ESTIMACIÓ (cost del cobert repartit
 * proporcionalment segons els dies que cada animal hi va estar
 * distribuït). Vegeu `alimentacioEstimada`.
 */
export type DimensioCost = 'granja' | 'lot' | 'cobert' | 'animal'

/** Resum de cost per a una dimensió i un element concrets, en un període. */
export type ResumCostos = {
  dimensio: DimensioCost
  id: number
  dataInici: string
  dataFi: string
  /** Preu de compra dels animals entrats dins el període (agost 2026, alta massiva). Sempre exacte. */
  costAdquisicio: number
  costSanitari: number
  costAlimentacio: number
  costTotal: number
  /** TRUE si costAlimentacio és una estimació repartida (dimensio === 'animal' | 'lot'). */
  alimentacioEstimada: boolean
  /** Nombre d'animals diferents implicats en el període (1 si dimensio === 'animal') — inclou els donats de baixa. */
  capBestiar: number
  /**
   * Nombre d'animals que continuen actius (agost 2026) — subconjunt
   * de `capBestiar` que exclou els donats de baixa durant el
   * període. És el divisor real de `costPerAnimal`.
   */
  capBestiarActiu: number
  /**
   * Cost mitjà per vedell (agost 2026): `costTotal / capBestiarActiu`,
   * NO `/ capBestiar`. Si hi ha hagut baixes dins el període, el seu
   * cost acumulat fins al moment de la baixa (adquisició + sanitari +
   * la part proporcional d'alimentació) ja és dins `costTotal` — en
   * dividir només entre els animals que continuen (`capBestiarActiu`),
   * aquest cost s'imputa efectivament a la resta del lot/cobert/granja.
   * 0 si `capBestiarActiu` és 0 (no en queda cap d'actiu).
   */
  costPerAnimal: number
}

/** Fila de la comparativa entre lots seleccionats. */
export type CostComparativaLot = {
  lotId: number
  nomLot: string
  costAdquisicio: number
  costSanitari: number
  costAlimentacio: number
  costTotal: number
  /** Nombre d'animals diferents implicats en el període — inclou els donats de baixa. */
  capBestiar: number
  /** Nombre d'animals que continuen actius — divisor real de `costPerAnimal` (agost 2026). */
  capBestiarActiu: number
  /** costTotal / capBestiarActiu — imputa el cost de les baixes a la resta del lot. 0 si capBestiarActiu és 0. */
  costPerAnimal: number
  alimentacioEstimada: boolean
}

/** Fila de la comparativa any a any per a una dimensió/element concrets. */
export type CostComparativaAny = {
  any: number
  costAdquisicio: number
  costSanitari: number
  costAlimentacio: number
  costTotal: number
  /** Nombre d'animals diferents implicats en el període — inclou els donats de baixa. */
  capBestiar: number
  /** Nombre d'animals que continuen actius — divisor real de `costPerAnimal` (agost 2026). */
  capBestiarActiu: number
  /** costTotal / capBestiarActiu — imputa el cost de les baixes a la resta del lot/cobert/granja. 0 si capBestiarActiu és 0. */
  costPerAnimal: number
  alimentacioEstimada: boolean
}
