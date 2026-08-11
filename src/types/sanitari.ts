/**
 * Medicament de l'inventari sanitari (una entrada d'estoc/compra).
 * @remarks nomMedicament/principiActiu/posologiaStandard/diesSupressio
 * són dades del catàleg (medicaments_cataleg), incloses aquí via
 * JOIN per conveniència de la UI.
 * @remarks Model d'estoc (juliol 2026, migració
 * 13_migracio_estoc_unitats_medicaments.sql): l'estoc total ja no
 * s'introdueix a mà — es calcula com `nombreUnitats × quantitatPerUnitat`
 * i es retorna ja calculat a `quantitatEstocTotal`. `nombreUnitats`
 * pot tenir decimals després de consumir una dosi parcial d'una
 * unitat (Ex: 9,4 ampolles de 50ml restants).
 */
export type Medicament = {
  id: number
  medicamentCatalegId: number
  nomMedicament: string
  principiActiu: string
  lot: string
  nombreUnitats: number
  unitatPaquet: string
  quantitatPerUnitat: number
  unitatContingut: string
  /** Calculat: nombreUnitats × quantitatPerUnitat. Mai s'envia al backend, només es rep. */
  quantitatEstocTotal: number
  posologiaStandard: string | null
  preuCompra: number
  diesSupressio: number
  /** TRUE si aquesta entrada és una barreja creada a partir d'altres medicaments (agost 2026). */
  esBarreja: boolean
  /** Només poblat per a barreges: medicaments origen i quantitat utilitzada de cadascun. */
  components?: ComponentBarreja[] | null
}

/** Component d'una barreja de medicaments — un medicament origen i la quantitat que s'hi va utilitzar. */
export type ComponentBarreja = {
  nomMedicament: string
  quantitatUtilitzada: number
  unitatContingut: string
}

/**
 * Payload per crear una barreja ("porro") a partir de l'estoc de
 * diversos medicaments existents.
 * @remarks `diesSupressio` NO forma part de l'input — el calcula
 * sempre el servidor com el màxim dels medicaments origen, per
 * seguretat clínica (mai es pot subestimar el període d'espera).
 */
export type CrearBarrejaMedicamentInput = {
  nomMedicament: string
  lot: string
  nombreUnitats: number
  unitatPaquet: string
  posologiaStandard?: string
  components: { medicamentOrigenId: number; quantitatUtilitzada: number }[]
}

/**
 * Dades mestres d'un medicament del catàleg (nom, principi actiu,
 * posologia, dies de supressió) — separades de l'estoc des de
 * juliol 2026.
 */
export type MedicamentCataleg = {
  id: number
  nomMedicament: string
  principiActiu: string
  posologiaStandard: string | null
  diesSupressio: number
}

/** Unitats disponibles per a la dosi d'un tractament (juliol 2026, desplegable). */
export type UnitatDosi = 'ml' | 'g' | 'mg' | 'unitats' | 'cc'

/**
 * Motiu d'eliminació d'un tractament (juliol 2026). Si el motiu és
 * "Altres", cal informar `motiuAltres` amb text lliure.
 */
export type MotiuEliminacioTractament =
  | 'Error d\'entrada'
  | 'Duplicat'
  | 'Dosi incorrecta'
  | 'Medicament incorrecte'
  | 'Altres'

/**
 * Tractament aplicat a un animal, amb el nom del medicament per a
 * la vista de llistat (evita un JOIN addicional al client).
 */
export type TractamentAmbMedicament = {
  id: number
  animalId: number
  animalDib: string
  nomMedicament: string
  dataInici: string
  dataFiPrevista: string | null
  dataAlliberament: string | null
  dataFiBloquejaMoviment: string | null
  dosiAplicada: number | null
  unitatDosi: string | null
  notes: string | null
}

/**
 * Fila individual del CSV d'importació massiva de medicaments.
 * @remarks Format ACTUALITZAT (juliol 2026) amb el nou model d'estoc:
 * `quantitat`+`unitat` d'una sola columna passen a ser
 * `nombre_unitats`+`unitat_paquet`+`quantitat_per_unitat`+`unitat_contingut`.
 */
export type FilaCsvMedicament = {
  nom_medicament: string
  principi_actiu: string
  lot: string
  nombre_unitats: string
  unitat_paquet: string
  quantitat_per_unitat: string
  unitat_contingut: string
  posologia: string
  preu: string
  dies_supressio: string
}

/**
 * Payload per aplicar un tractament, individual o per lot.
 * @remarks Si `lotId` s'informa, s'aplica a tots els animals actius
 * del lot amb la mateixa dosi/data (docs/06_modul_sanitari.md,
 * secció 4.2 — confirmat que ambdós formularis comparteixen els
 * mateixos camps, sense personalització per animal).
 */
export type AplicarTractamentInput = {
  animalIds: number[]
  medicamentId: number
  dataInici: string
  dataFiPrevista?: string
  dosiAplicada?: number
  unitatDosi?: UnitatDosi
  notes?: string
  diesBloquejaMoviment?: number
}

/**
 * Payload per editar un tractament ja aplicat (juliol 2026).
 * @remarks Només dosi aplicada, data de fi prevista i notes són
 * editables — no l'animal, el medicament ni la data d'inici
 * (decisió confirmada amb l'usuari).
 * @remarks Editar la dosi NO ajusta retroactivament l'estoc que ja
 * es va descomptar en aplicar el tractament originalment — mateix
 * criteri que l'estoc negatiu (gestió manual si cal corregir-ho).
 */
export type ActualitzarTractamentInput = {
  dosiAplicada?: number
  dataFiPrevista?: string
  notes?: string
}

/** Payload per eliminar un tractament, amb el motiu obligatori. */
export type EliminarTractamentInput = {
  motiu: MotiuEliminacioTractament
  motiuAltres?: string
}
