import { queryTenant, type TenantContext } from '../client'
import type {
  DimensioCost,
  ResumCostos,
  CostComparativaLot,
  CostComparativaAny,
  DesglossAlimentacioZona,
  BaixaAmbIngressos,
  RendibilitatLot,
} from '@/types/costos'

/**
 * Aquest mòdul calcula el cost d'adquisició + sanitari + alimentació
 * per animal, lot, cobert (zona) o granja, combinant dades de quatre
 * fonts:
 *
 * - `animals.preu_compra` (exacte, per animal directe — introduït a
 *   l'alta massiva, agost 2026).
 * - `tractaments.cost_calculat` (exacte, sempre per animal directe).
 * - `consums_pinso_nau`/`moviments_farratge.cost_total` (exacte, per
 *   ZONA — el que l'usuari anomena "cobert" — que pertany a una única
 *   granja/ubicació).
 * - `distribucio_animals` (per repartir el cost d'un cobert entre els
 *   animals/lots que hi van estar distribuïts, proporcionalment als
 *   dies de cada un dins el període consultat).
 *
 * Per això el cost d'adquisició i el cost sanitari són sempre exactes;
 * el cost d'alimentació és EXACTE a nivell de granja i de cobert, però
 * una ESTIMACIÓ a nivell d'animal i de lot (`alimentacioEstimada`).
 *
 * @remarks "Cobert" = Zona/Nau a la BD (mateix criteri terminològic
 * que `FiltresAnimalsSelector.tsx`) — no s'ha de confondre amb `corts`
 * (les corts/pallisses individuals dins d'un cobert, que no tenen
 * consums propis registrats).
 * @remarks Es treballa amb els fets "en brut" (una fila per
 * animal/tractament/consum/dia de distribució) i s'agrega en JS — el
 * volum de dades d'una sola granja és petit, i evita una única query
 * SQL gegant i fràgil.
 */

/** Fet puntual atribuïble directament a un animal (adquisició o tractament). */
type FetPerAnimal = {
  animalId: number
  cost: number
  lotId: number | null
  zonaId: number | null
  ubicacioId: number | null
}

type FetAlimentacio = {
  zonaId: number
  ubicacioId: number
  cost: number
  font: 'Pinso' | 'Farratge' | 'Llet'
}

type DiaDistribucio = {
  animalId: number
  lotId: number | null
  zonaId: number | null
  ubicacioId: number | null
  dies: number
  /** `animals.estat_actiu` — base per calcular `capBestiarActiu` (agost 2026, veure secció "Imputació de baixes"). */
  estatActiu: boolean
}

function arrodonir(valor: number): number {
  return Math.round(valor * 100) / 100
}

/**
 * Cost d'adquisició de cada animal amb `preu_compra`, junt amb el
 * lot/cobert/granja de la seva PRIMERA distribució (la de l'alta) —
 * i filtrat perquè aquesta data d'entrada caigui dins el període
 * consultat (el cost és puntual, del moment de l'alta, no recurrent).
 */
async function getFetsAdquisicio(ctx: TenantContext, dataInici: string, dataFi: string): Promise<FetPerAnimal[]> {
  const rows = await queryTenant<{
    animalId: number
    cost: string
    lotId: number | null
    zonaId: number | null
    ubicacioId: number | null
  }>(
    ctx,
    `SELECT
       a.id              AS "animalId",
       a.preu_compra     AS "cost",
       primera.lot_id    AS "lotId",
       COALESCE(c.zona_id, primera.zona_id) AS "zonaId",
       COALESCE(zc.ubicacio_id, zd.ubicacio_id) AS "ubicacioId"
     FROM animals a
     JOIN LATERAL (
       SELECT d.lot_id, d.cort_id, d.zona_id, d.data_entrada
       FROM distribucio_animals d
       WHERE d.animal_id = a.id
       ORDER BY d.data_entrada ASC
       LIMIT 1
     ) primera ON TRUE
     LEFT JOIN corts c                  ON c.id = primera.cort_id
     LEFT JOIN zones_infraestructura zc ON zc.id = c.zona_id
     LEFT JOIN zones_infraestructura zd ON zd.id = primera.zona_id
     WHERE a.preu_compra IS NOT NULL
       AND primera.data_entrada >= $1::date
       AND primera.data_entrada <= $2::date`,
    [dataInici, dataFi]
  )
  return rows.map((r) => ({ ...r, cost: Number(r.cost) }))
}

/**
 * Cost sanitari de cada tractament amb `cost_calculat`, junt amb el
 * lot/cobert/granja on estava distribuït l'animal EN LA DATA del
 * tractament (no la seva distribució actual) — coherent amb la
 * traçabilitat històrica de la resta de l'aplicació.
 */
async function getFetsSanitaris(ctx: TenantContext, dataInici: string, dataFi: string): Promise<FetPerAnimal[]> {
  const rows = await queryTenant<{
    animalId: number
    cost: string
    lotId: number | null
    zonaId: number | null
    ubicacioId: number | null
  }>(
    ctx,
    `SELECT
       t.animal_id       AS "animalId",
       t.cost_calculat   AS "cost",
       da.lot_id         AS "lotId",
       COALESCE(c.zona_id, da.zona_id) AS "zonaId",
       COALESCE(zc.ubicacio_id, zd.ubicacio_id) AS "ubicacioId"
     FROM tractaments t
     LEFT JOIN LATERAL (
       SELECT d.lot_id, d.cort_id, d.zona_id
       FROM distribucio_animals d
       WHERE d.animal_id = t.animal_id
         AND d.data_entrada <= t.data_inici
         AND (d.data_sortida IS NULL OR d.data_sortida >= t.data_inici)
       ORDER BY d.data_entrada DESC
       LIMIT 1
     ) da ON TRUE
     LEFT JOIN corts c                  ON c.id = da.cort_id
     LEFT JOIN zones_infraestructura zc ON zc.id = c.zona_id
     LEFT JOIN zones_infraestructura zd ON zd.id = da.zona_id
     WHERE t.cost_calculat IS NOT NULL
       AND t.data_inici >= $1::date
       AND t.data_inici <= $2::date`,
    [dataInici, dataFi]
  )
  return rows.map((r) => ({ ...r, cost: Number(r.cost) }))
}

/** Cost d'alimentació (pinso + farratge), agrupat per zona/cobert i la seva granja. Exacte a aquest nivell. */
async function getFetsAlimentacio(ctx: TenantContext, dataInici: string, dataFi: string): Promise<FetAlimentacio[]> {
  const rows = await queryTenant<{
    zonaId: number
    ubicacioId: number
    cost: string
    font: 'Pinso' | 'Farratge' | 'Llet'
  }>(
    ctx,
    `SELECT z.id AS "zonaId", z.ubicacio_id AS "ubicacioId", COALESCE(cp.cost_total, 0) AS "cost", 'Pinso' AS "font"
     FROM consums_pinso_nau cp
     JOIN zones_infraestructura z ON z.id = cp.zona_id
     WHERE cp.data >= $1::date AND cp.data <= $2::date
     UNION ALL
     SELECT z.id AS "zonaId", z.ubicacio_id AS "ubicacioId", COALESCE(mf.cost_total, 0) AS "cost", tmc.categoria_cost AS "font"
     FROM moviments_farratge mf
     JOIN magatzems_farratge m       ON m.id = mf.magatzem_id
     JOIN tipus_magatzem_cataleg tmc ON tmc.id = m.tipus_magatzem_id
     JOIN zones_infraestructura z    ON z.id = mf.zona_desti_id
     WHERE mf.data >= $1::date AND mf.data <= $2::date
       AND tmc.categoria_cost != 'Cap'`,
    [dataInici, dataFi]
  )
  return rows.map((r) => ({ ...r, cost: Number(r.cost) }))
}

/**
 * Dies (dins del període consultat) que cada animal va estar
 * distribuït a cada lot/cobert — base per repartir el cost d'un
 * cobert entre els seus animals/lots, i per calcular `capBestiarActiu`
 * (inclou `animals.estat_actiu` de cada fila).
 */
async function getDiesDistribucio(ctx: TenantContext, dataInici: string, dataFi: string): Promise<DiaDistribucio[]> {
  const rows = await queryTenant<{
    animalId: number
    lotId: number | null
    zonaId: number | null
    ubicacioId: number | null
    dies: number
    estatActiu: boolean
  }>(
    ctx,
    `SELECT
       da.animal_id AS "animalId",
       da.lot_id    AS "lotId",
       COALESCE(c.zona_id, da.zona_id) AS "zonaId",
       COALESCE(zc.ubicacio_id, zd.ubicacio_id) AS "ubicacioId",
       a.estat_actiu AS "estatActiu",
       (LEAST(COALESCE(da.data_sortida, $2::date), $2::date)
          - GREATEST(da.data_entrada, $1::date) + 1) AS "dies"
     FROM distribucio_animals da
     JOIN animals a                     ON a.id = da.animal_id
     LEFT JOIN corts c                  ON c.id = da.cort_id
     LEFT JOIN zones_infraestructura zc ON zc.id = c.zona_id
     LEFT JOIN zones_infraestructura zd ON zd.id = da.zona_id
     WHERE da.data_entrada <= $2::date
       AND (da.data_sortida IS NULL OR da.data_sortida >= $1::date)`,
    [dataInici, dataFi]
  )
  return rows.map((r) => ({ ...r, dies: Math.max(0, Number(r.dies)) })).filter((r) => r.dies > 0)
}

/** Repareix el cost total de cada cobert entre les claus (animalId/lotId) proporcionalment als dies. */
function agregarAlimentacioPerClau(
  fetsAlimentacio: FetAlimentacio[],
  dies: DiaDistribucio[],
  clauDe: (d: DiaDistribucio) => number | null
): Map<number, number> {
  const costPerZona = new Map<number, number>()
  for (const f of fetsAlimentacio) costPerZona.set(f.zonaId, (costPerZona.get(f.zonaId) ?? 0) + f.cost)

  const diesPerZona = new Map<number, number>()
  for (const d of dies) {
    if (d.zonaId === null) continue
    diesPerZona.set(d.zonaId, (diesPerZona.get(d.zonaId) ?? 0) + d.dies)
  }

  const resultat = new Map<number, number>()
  for (const d of dies) {
    if (d.zonaId === null) continue
    const clau = clauDe(d)
    if (clau === null) continue
    const costZona = costPerZona.get(d.zonaId) ?? 0
    const diesZona = diesPerZona.get(d.zonaId) ?? 0
    if (diesZona === 0 || costZona === 0) continue
    const costAssignat = (d.dies / diesZona) * costZona
    resultat.set(clau, (resultat.get(clau) ?? 0) + costAssignat)
  }
  return resultat
}

/** Cost d'alimentació per granja o per cobert — suma directa (exacta), sense repartiment proporcional. */
function agregarAlimentacioDirecte(fetsAlimentacio: FetAlimentacio[], clau: 'ubicacioId' | 'zonaId'): Map<number, number> {
  const resultat = new Map<number, number>()
  for (const f of fetsAlimentacio) resultat.set(f[clau], (resultat.get(f[clau]) ?? 0) + f.cost)
  return resultat
}

/** Suma directa (exacta) d'un fet-per-animal (adquisició o sanitari) per a una dimensió i un id concrets. */
function sumarFetPerAnimal(fets: FetPerAnimal[], dimensio: DimensioCost, id: number): number {
  const clauDe: (f: FetPerAnimal) => number | null =
    dimensio === 'animal' ? (f) => f.animalId
    : dimensio === 'lot' ? (f) => f.lotId
    : dimensio === 'cobert' ? (f) => f.zonaId
    : (f) => f.ubicacioId
  return fets.filter((f) => clauDe(f) === id).reduce((a, f) => a + f.cost, 0)
}

/**
 * Calcula cost d'adquisició + sanitari + alimentació + cap de
 * bestiar per a una dimensió i un id concrets.
 *
 * @remarks Imputació de baixes (agost 2026, decisió confirmada amb
 * l'usuari): `capBestiar` compta TOTS els animals diferents que van
 * passar per la dimensió durant el període (informatiu — inclou els
 * donats de baixa). `capBestiarActiu` només compta els que continuen
 * actius (`estat_actiu = TRUE`) — és el divisor real de "cost mitjà
 * per vedell" (`costPerAnimal` a getResumCostos/getComparativaLots/
 * getComparativaAnys). Com que `costTotal` ja inclou el cost
 * acumulat pels animals donats de baixa durant el període (adquisició,
 * sanitari i la seva part proporcional d'alimentació — cap d'aquests
 * fets es filtra per `estat_actiu`), dividir només entre els animals
 * que continuen a la dimensió n'imputa efectivament el cost "a la
 * resta del lot".
 */
function calcularCostPerDimensio(
  fetsAdquisicio: FetPerAnimal[],
  fetsSanitaris: FetPerAnimal[],
  fetsAlimentacio: FetAlimentacio[],
  dies: DiaDistribucio[],
  dimensio: DimensioCost,
  id: number
): { costAdquisicio: number; costSanitari: number; costAlimentacio: number; capBestiar: number; capBestiarActiu: number } {
  const costAdquisicio = sumarFetPerAnimal(fetsAdquisicio, dimensio, id)
  const costSanitari = sumarFetPerAnimal(fetsSanitaris, dimensio, id)

  if (dimensio === 'animal') {
    const perAnimal = agregarAlimentacioPerClau(fetsAlimentacio, dies, (d) => d.animalId)
    return { costAdquisicio, costSanitari, costAlimentacio: perAnimal.get(id) ?? 0, capBestiar: 1, capBestiarActiu: 1 }
  }

  const clauDe: (d: DiaDistribucio) => number | null =
    dimensio === 'lot' ? (d) => d.lotId : dimensio === 'cobert' ? (d) => d.zonaId : (d) => d.ubicacioId
  const diesDimensio = dies.filter((d) => clauDe(d) === id)
  const capBestiar = new Set(diesDimensio.map((d) => d.animalId)).size
  const capBestiarActiu = new Set(diesDimensio.filter((d) => d.estatActiu).map((d) => d.animalId)).size

  if (dimensio === 'lot') {
    const perLot = agregarAlimentacioPerClau(fetsAlimentacio, dies, (d) => d.lotId)
    return { costAdquisicio, costSanitari, costAlimentacio: perLot.get(id) ?? 0, capBestiar, capBestiarActiu }
  }
  if (dimensio === 'cobert') {
    const perCobert = agregarAlimentacioDirecte(fetsAlimentacio, 'zonaId')
    return { costAdquisicio, costSanitari, costAlimentacio: perCobert.get(id) ?? 0, capBestiar, capBestiarActiu }
  }
  // granja
  const perGranja = agregarAlimentacioDirecte(fetsAlimentacio, 'ubicacioId')
  return { costAdquisicio, costSanitari, costAlimentacio: perGranja.get(id) ?? 0, capBestiar, capBestiarActiu }
}

async function carregarFets(ctx: TenantContext, dataInici: string, dataFi: string) {
  const [fetsAdquisicio, fetsSanitaris, fetsAlimentacio, dies] = await Promise.all([
    getFetsAdquisicio(ctx, dataInici, dataFi),
    getFetsSanitaris(ctx, dataInici, dataFi),
    getFetsAlimentacio(ctx, dataInici, dataFi),
    getDiesDistribucio(ctx, dataInici, dataFi),
  ])
  return { fetsAdquisicio, fetsSanitaris, fetsAlimentacio, dies }
}

/**
 * Desglossament del cost d'alimentació per cobert (zona) i font
 * (Pinso/Farratge), per a una dimensió, un element i un període
 * concrets — mateixa lògica de repartiment que `calcularCostPerDimensio`
 * (suma directa a granja/cobert, repartiment proporcional per dies a
 * lot/animal), però sense col·lapsar-la a un únic número.
 *
 * @remarks A lot/animal, `percentatgeDies` indica quina part dels
 * dies de la dimensió dins el període va caure a cada cobert — és el
 * que explica per què el cost s'ha repartit així.
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getDesglossAlimentacio(
  ctx: TenantContext,
  params: { dimensio: DimensioCost; id: number; dataInici: string; dataFi: string }
): Promise<DesglossAlimentacioZona[]> {
  const [fetsAlimentacio, dies, zones] = await Promise.all([
    getFetsAlimentacio(ctx, params.dataInici, params.dataFi),
    params.dimensio === 'lot' || params.dimensio === 'animal'
      ? getDiesDistribucio(ctx, params.dataInici, params.dataFi)
      : Promise.resolve([] as DiaDistribucio[]),
    queryTenant<{ id: number; nom: string; ubicacioId: number; nomUbicacio: string }>(
      ctx,
      `SELECT z.id, z.nom, z.ubicacio_id AS "ubicacioId", u.nom AS "nomUbicacio"
       FROM zones_infraestructura z
       JOIN ubicacions u ON u.id = z.ubicacio_id`
    ),
  ])
  const nomZona = new Map(zones.map((z) => [z.id, z.nom]))
  const nomUbicacio = new Map(zones.map((z) => [z.id, z.nomUbicacio]))

  function novaFila(
    zonaId: number,
    pinso: number,
    farratge: number,
    llet: number,
    percentatgeDies: number | null
  ): DesglossAlimentacioZona {
    return {
      zonaId,
      nomZona: nomZona.get(zonaId) ?? `Cobert #${zonaId}`,
      nomUbicacio: nomUbicacio.get(zonaId) ?? '',
      costPinso: arrodonir(pinso),
      costFarratge: arrodonir(farratge),
      costLlet: arrodonir(llet),
      costTotal: arrodonir(pinso + farratge + llet),
      percentatgeDies,
    }
  }

  if (params.dimensio === 'granja' || params.dimensio === 'cobert') {
    const rellevants = fetsAlimentacio.filter((f) =>
      params.dimensio === 'granja' ? f.ubicacioId === params.id : f.zonaId === params.id
    )
    const perZona = new Map<number, { pinso: number; farratge: number; llet: number }>()
    for (const f of rellevants) {
      const actual = perZona.get(f.zonaId) ?? { pinso: 0, farratge: 0, llet: 0 }
      if (f.font === 'Pinso') actual.pinso += f.cost
      else if (f.font === 'Llet') actual.llet += f.cost
      else actual.farratge += f.cost
      perZona.set(f.zonaId, actual)
    }
    return Array.from(perZona.entries())
      .map(([zonaId, { pinso, farratge, llet }]) => novaFila(zonaId, pinso, farratge, llet, null))
      .sort((a, b) => b.costTotal - a.costTotal)
  }

  // lot/animal: repartiment proporcional per dies, mantingut per cobert (no col·lapsat)
  const clauDe: (d: DiaDistribucio) => number | null =
    params.dimensio === 'lot' ? (d) => d.lotId : (d) => d.animalId
  const diesDimensio = dies.filter((d) => clauDe(d) === params.id && d.zonaId !== null)
  const totalDiesDimensio = diesDimensio.reduce((acc, d) => acc + d.dies, 0)

  const diesPerZonaTotal = new Map<number, number>()
  for (const d of dies) {
    if (d.zonaId === null) continue
    diesPerZonaTotal.set(d.zonaId, (diesPerZonaTotal.get(d.zonaId) ?? 0) + d.dies)
  }
  const diesDimensioPerZona = new Map<number, number>()
  for (const d of diesDimensio) {
    diesDimensioPerZona.set(d.zonaId as number, (diesDimensioPerZona.get(d.zonaId as number) ?? 0) + d.dies)
  }
  const costPerZona = new Map<number, { pinso: number; farratge: number; llet: number }>()
  for (const f of fetsAlimentacio) {
    const actual = costPerZona.get(f.zonaId) ?? { pinso: 0, farratge: 0, llet: 0 }
    if (f.font === 'Pinso') actual.pinso += f.cost
    else if (f.font === 'Llet') actual.llet += f.cost
    else actual.farratge += f.cost
    costPerZona.set(f.zonaId, actual)
  }

  const resultat: DesglossAlimentacioZona[] = []
  for (const [zonaId, diesDim] of diesDimensioPerZona) {
    const diesZonaTotal = diesPerZonaTotal.get(zonaId) ?? 0
    if (diesZonaTotal === 0) continue
    const quota = diesDim / diesZonaTotal
    const cost = costPerZona.get(zonaId) ?? { pinso: 0, farratge: 0, llet: 0 }
    resultat.push(
      novaFila(
        zonaId,
        cost.pinso * quota,
        cost.farratge * quota,
        cost.llet * quota,
        totalDiesDimensio > 0 ? arrodonir((diesDim / totalDiesDimensio) * 100) : 0
      )
    )
  }
  return resultat.sort((a, b) => b.costTotal - a.costTotal)
}

/**
 * Resum de cost (adquisició + sanitari + alimentació) per a una
 * dimensió, un element i un període concrets.
 *
 * @remarks `costPerAnimal` (agost 2026) — cost mitjà per vedell:
 * `costTotal / capBestiarActiu`, no `/ capBestiar` — vegeu
 * `calcularCostPerDimensio` per què (imputació de baixes a la resta
 * del lot/cobert/granja).
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getResumCostos(
  ctx: TenantContext,
  params: { dimensio: DimensioCost; id: number; dataInici: string; dataFi: string }
): Promise<ResumCostos> {
  const { fetsAdquisicio, fetsSanitaris, fetsAlimentacio, dies } = await carregarFets(ctx, params.dataInici, params.dataFi)

  const { costAdquisicio, costSanitari, costAlimentacio, capBestiar, capBestiarActiu } = calcularCostPerDimensio(
    fetsAdquisicio,
    fetsSanitaris,
    fetsAlimentacio,
    dies,
    params.dimensio,
    params.id
  )
  const costTotal = costAdquisicio + costSanitari + costAlimentacio

  return {
    dimensio: params.dimensio,
    id: params.id,
    dataInici: params.dataInici,
    dataFi: params.dataFi,
    costAdquisicio: arrodonir(costAdquisicio),
    costSanitari: arrodonir(costSanitari),
    costAlimentacio: arrodonir(costAlimentacio),
    costTotal: arrodonir(costTotal),
    alimentacioEstimada: params.dimensio === 'animal' || params.dimensio === 'lot',
    capBestiar,
    capBestiarActiu,
    costPerAnimal: arrodonir(capBestiarActiu > 0 ? costTotal / capBestiarActiu : 0),
  }
}

/**
 * Comparativa de cost entre diversos lots seleccionats, per al mateix
 * període — inclou cost per animal perquè la comparació sigui justa
 * entre lots de mides diferents.
 *
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getComparativaLots(
  ctx: TenantContext,
  params: { lotIds: number[]; dataInici: string; dataFi: string }
): Promise<CostComparativaLot[]> {
  const [{ fetsAdquisicio, fetsSanitaris, fetsAlimentacio, dies }, lots] = await Promise.all([
    carregarFets(ctx, params.dataInici, params.dataFi),
    queryTenant<{ id: number; nomLot: string }>(
      ctx,
      `SELECT id, nom_lot AS "nomLot" FROM lots WHERE id = ANY($1::integer[])`,
      [params.lotIds]
    ),
  ])
  const nomPerLot = new Map(lots.map((l) => [l.id, l.nomLot]))

  return params.lotIds.map((lotId) => {
    const { costAdquisicio, costSanitari, costAlimentacio, capBestiar, capBestiarActiu } = calcularCostPerDimensio(
      fetsAdquisicio,
      fetsSanitaris,
      fetsAlimentacio,
      dies,
      'lot',
      lotId
    )
    const costTotal = costAdquisicio + costSanitari + costAlimentacio
    return {
      lotId,
      nomLot: nomPerLot.get(lotId) ?? `Lot #${lotId}`,
      costAdquisicio: arrodonir(costAdquisicio),
      costSanitari: arrodonir(costSanitari),
      costAlimentacio: arrodonir(costAlimentacio),
      costTotal: arrodonir(costTotal),
      capBestiar,
      capBestiarActiu,
      costPerAnimal: arrodonir(capBestiarActiu > 0 ? costTotal / capBestiarActiu : 0),
      alimentacioEstimada: true,
    }
  })
}

/**
 * Comparativa any a any per a una dimensió i un element concrets
 * (Ex: cost del lot X els anys 2024/2025/2026).
 *
 * @remarks Cada any es consulta per separat (una crida completa a
 * carregarFets per any) — simple i correcte, encara que no és la
 * consulta més òptima possible; acceptable pel volum de dades d'una
 * sola granja.
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getComparativaAnys(
  ctx: TenantContext,
  params: { anys: number[]; dimensio: DimensioCost; id: number }
): Promise<CostComparativaAny[]> {
  const resultats: CostComparativaAny[] = []

  for (const any of params.anys) {
    const dataInici = `${any}-01-01`
    const dataFi = `${any}-12-31`

    const { fetsAdquisicio, fetsSanitaris, fetsAlimentacio, dies } = await carregarFets(ctx, dataInici, dataFi)

    const { costAdquisicio, costSanitari, costAlimentacio, capBestiar, capBestiarActiu } = calcularCostPerDimensio(
      fetsAdquisicio,
      fetsSanitaris,
      fetsAlimentacio,
      dies,
      params.dimensio,
      params.id
    )
    const costTotal = costAdquisicio + costSanitari + costAlimentacio

    resultats.push({
      any,
      costAdquisicio: arrodonir(costAdquisicio),
      costSanitari: arrodonir(costSanitari),
      costAlimentacio: arrodonir(costAlimentacio),
      costTotal: arrodonir(costTotal),
      capBestiar,
      capBestiarActiu,
      costPerAnimal: arrodonir(capBestiarActiu > 0 ? costTotal / capBestiarActiu : 0),
      alimentacioEstimada: params.dimensio === 'animal' || params.dimensio === 'lot',
    })
  }

  return resultats
}

// ================================================================
// Rendibilitat per lot (cost vs. ingressos de les seves sortides)
// ================================================================

/** Data mínima usada com a "sense finestra" per a la rendibilitat — cobreix tota la vida real de qualsevol lot. */
const DATA_MINIMA_RENDIBILITAT = '1900-01-01'

function avuiISO(): string {
  return new Date().toISOString().slice(0, 10)
}

type BaixaPerLot = {
  animalId: number
  dib: string
  lotId: number
  motiu: 'Venda' | 'Mort' | 'Abarrar'
  dataBaixa: string
  pesViuKg: number | null
  preuKg: number | null
  costTransport: number | null
  pesEntradaKg: number | null
  pesSortidaKg: number | null
  preuKgFinsLlindar: number | null
  preuKgMesLlindar: number | null
  llindarKg: number | null
}

/**
 * Totes les baixes (Venda/Mort/Abarrar) amb el lot al qual pertanyia
 * l'animal en el moment de sortir — el `lot_id` de la seva última
 * distribució tancada (`data_sortida = data_baixa`), que es preserva
 * indefinidament un cop l'animal es dona de baixa (`registrarBaixa`
 * no toca `lot_id`, només tanca `data_sortida`). Exclou baixes
 * d'animals que no pertanyien a cap lot en sortir.
 */
async function getBaixesAmbLot(ctx: TenantContext): Promise<BaixaPerLot[]> {
  const rows = await queryTenant<{
    animalId: number
    dib: string
    lotId: number
    motiu: 'Venda' | 'Mort' | 'Abarrar'
    dataBaixa: string
    pesViuKg: string | null
    preuKg: string | null
    costTransport: string | null
    pesEntradaKg: string | null
    pesSortidaKg: string | null
    preuKgFinsLlindar: string | null
    preuKgMesLlindar: string | null
    llindarKg: string | null
  }>(
    ctx,
    `SELECT
       b.animal_id AS "animalId", a.dib, da.lot_id AS "lotId", b.motiu, b.data_baixa AS "dataBaixa",
       b.pes_viu_kg AS "pesViuKg", b.preu_kg AS "preuKg", b.cost_transport AS "costTransport",
       b.pes_entrada_kg AS "pesEntradaKg", b.pes_sortida_kg AS "pesSortidaKg",
       b.preu_kg_fins_llindar AS "preuKgFinsLlindar", b.preu_kg_mes_llindar AS "preuKgMesLlindar",
       b.llindar_kg AS "llindarKg"
     FROM baixes b
     JOIN animals a ON a.id = b.animal_id
     JOIN LATERAL (
       SELECT d.lot_id
       FROM distribucio_animals d
       WHERE d.animal_id = b.animal_id AND d.data_sortida = b.data_baixa
       ORDER BY d.data_entrada DESC
       LIMIT 1
     ) da ON TRUE
     WHERE da.lot_id IS NOT NULL`
  )
  return rows.map((r) => ({
    ...r,
    pesViuKg: r.pesViuKg !== null ? Number(r.pesViuKg) : null,
    preuKg: r.preuKg !== null ? Number(r.preuKg) : null,
    costTransport: r.costTransport !== null ? Number(r.costTransport) : null,
    pesEntradaKg: r.pesEntradaKg !== null ? Number(r.pesEntradaKg) : null,
    pesSortidaKg: r.pesSortidaKg !== null ? Number(r.pesSortidaKg) : null,
    preuKgFinsLlindar: r.preuKgFinsLlindar !== null ? Number(r.preuKgFinsLlindar) : null,
    preuKgMesLlindar: r.preuKgMesLlindar !== null ? Number(r.preuKgMesLlindar) : null,
    llindarKg: r.llindarKg !== null ? Number(r.llindarKg) : null,
  }))
}

/**
 * Ingrés d'una sortida individual, segons el seu `motiu`.
 * @remarks Abarrar amb `pesSortidaKg` o algun dels dos preus encara
 * sense informar es marca `pendent: true` amb ingressos a 0 — "es pot
 * completar més tard" (docs/16_modul_moviment_animals.md).
 */
function calcularIngressosBaixa(b: BaixaPerLot): { ingressos: number; pendent: boolean } {
  if (b.motiu === 'Venda') {
    const ingressos = (b.pesViuKg ?? 0) * (b.preuKg ?? 0) - (b.costTransport ?? 0)
    return { ingressos: arrodonir(ingressos), pendent: false }
  }
  if (b.motiu === 'Abarrar') {
    const pendent = b.pesSortidaKg === null || b.preuKgFinsLlindar === null || b.preuKgMesLlindar === null
    if (pendent) return { ingressos: 0, pendent: true }
    const pesGuanyat = Math.max(0, (b.pesSortidaKg as number) - (b.pesEntradaKg ?? 0))
    const llindar = b.llindarKg ?? 100
    const ingressos =
      Math.min(pesGuanyat, llindar) * (b.preuKgFinsLlindar as number) +
      Math.max(0, pesGuanyat - llindar) * (b.preuKgMesLlindar as number)
    return { ingressos: arrodonir(ingressos), pendent: false }
  }
  // Mort: sense ingrés, pèrdua pura del cost acumulat (ja inclòs a costTotal)
  return { ingressos: 0, pendent: false }
}

/**
 * Rendibilitat de tots els lots amb almenys una sortida registrada:
 * cost acumulat tota la vida del lot vs. ingressos de les seves
 * sortides (Venda/Abarrar/Mort).
 *
 * @remarks Sense finestra de dates (a diferència de Resum/Comparativa)
 * — l'objectiu és el resultat complet del lot, no d'un període
 * arbitrari (decisió confirmada amb l'usuari).
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getRendibilitatLots(ctx: TenantContext): Promise<RendibilitatLot[]> {
  const dataInici = DATA_MINIMA_RENDIBILITAT
  const dataFi = avuiISO()

  const [baixes, lots, { fetsAdquisicio, fetsSanitaris, fetsAlimentacio, dies }] = await Promise.all([
    getBaixesAmbLot(ctx),
    queryTenant<{ id: number; nomLot: string }>(ctx, `SELECT id, nom_lot AS "nomLot" FROM lots`),
    carregarFets(ctx, dataInici, dataFi),
  ])
  const nomPerLot = new Map(lots.map((l) => [l.id, l.nomLot]))

  const baixesPerLot = new Map<number, BaixaPerLot[]>()
  for (const b of baixes) {
    const llista = baixesPerLot.get(b.lotId) ?? []
    llista.push(b)
    baixesPerLot.set(b.lotId, llista)
  }

  const resultat: RendibilitatLot[] = []
  for (const [lotId, baixesLot] of baixesPerLot) {
    const { costAdquisicio, costSanitari, costAlimentacio, capBestiar, capBestiarActiu } = calcularCostPerDimensio(
      fetsAdquisicio,
      fetsSanitaris,
      fetsAlimentacio,
      dies,
      'lot',
      lotId
    )
    const costTotal = costAdquisicio + costSanitari + costAlimentacio

    const baixesAmbIngressos: BaixaAmbIngressos[] = baixesLot
      .map((b) => {
        const { ingressos, pendent } = calcularIngressosBaixa(b)
        return { animalId: b.animalId, dib: b.dib, motiu: b.motiu, dataBaixa: b.dataBaixa, ingressos, pendent }
      })
      .sort((a, b) => b.dataBaixa.localeCompare(a.dataBaixa))

    const ingressos = baixesAmbIngressos.reduce((acc, b) => acc + b.ingressos, 0)

    resultat.push({
      lotId,
      nomLot: nomPerLot.get(lotId) ?? `Lot #${lotId}`,
      costAdquisicio: arrodonir(costAdquisicio),
      costSanitari: arrodonir(costSanitari),
      costAlimentacio: arrodonir(costAlimentacio),
      costTotal: arrodonir(costTotal),
      ingressos: arrodonir(ingressos),
      benefici: arrodonir(ingressos - costTotal),
      capBestiar,
      capBestiarSortit: baixesLot.length,
      capBestiarActiu,
      capBestiarAbarrarPendent: baixesAmbIngressos.filter((b) => b.pendent).length,
      baixes: baixesAmbIngressos,
    })
  }

  return resultat.sort((a, b) => b.benefici - a.benefici)
}
