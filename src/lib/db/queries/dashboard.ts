import { queryTenant, type TenantContext } from '../client'
import { getEstocComplet } from './logistica'
import type {
  TotalAnimalsBlock,
  LotActiuBlock,
  EstocMagatzemBlock,
  AnimalEnSupressioBlock,
  BaixaRecentBlock,
  DistribucioSalutBlock,
} from '@/types/dashboard'

/**
 * Compta el total d'animals actius a l'explotació.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Bloc amb el recompte total
 *
 * @remarks Control d'accés: visible per als 3 rols (Admin, Veterinari,
 * Treballador) — cap dada sensible, només un recompte.
 * @remarks Multitenancy: la query s'executa amb SET LOCAL search_path
 * al schema del tenant (queryTenant), aïllant-la automàticament de
 * la resta de tenants.
 */
export async function getTotalAnimals(ctx: TenantContext): Promise<TotalAnimalsBlock> {
  const rows = await queryTenant<{ total: string }>(
    ctx,
    `SELECT COUNT(*) AS total FROM animals WHERE estat_actiu = TRUE`
  )
  return { total: Number(rows[0]?.total ?? 0) }
}

/**
 * Retorna els lots actius amb el nombre d'animals, els dies transcorreguts
 * des de l'entrada a la granja dels seus animals, i el consum mitjà
 * de pinso repartit proporcionalment entre els lots d'una mateixa zona.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array de lots actius amb les seves mètriques
 *
 * @remarks Base temporal (agost 2026, FIX): `MIN(distribucio_animals.data_entrada)`
 * dels animals actius del lot, NO `lots.data_creacio`. `data_creacio`
 * és només la marca de temps de creació de la fila del lot a la BD i
 * no reflecteix quan els animals hi van entrar realment — des que
 * l'alta massiva permet indicar una `data_entrada` diferent d'avui
 * (docs/08_modul_llistat_actius.md, secció 4.3c) i que es pot corregir
 * a posteriori des de l'edició del lot (docs/14_modul_lots.md, secció
 * 2b), calcular "dies" a partir de `data_creacio` quedava desconnectat
 * d'aquest camp i mostrava xifres incorrectes (sempre ~0 en una alta
 * feta avui amb data d'entrada retroactiva).
 * @remarks Càlcul del consum mitjà: com que consums_pinso_nau registra
 * kg per ZONA (no per lot), es reparteix proporcionalment segons el
 * nombre d'animals de cada lot dins de la zona:
 *   consum_lot = (kg totals consumits per la zona des que existeix
 *                 registre / dies des de l'entrada dels animals del lot)
 *                × (animals del lot a la zona / animals totals actius
 *                   a la zona)
 * La mitjana es calcula sobre tot l'històric de consums de la zona,
 * dividit pels dies transcorreguts des de l'entrada (no una finestra
 * fixa de dies).
 * Si un lot no té cap consum registrat a la seva zona, consumMitjaKgDia
 * és null (no 0, per distingir "sense dades" de "consum zero real").
 *
 * @remarks Control d'accés: visible per als 3 rols — informació
 * operativa sense dades econòmiques ni sanitàries.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 * @remarks Límit (agost 2026): només es retornen els `limit` lots amb
 * l'entrada més recent (MIN(data_entrada) descendent) — abans es
 * retornaven tots, ordenats alfabèticament. Únic consumidor: el
 * Dashboard (GET /api/dashboard), que ara mostra només els 5 més
 * recents amb un enllaç al mòdul Lots per veure la resta.
 */
export async function getLotsActius(ctx: TenantContext, limit = 5): Promise<LotActiuBlock[]> {
  const rows = await queryTenant<{
    lotId: number
    nomLot: string
    nombreAnimals: string
    diesDesDeEntrada: string
    consumMitjaKgDia: string | null
  }>(
    ctx,
    `
    WITH animals_per_lot_zona AS (
      -- Animals actius, amb el seu lot, data d'entrada, i la zona
      -- física on són (via cort, o directament via da.zona_id si
      -- encara no tenen cort)
      SELECT
        l.id            AS lot_id,
        l.nom_lot,
        da.data_entrada,
        COALESCE(c.zona_id, da.zona_id) AS zona_id,
        da.animal_id
      FROM lots l
      JOIN distribucio_animals da ON da.lot_id = l.id AND da.data_sortida IS NULL
      JOIN animals a              ON a.id = da.animal_id AND a.estat_actiu = TRUE
      LEFT JOIN corts c           ON c.id = da.cort_id
    ),
    animals_per_zona AS (
      -- Total d'animals actius per zona (denominador del repartiment)
      SELECT zona_id, COUNT(*) AS total_animals_zona
      FROM animals_per_lot_zona
      WHERE zona_id IS NOT NULL
      GROUP BY zona_id
    ),
    consum_per_zona AS (
      -- Kg totals consumits per zona, tot l'històric registrat
      SELECT
        mf.zona_id,
        SUM(mf.kg_consumits) AS kg_totals
      FROM consums_pinso_nau mf
      GROUP BY mf.zona_id
    )
    SELECT
      apl.lot_id                                                     AS "lotId",
      apl.nom_lot                                                     AS "nomLot",
      COUNT(apl.animal_id)                                            AS "nombreAnimals",
      GREATEST(CURRENT_DATE - MIN(apl.data_entrada), 1)               AS "diesDesDeEntrada",
      CASE
        WHEN apz.total_animals_zona IS NULL OR cpz.kg_totals IS NULL THEN NULL
        ELSE ROUND(
          (cpz.kg_totals / GREATEST(CURRENT_DATE - MIN(apl.data_entrada), 1))
          * (COUNT(apl.animal_id)::numeric / apz.total_animals_zona),
          2
        )
      END                                                              AS "consumMitjaKgDia"
    FROM animals_per_lot_zona apl
    LEFT JOIN animals_per_zona apz ON apz.zona_id = apl.zona_id
    LEFT JOIN consum_per_zona cpz  ON cpz.zona_id = apl.zona_id
    GROUP BY apl.lot_id, apl.nom_lot, apz.total_animals_zona, cpz.kg_totals
    ORDER BY MIN(apl.data_entrada) DESC
    LIMIT $1
    `,
    [limit]
  )

  return rows.map((r) => ({
    lotId: r.lotId,
    nomLot: r.nomLot,
    nombreAnimals: Number(r.nombreAnimals),
    diesDesDeEntrada: Number(r.diesDesDeEntrada),
    consumMitjaKgDia: r.consumMitjaKgDia !== null ? Number(r.consumMitjaKgDia) : null,
  }))
}

/**
 * Retorna l'estoc actual de totes les sitges i magatzems de farratge
 * actius, amb el seu percentatge d'ocupació, ordenats de més buit a
 * més ple.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array amb l'estoc, capacitat, % d'ocupació i estat d'alerta
 * de cada magatzem/sitja, ordenat ascendentment per % d'ocupació
 * (els que no tenen capacitat definida van al final, sense ordre
 * significatiu possible)
 *
 * @remarks FIX (agost 2026, Bloc 5): abans reutilitzava la vista
 * v_estoc_magatzems, que no exposa `capacitat` (no es pot calcular
 * cap percentatge d'ocupació amb les seves columnes). Ara delega a
 * getEstocComplet() (src/lib/db/queries/logistica.ts) — la mateixa
 * query que ja alimenta la pantalla de Control d'Estoc, que sí
 * inclou `capacitat` — i es filtra només pels magatzems Actius,
 * equivalent al `WHERE estat = 'Actiu'` que ja aplicava la vista.
 * @remarks Ordenar "de més buit a més ple" també deixa els magatzems
 * Esgotats (0% d'ocupació) davant dels Baixos, exactament com ja
 * calia per a getAlertesEstoc() més avall — un únic ordre serveix
 * per als dos casos d'ús.
 * @remarks Control d'accés: Admin i Treballador (Veterinari no hi
 * té accés — dades operatives de logística, no clíniques).
 * @remarks Multitenancy: aïllat via queryTenant/search_path
 * (heretat de getEstocComplet).
 */
export async function getEstocMagatzems(ctx: TenantContext): Promise<EstocMagatzemBlock[]> {
  const complet = await getEstocComplet(ctx)

  const ambOcupacio = complet
    .filter((m) => m.estat === 'Actiu')
    .map((m) => ({
      id: m.id,
      nom: m.nom,
      tipus: m.tipus,
      estocActual: m.estocActual,
      unitat: m.unitat,
      capacitat: m.capacitat,
      percentatgeOcupacio:
        m.capacitat !== null && m.capacitat > 0
          ? Math.min(100, Math.round((m.estocActual / m.capacitat) * 100))
          : null,
      estatAlerta: m.estatAlerta,
    }))

  return ambOcupacio.sort(
    (a, b) => (a.percentatgeOcupacio ?? Infinity) - (b.percentatgeOcupacio ?? Infinity)
  )
}

/**
 * Retorna únicament els magatzems/sitges en estat Baix o Esgotat.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Subconjunt crític d'getEstocMagatzems()
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getAlertesEstoc(ctx: TenantContext): Promise<EstocMagatzemBlock[]> {
  const tots = await getEstocMagatzems(ctx)
  return tots.filter((m) => m.estatAlerta !== 'Normal')
}

/**
 * Retorna els animals amb bloqueig comercial actiu per període de supressió.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array d'animals en supressió, ordenats per data d'alliberament
 *
 * @remarks Reutilitza la vista v_animals_en_supressio (definida a
 * database/02_schema_tenant_template.sql).
 * @remarks Control d'accés: Admin i Veterinari (dada clínica/sanitària,
 * Treballador no hi té accés).
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getAnimalsEnSupressio(
  ctx: TenantContext
): Promise<AnimalEnSupressioBlock[]> {
  const rows = await queryTenant<{
    animalId: number
    dib: string
    nomMedicament: string
    dataAlliberament: string
    diesRestants: string
  }>(
    ctx,
    `SELECT animal_id AS "animalId", dib,
            nom_medicament AS "nomMedicament",
            data_alliberament AS "dataAlliberament",
            dies_restants_supressio AS "diesRestants"
     FROM v_animals_en_supressio
     LIMIT 20`
  )
  return rows.map((r) => ({ ...r, diesRestants: Number(r.diesRestants) }))
}

/**
 * Retorna les baixes (vendes o morts) més recents.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param limit - Nombre màxim de baixes a retornar (per defecte 10)
 * @returns Array de baixes recents, ordenades per data descendent
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getUltimesBaixes(
  ctx: TenantContext,
  limit = 10
): Promise<BaixaRecentBlock[]> {
  const rows = await queryTenant<{
    animalId: number
    dib: string
    motiu: 'Venda' | 'Mort'
    dataBaixa: string
  }>(
    ctx,
    `SELECT b.animal_id AS "animalId", a.dib,
            b.motiu, b.data_baixa AS "dataBaixa"
     FROM baixes b
     JOIN animals a ON a.id = b.animal_id
     ORDER BY b.data_baixa DESC, b.id DESC
     LIMIT $1`,
    [limit]
  )
  return rows
}

/**
 * Retorna el recompte d'animals actius agrupats per estat de salut.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array amb el recompte per a cada estat de salut
 *
 * @remarks Control d'accés: Admin i Veterinari (dada d'ordre clínic).
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getDistribucioSalut(
  ctx: TenantContext
): Promise<DistribucioSalutBlock[]> {
  const rows = await queryTenant<{
    estatSalut: 'Sa' | 'En tractament' | 'Observació' | 'Crític'
    total: string
  }>(
    ctx,
    `SELECT estat_salut AS "estatSalut", COUNT(*) AS total
     FROM animals
     WHERE estat_actiu = TRUE
     GROUP BY estat_salut
     ORDER BY estat_salut`
  )
  return rows.map((r) => ({ ...r, total: Number(r.total) }))
}
