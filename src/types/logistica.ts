/** Origen d'un consum: sitja (pinso) o magatzem (farratge/llet/altres). */
export type TipusOrigen = 'sitja' | 'magatzem'

/** Unitat de mesura d'un consum massiu. */
export type UnitatMesura = 'kg' | 'Tones' | 'Unitats'

/** Estat operatiu d'una sitja o magatzem. */
export type EstatMagatzem = 'Actiu' | 'Deshabilitat'

/** Nivell d'alerta calculat a partir de l'estoc actual i el llindar. */
export type EstatAlerta = 'Normal' | 'Baix' | 'Esgotat'

/**
 * Fila de la pantalla de Control d'Estoc (sitges i magatzems combinats).
 * @remarks tipusProducte: nom del tipus de pinso (sitja) o del tipus
 * de magatzem (Palla/Alfals/Llet en pols...) del catàleg tancat.
 */
export type EstocMagatzemComplet = {
  tipus: TipusOrigen
  id: number
  nom: string
  tipusProducte: string | null
  estocActual: number
  unitat: 'kg' | 'tones'
  capacitat: number | null
  estocMinimEfectiu: number
  estat: EstatMagatzem
  estatAlerta: EstatAlerta
}

/** Origen seleccionable al formulari de Consums Massius. */
export type OrigenConsum = {
  tipus: TipusOrigen
  id: number
  nom: string
  pesMitjaBalaKg: number | null
  zonaVinculadaId: number | null
  nomZonaVinculada: string | null
}

/** Destí seleccionable al formulari de Consums Massius (nau o pastura). */
export type DestiConsum = {
  id: number
  nom: string
  tipusZona: 'NAU_ANIMALS' | 'PASTURA'
}

export type CatalegsConsum = {
  origens: OrigenConsum[]
  destins: DestiConsum[]
}

/**
 * Fila de l'historial de consums (pinso de sitja + farratge/palla de
 * magatzem), combinant `consums_pinso_nau` i `moviments_farratge` —
 * per saber on i quan s'ha fet cada consum.
 * @remarks `id` NOMÉS és únic dins del seu `tipusOrigen` (ve de dues
 * taules diferents) — usar `${tipusOrigen}-${id}` com a clau de llista.
 */
export type ConsumHistorial = {
  id: number
  tipusOrigen: TipusOrigen
  nomOrigen: string
  tipusProducte: string | null
  nomDesti: string
  data: string
  quantitat: number
  unitat: string
  costTotal: number | null
}

/** Component (ingredient) d'un tipus de pinso, amb el seu percentatge. */
export type ComponentPinso = {
  id: number
  nomComponent: string
  percentatge: number
}

/** Tipus de pinso del catàleg, amb la seva composició. */
export type TipusPinso = {
  id: number
  codi: string
  nom: string
  components: ComponentPinso[]
}

/**
 * Categoria de cost d'un tipus de magatzem, a efectes de Costos.
 * "Farratge"/"Llet" imputen el cost dels seus magatzems a Cost
 * alimentació (sota la columna corresponent al desglossament); "Cap"
 * els exclou (Ex: palla per a jaç, no alimentació).
 */
export type CategoriaCostMagatzem = 'Farratge' | 'Llet' | 'Cap'

/**
 * Tipus de magatzem del catàleg tancat (Ex: Palla, Alfals, Llet en
 * pols). Substitueix el camp de text lliure "tipus_farratge" des
 * de juliol 2026 (migració 14_migracio_magatzems_granja_directa.sql).
 * @remarks `categoriaCost` (agost 2026) decideix si el cost dels
 * magatzems d'aquest tipus s'imputa a Cost alimentació i sota quina
 * columna del desglossament (Farratge/Llet), o s'exclou (Cap).
 */
export type TipusMagatzem = {
  id: number
  nom: string
  categoriaCost: CategoriaCostMagatzem
}

/**
 * Component (ingredient) d'un tipus de llet en pols, amb el seu
 * percentatge. Mateix patró que ComponentPinso.
 */
export type ComponentLlet = {
  id: number
  nomComponent: string
  percentatge: number
}

/**
 * Tipus/fórmula de llet en pols del catàleg, amb la seva composició.
 * @remarks Nou (juliol 2026), pensat per a un futur mòdul de costos
 * de vedells mamons — NO vinculat directament a cap magatzem (a
 * diferència de TipusPinso, que sí que ho està a sitges).
 */
export type TipusLlet = {
  id: number
  codi: string
  nom: string
  components: ComponentLlet[]
}

/**
 * Sitja d'emmagatzematge de pinso.
 * @remarks zonaVinculadaId: nau/pastura on s'acredita el consum
 * (per a la precompleció del Destí als Consums Massius) — diferent
 * d'ubicacioId (la granja on FÍSICAMENT viu la sitja).
 */
export type Sitja = {
  id: number
  nom: string
  ubicacioId: number
  nomUbicacio: string
  tipusPinsoId: number | null
  nomTipusPinso: string | null
  capacitatKg: number | null
  estocActualKg: number
  estocMinimKg: number | null
  zonaVinculadaId: number | null
  nomZonaVinculada: string | null
  estat: EstatMagatzem
  /** Preu mitjà ponderat de compra per kg (agost 2026, mòdul de Costos). 0 si encara no s'ha registrat cap entrada amb preu. */
  preuMitjaKg: number
}

/**
 * Magatzem d'emmagatzematge (farratge, llet en pols, etc.).
 * @remarks Model ACTUALITZAT juliol 2026 (migració
 * 14_migracio_magatzems_granja_directa.sql): vinculat directament a
 * una GRANJA (ubicacioId), no a una zona/cobert com abans. `nom` és
 * ara un camp propi (abans es mostrava el nom de la zona, que ja no
 * existeix). `tipusMagatzemId` ve d'un catàleg tancat (abans text
 * lliure "tipus_farratge").
 * @remarks zonaVinculadaId (nau/pastura on s'acredita el consum) NO
 * ha canviat — és un concepte diferent d'ubicacioId, sense relació
 * amb aquesta migració.
 */
export type MagatzemFarratge = {
  id: number
  nom: string
  ubicacioId: number
  nomUbicacio: string
  tipusMagatzemId: number
  nomTipusMagatzem: string
  capacitatMaximaTones: number | null
  estocActualTones: number
  estocMinimTones: number | null
  pesMitjaBalaKg: number | null
  zonaVinculadaId: number | null
  nomZonaVinculada: string | null
  estat: EstatMagatzem
  /** Preu mitjà ponderat de compra per tona (agost 2026, mòdul de Costos). 0 si encara no s'ha registrat cap entrada amb preu. */
  preuMitjaTona: number
}

export type FilaEntradaEstoc = {
  id: number
  quantitat: number
  /** Cost total pagat per aquesta quantitat en aquest repartiment (agost 2026). Si no s'informa, queda pendent (completable més tard). */
  preuTotal?: number
  /** Nombre de bales d'aquesta entrada concreta (agost 2026), opcional — típicament per a magatzems de tipus "Palla". Purament informatiu. */
  nombreBales?: number
}

/** Payload per registrar una entrada d'estoc repartida entre diversos silos/magatzems. */
export type RegistrarEntradaEstocInput = {
  tipus: TipusOrigen
  data: string
  repartiment: FilaEntradaEstoc[]
  /** Només aplicable si tipus === 'sitja'. Si s'informa, s'aplica a totes les sitges del repartiment. */
  tipusPinsoId?: number
}

/**
 * Entrada d'estoc registrada sense preu ("pendent"), per mostrar-la a
 * "Entrades pendents de preu" amb un botó per completar-lo.
 * @remarks Un cop completada, repercuteix el preu al preu mitjà
 * ponderat de la sitja/magatzem i als consums ja registrats des de
 * `data` (veure completarPreuEntrada, src/lib/db/queries/logistica.ts).
 */
export type EntradaPendent = {
  id: number
  tipus: TipusOrigen
  nomOrigen: string
  data: string
  quantitat: number
  unitat: 'kg' | 'tones'
}

/** Payload per editar un consum ja registrat (data/quantitat/unitat), en cas d'error. */
export type ActualitzarConsumInput = {
  data: string
  quantitat: number
  unitat?: UnitatMesura
}
