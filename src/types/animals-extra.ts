/** Opció genèrica per a un desplegable de filtre. */
export type OpcioFiltre = { id: number; nom: string }

/**
 * Catàlegs necessaris per als desplegables de filtre en cascada
 * (Granja → Cobert → Cort, i Lot en paral·lel) de la pantalla
 * d'Animals.
 * @remarks "Cobert" al llenguatge de l'usuari és el mateix concepte
 * que "Zona"/"Nau" al codi — no s'ha renombrat el tipus per no
 * trencar tot el mòdul d'infraestructura, però l'etiqueta visible a
 * la UI és "Cobert".
 */
export type FiltresAnimals = {
  ubicacions: OpcioFiltre[]
  /** Cada zona porta el seu ubicacioId per filtrar el desplegable de Cobert quan es tria una Granja. */
  zones: (OpcioFiltre & { ubicacioId: number })[]
  /** Cada cort porta el seu zonaId per filtrar el desplegable de Cort quan es tria un Cobert. */
  corts: (OpcioFiltre & { zonaId: number })[]
  lots: OpcioFiltre[]
}

/** Un registre de pes de l'historial de l'animal. */
export type RegistrePesHistoric = {
  data: string
  pesKg: number
}

/** Un tractament de l'historial mèdic de l'animal. */
export type TractamentHistoric = {
  id: number
  nomMedicament: string
  dataInici: string
  dataAlliberament: string | null
  dosiAplicada: number | null
  unitatDosi: string | null
  notes: string | null
}

/**
 * Fitxa completa d'un animal: dades bàsiques + ubicació actual +
 * historial de pesos + historial de tractaments.
 */
export type FitxaAnimal = {
  id: number
  dib: string
  nomRaca: string | null
  dataNaixement: string | null
  sexe: 'Mascle' | 'Femella' | null
  /** True si té algun tractament vigent avui. */
  enTractament: boolean
  estatActiu: boolean
  nomUbicacio: string | null
  nomZona: string | null
  codiCort: string | null
  nomLot: string | null
  dataEntradaLot: string | null
  edatDies: number | null
  historialPes: RegistrePesHistoric[]
  historialTractaments: TractamentHistoric[]
}
