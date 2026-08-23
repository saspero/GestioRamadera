import type { Rol } from './db'

/**
 * Origen (entitat base) d'un llistat: determina "una fila = un X".
 * @remarks 'estoc' és Admin-únicament (mateix criteri que "Logística
 * — Estoc magatzems" a docs/04_seguretat_i_rols.md).
 */
export type OrigenLlistat =
  | 'animals'
  | 'tractaments'
  | 'baixes'
  | 'registre_pes'
  | 'registre_llet'
  | 'estoc'

export type TipusCampLlistat = 'text' | 'numero' | 'data' | 'booleà' | 'enum'

export type OperadorFiltreLlistat =
  | 'igual'
  | 'diferent'
  | 'conte'
  | 'mes_gran'
  | 'mes_petit'
  | 'entre'
  | 'es_un_de'
  | 'es_buit'
  | 'no_es_buit'

/**
 * Definició d'un camp disponible al catàleg — metadada pura, sense
 * cap fragment SQL (segura d'importar des del client).
 */
export type DefinicioCampLlistat = {
  key: string
  label: string
  grup: string
  tipus: TipusCampLlistat
  valorsEnum?: string[]
  /** @default true */
  filtrable?: boolean
  /** @default true */
  ordenable?: boolean
}

export type DefinicioOrigenLlistat = {
  key: OrigenLlistat
  label: string
  descripcio: string
  rolsPermesos: Rol[]
}

export type FiltreLlistat = {
  camp: string
  operador: OperadorFiltreLlistat
  /** Absent per a 'es_buit'/'no_es_buit'. Array per a 'entre' (2 valors) i 'es_un_de' (N valors). */
  valor?: string | number | boolean | (string | number)[]
}

export type OrdreLlistat = {
  camp: string
  direccio: 'asc' | 'desc'
}

/**
 * Definició d'un llistat, tant si ja està desat (té `id`) com si
 * s'està construint/previsualitzant sense desar encara.
 */
export type DefinicioLlistat = {
  origen: OrigenLlistat
  columnes: string[]
  filtres: FiltreLlistat[]
  ordre: OrdreLlistat | null
}

export type LlistatDesat = DefinicioLlistat & {
  id: number
  nom: string
  descripcio: string | null
  creatPerNom: string | null
  creatEl: string
  actualitzatEl: string
}

export type LlistatResum = {
  id: number
  nom: string
  descripcio: string | null
  origen: OrigenLlistat
  creatPerNom: string | null
  creatEl: string
  actualitzatEl: string
}

export type CrearLlistatInput = DefinicioLlistat & {
  nom: string
  descripcio?: string
}

export type ActualitzarLlistatInput = CrearLlistatInput

/** Resultat d'executar una definició de llistat (previsualització o exportació). */
export type ResultatLlistat = {
  files: Record<string, string | number | boolean | null>[]
  total: number
}
