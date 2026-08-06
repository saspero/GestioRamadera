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
export type DimensioCost = 'animal' | 'lot' | 'cobert' | 'granja'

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
  /** Nombre d'animals diferents implicats en el període (1 si dimensio === 'animal'). */
  capBestiar: number
}

/** Fila de la comparativa entre lots seleccionats. */
export type CostComparativaLot = {
  lotId: number
  nomLot: string
  costAdquisicio: number
  costSanitari: number
  costAlimentacio: number
  costTotal: number
  capBestiar: number
  /** costTotal / capBestiar — permet comparar lots de mides diferents. 0 si capBestiar és 0. */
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
  capBestiar: number
  costPerAnimal: number
  alimentacioEstimada: boolean
}
