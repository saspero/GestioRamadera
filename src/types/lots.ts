/**
 * Lot amb el recompte d'animals actius que conté.
 */
export type LotResum = {
  id: number
  nomLot: string
  dataCreacio: string
  nombreAnimals: number
}

/**
 * Animal actiu dins d'un lot concret, per al detall expandible.
 * @remarks Subconjunt d'AnimalActiu (src/types/db.ts) amb només els
 * camps rellevants per a la vista de detall del lot.
 * @remarks nomZona (agost 2026, Bloc 4): afegit per poder mostrar i
 * filtrar per "Cobert" — al llenguatge de l'usuari, el mateix
 * concepte que Zona/Nau al codi.
 */
export type AnimalDelLot = {
  id: number
  dib: string
  nomRaca: string | null
  codiCort: string | null
  nomZona: string | null
  dataEntrada: string | null
}

/**
 * Payload per moure un o més animals de lot i/o cort/nau.
 * @remarks lotDestiId, cortDestiId i zonaDestiId són tots opcionals
 * (agost 2026): si s'omet un, cada animal manté el seu valor actual
 * per a aquell camp — permet moure només de cort sense canviar de
 * lot, i viceversa. Cal que com a mínim un dels tres s'especifiqui.
 * `cortDestiId` i `zonaDestiId` són excloents (mai els dos alhora).
 */
/**
 * Payload per editar un lot: nom + pes mitjà i cost per animal
 * opcionals (agost 2026), aplicats a tots els animals actius
 * d'aquest lot en el moment de desar.
 * @remarks `pesMigKg`, si s'informa, es desa com una fila més a
 * `registre_pes` (nou pesatge, data d'avui) per a cada animal actiu
 * del lot — mateix criteri que a l'alta massiva. `preuPerAnimal`, si
 * s'informa, SOBREESCRIU `animals.preu_compra` de cada animal actiu
 * del lot.
 */
export type ActualitzarLotInput = {
  nomLot: string
  pesMigKg?: number
  preuPerAnimal?: number
}

export type MoureAnimalsInput = {
  animalIds: number[]
  /** Si s'omet, cada animal manté el seu lot actual. */
  lotDestiId?: number
  /** Si s'omet, cada animal manté la seva cort/nau actual. Excloent amb zonaDestiId. */
  cortDestiId?: number
  /** Assigna l'animal directament a la nau, sense cort concreta. Excloent amb cortDestiId. */
  zonaDestiId?: number
}
