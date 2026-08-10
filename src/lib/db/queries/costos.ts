import { queryTenant, type TenantContext } from '../client'
import type { DimensioCost, ResumCostos, CostComparativaLot, CostComparativaAny } from '@/types/costos'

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
  const rows = await queryTenant<{ zonaId: number; ubicacioId: number; cost: string }>(
    ctx,
    `SELECT z.id AS "zonaId", z.ubicacio_id AS "ubicacioId", COALESCE(cp.cost_total, 0) AS "cost"
     FROM consums_pinso_nau cp
     JOIN zones_infraestructura z ON z.id = cp.zona_id
     WHERE cp.data >= $1::date AND cp.data <= $2::date
     UNION ALL
     SELECT z.id AS "zonaId", z.ubicacio_id AS "ubicacioId", COALESCE(mf.cost_total, 0) AS "cost"
     FROM moviments_farratge mf
     JOIN zones_infraestructura z ON z.id = mf.zona_desti_id
     WHERE mf.data >= $1::date AND mf.data <= $2::date`,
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
