import type { EstatAlerta } from '@/types/logistica'

/**
 * Tipus de resposta del Dashboard, consolidats en un únic endpoint.
 *
 * @remarks Cada bloc és opcional (`?`) perquè el backend només inclou
 * els blocs corresponents al rol de l'usuari autenticat (veure
 * src/app/api/dashboard/route.ts). Un bloc absent significa "aquest
 * rol no hi té accés", no "sense dades".
 */
export type DashboardResponse = {
  totalAnimals?: TotalAnimalsBlock
  lotsActius?: LotActiuBlock[]
  estocMagatzems?: EstocMagatzemBlock[]
  animalsEnSupressio?: AnimalEnSupressioBlock[]
  alertesEstoc?: AlertaEstocBlock[]
  ultimesBaixes?: BaixaRecentBlock[]
  distribucioSalut?: DistribucioSalutBlock[]
}

/** Total d'animals actius a l'explotació. */
export type TotalAnimalsBlock = {
  total: number
}

/**
 * Resum d'un lot actiu: consum mitjà de pinso repartit proporcionalment
 * i dies transcorreguts des de la creació del lot.
 */
export type LotActiuBlock = {
  lotId: number
  nomLot: string
  nombreAnimals: number
  /** Dies des de l'entrada a la granja (MIN de `distribucio_animals.data_entrada` dels animals actius del lot) — no des de la creació de la fila del lot. */
  diesDesDeEntrada: number
  /** Consum mitjà de pinso en kg/dia, repartit proporcionalment per animal actiu a la zona. Null si no hi ha dades de consum. */
  consumMitjaKgDia: number | null
}

/**
 * Estat d'estoc d'una sitja o magatzem de farratge.
 * @remarks estatAlerta: grafia del domini `EstatAlerta` ('Normal'/'Baix'/
 * 'Esgotat'), la mateixa que emet la vista v_estoc_magatzems des de la
 * migració 14_migracio_magatzems_granja_directa.sql (fix agost 2026 —
 * abans es declarava en majúscules i no coincidia mai amb el valor
 * real de la vista, trencant el filtre d'alertes i els badges).
 * @remarks capacitat/percentatgeOcupacio (agost 2026, Bloc 5): afegits
 * perquè el Dashboard pugui mostrar i ordenar per % d'ocupació. Poden
 * ser null si el magatzem/sitja no té capacitat màxima definida — en
 * aquest cas el percentatge no es pot calcular.
 */
export type EstocMagatzemBlock = {
  id: number
  nom: string
  tipus: 'sitja' | 'magatzem'
  estocActual: number
  unitat: 'kg' | 'tones'
  capacitat: number | null
  /** Percentatge d'ocupació (0-100), arrodonit. Null si no hi ha capacitat definida. */
  percentatgeOcupacio: number | null
  estatAlerta: EstatAlerta
}

/** Animal amb bloqueig comercial actiu per període de supressió. */
export type AnimalEnSupressioBlock = {
  animalId: number
  dib: string
  nomMedicament: string
  dataAlliberament: string
  diesRestants: number
}

/** Alerta d'estoc baix o esgotat (subconjunt crític d'EstocMagatzemBlock). */
export type AlertaEstocBlock = EstocMagatzemBlock

/** Baixa recent (venda o mort) per al resum del Dashboard. */
export type BaixaRecentBlock = {
  animalId: number
  dib: string
  motiu: 'Venda' | 'Mort'
  dataBaixa: string
}

/** Recompte d'animals actius agrupats per estat de salut. */
export type DistribucioSalutBlock = {
  estatSalut: 'Sa' | 'En tractament' | 'Observació' | 'Crític'
  total: number
}
