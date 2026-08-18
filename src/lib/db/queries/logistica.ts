import { queryTenant, type TenantContext } from '../client'
import type {
  EstocMagatzemComplet,
  EstatAlerta,
  CatalegsConsum,
  TipusPinso,
  TipusMagatzem,
  TipusLlet,
  Sitja,
  MagatzemFarratge,
  ConsumHistorial,
  EntradaPendent,
  ActualitzarConsumInput,
  CategoriaCostMagatzem,
} from '@/types/logistica'
import { calcularQuantitatEnTones } from '@/lib/logistica/logistica-calculs'

/**
 * Retorna l'estoc de tots els magatzems i sitges (actius i
 * deshabilitats), amb l'estat d'alerta ja resolt.
 *
 * @remarks Model ACTUALITZAT juliol 2026 (migració
 * 14_migracio_magatzems_granja_directa.sql): el nom d'un magatzem
 * ve de la seva pròpia columna `nom` (abans es "manllevava" el nom
 * de la zona on vivia, que ja no existeix); el tipus ve del catàleg
 * tancat `tipus_magatzem_cataleg` (abans text lliure).
 * @remarks NO reutilitza la vista v_estoc_magatzems (usada al
 * Dashboard) perquè aquesta filtra `WHERE estat = 'Actiu'`. La
 * pantalla de Control d'Estoc necessita veure TOTS els magatzems.
 * @remarks FIX (juliol 2026, arrossegat de la versió anterior):
 * l'ORDER BY amb expressions està embolicat en una subconsulta —
 * PostgreSQL no permet expressions a l'ORDER BY directament sobre
 * un UNION ALL.
 * @remarks FIX (juliol 2026): els CASE d'`estatAlerta` emeten
 * directament la grafia del domini (`Normal`/`Baix`/`Esgotat`),
 * coherent amb el tipus `EstatAlerta`. Abans emetien majúscules
 * (`NORMAL`/`BAIX`/`ESGOTAT`) i trencaven el type-check.
 * @remarks Control d'accés: Admin i Treballador (lectura), Veterinari
 * sense accés.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getEstocComplet(ctx: TenantContext): Promise<EstocMagatzemComplet[]> {
  const rows = await queryTenant<{
    tipus: 'sitja' | 'magatzem'
    id: number
    nom: string
    tipusProducte: string | null
    estocActual: string
    unitat: 'kg' | 'tones'
    capacitat: string | null
    estocMinimEfectiu: string
    estat: 'Actiu' | 'Deshabilitat'
    estatAlerta: EstatAlerta
  }>(
    ctx,
    `SELECT * FROM (
       SELECT
         'sitja' AS tipus,
         s.id,
         s.nom,
         tp.nom AS "tipusProducte",
         s.estoc_actual_kg AS "estocActual",
         'kg' AS unitat,
         s.capacitat_kg AS capacitat,
         COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) AS "estocMinimEfectiu",
         s.estat,
         CASE
           WHEN s.estoc_actual_kg = 0 THEN 'Esgotat'
           WHEN s.estoc_actual_kg <= COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) THEN 'Baix'
           ELSE 'Normal'
         END AS "estatAlerta"
       FROM sitges s
       LEFT JOIN tipus_pinso_cataleg tp ON tp.id = s.tipus_pinso_id
       CROSS JOIN configuracio_general cg

       UNION ALL

       SELECT
         'magatzem' AS tipus,
         mf.id,
         mf.nom,
         tm.nom AS "tipusProducte",
         mf.estoc_actual_tones AS "estocActual",
         'tones' AS unitat,
         mf.capacitat_maxima_tones AS capacitat,
         COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones) AS "estocMinimEfectiu",
         mf.estat,
         CASE
           WHEN mf.estoc_actual_tones = 0 THEN 'Esgotat'
           WHEN mf.estoc_actual_tones <= COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones) THEN 'Baix'
           ELSE 'Normal'
         END AS "estatAlerta"
       FROM magatzems_farratge mf
       LEFT JOIN tipus_magatzem_cataleg tm ON tm.id = mf.tipus_magatzem_id
       CROSS JOIN configuracio_general cg
     ) combined
     ORDER BY "estatAlerta" = 'Esgotat' DESC, "estatAlerta" = 'Baix' DESC, nom`
  )
  return rows.map((r) => ({
    ...r,
    estocActual: Number(r.estocActual),
    capacitat: r.capacitat !== null ? Number(r.capacitat) : null,
    estocMinimEfectiu: Number(r.estocMinimEfectiu),
  }))
}

/**
 * Retorna els catàlegs necessaris per al formulari de Consums
 * Massius: orígens (només magatzems/sitges ACTIUS) i destins
 * (zones on hi ha animals que consumeixen).
 *
 * @remarks Model ACTUALITZAT juliol 2026: el nom d'un magatzem ve de
 * la seva pròpia columna `nom`.
 * @remarks Destí filtrat a NAU_ANIMALS i PASTURA únicament.
 * @remarks Cada origen inclou zonaVinculadaId/nomZonaVinculada — si
 * n'hi ha, el client precompleta i bloqueja el Destí automàticament.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getCatalegsConsum(ctx: TenantContext): Promise<CatalegsConsum> {
  const [sitges, magatzems, zones] = await Promise.all([
    queryTenant<{ id: number; nom: string; zonaVinculadaId: number | null; nomZonaVinculada: string | null }>(
      ctx,
      `SELECT s.id, s.nom,
              s.zona_vinculada_id AS "zonaVinculadaId",
              z.nom AS "nomZonaVinculada"
       FROM sitges s
       LEFT JOIN zones_infraestructura z ON z.id = s.zona_vinculada_id
       WHERE s.estat = 'Actiu'
       ORDER BY s.nom`
    ),
    queryTenant<{
      id: number
      nom: string
      pesMitjaBalaKg: string | null
      zonaVinculadaId: number | null
      nomZonaVinculada: string | null
    }>(
      ctx,
      `SELECT mf.id, mf.nom,
              mf.pes_mitja_bala_kg AS "pesMitjaBalaKg",
              mf.zona_vinculada_id AS "zonaVinculadaId",
              z.nom AS "nomZonaVinculada"
       FROM magatzems_farratge mf
       LEFT JOIN zones_infraestructura z ON z.id = mf.zona_vinculada_id
       WHERE mf.estat = 'Actiu'
       ORDER BY mf.nom`
    ),
    queryTenant<{ id: number; nom: string; tipusZona: 'NAU_ANIMALS' | 'PASTURA' }>(
      ctx,
      `SELECT id, nom, tipus_zona AS "tipusZona"
       FROM zones_infraestructura
       WHERE tipus_zona IN ('NAU_ANIMALS', 'PASTURA')
       ORDER BY nom`
    ),
  ])

  return {
    origens: [
      ...sitges.map((s) => ({
        tipus: 'sitja' as const,
        id: s.id,
        nom: s.nom,
        pesMitjaBalaKg: null,
        zonaVinculadaId: s.zonaVinculadaId,
        nomZonaVinculada: s.nomZonaVinculada,
      })),
      ...magatzems.map((m) => ({
        tipus: 'magatzem' as const,
        id: m.id,
        nom: m.nom,
        pesMitjaBalaKg: m.pesMitjaBalaKg !== null ? Number(m.pesMitjaBalaKg) : null,
        zonaVinculadaId: m.zonaVinculadaId,
        nomZonaVinculada: m.nomZonaVinculada,
      })),
    ],
    destins: zones,
  }
}

/** Part comuna (UNION ALL) reutilitzada pel recompte i pel llistat paginat. */
const HISTORIAL_CONSUMS_UNION = `
       SELECT
         cp.id,
         'sitja' AS "tipusOrigen",
         s.nom AS "nomOrigen",
         tp.nom AS "tipusProducte",
         z.nom AS "nomDesti",
         cp.data,
         cp.kg_consumits AS "quantitat",
         'kg' AS unitat,
         cp.cost_total AS "costTotal"
       FROM consums_pinso_nau cp
       JOIN sitges s ON s.id = cp.sitge_id
       LEFT JOIN tipus_pinso_cataleg tp ON tp.id = s.tipus_pinso_id
       JOIN zones_infraestructura z ON z.id = cp.zona_id
       WHERE cp.data >= $1::date AND cp.data <= $2::date

       UNION ALL

       SELECT
         mf.id,
         'magatzem' AS "tipusOrigen",
         mg.nom AS "nomOrigen",
         tm.nom AS "tipusProducte",
         z.nom AS "nomDesti",
         mf.data,
         mf.quantitat,
         mf.unitat::text AS unitat,
         mf.cost_total AS "costTotal"
       FROM moviments_farratge mf
       JOIN magatzems_farratge mg ON mg.id = mf.magatzem_id
       LEFT JOIN tipus_magatzem_cataleg tm ON tm.id = mg.tipus_magatzem_id
       JOIN zones_infraestructura z ON z.id = mf.zona_desti_id
       WHERE mf.data >= $1::date AND mf.data <= $2::date`

type HistorialConsumsFiltres = {
  dataInici: string
  dataFi: string
  tipusOrigen?: 'sitja' | 'magatzem'
  cerca?: string
  pagina: number
  midaPagina: number
}

/**
 * Retorna l'historial de consums (pinso de sitja + farratge/palla de
 * magatzem) dins d'un rang de dates, amb l'origen, el tipus de
 * producte consumit (Ex: "Palla", del catàleg de Tipus de Magatzem)
 * i el destí (nau/pastura) — per saber on i quan s'ha fet cada
 * consum.
 *
 * @remarks Combina `consums_pinso_nau` i `moviments_farratge` amb
 * UNION ALL, mateix criteri que `getFetsAlimentacio`
 * (src/lib/db/queries/costos.ts) — el consum de palla no té taula
 * pròpia, només es distingeix pel `tipus_magatzem_id` del magatzem
 * d'origen.
 * @remarks PAGINACIÓ REAL (agost 2026, FIX): el filtre per tipus
 * d'origen i el cercador de text es feien al client, assumint que el
 * dataset d'un rang de dates és petit — deixa de complir-se si
 * s'escull un rang ampli en una granja amb molt de volum. Ara
 * `tipusOrigen` i `cerca` també viatgen com a paràmetres i es
 * resolen amb LIMIT/OFFSET real al backend, junt amb el rang de
 * dates (que ja hi anava).
 * @remarks Control d'accés: Admin i Treballador. Veterinari sense accés.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getHistorialConsumsPaginat(
  ctx: TenantContext,
  filtres: HistorialConsumsFiltres
): Promise<{ items: ConsumHistorial[]; total: number }> {
  const params: unknown[] = [filtres.dataInici, filtres.dataFi]
  const condicions: string[] = []

  if (filtres.tipusOrigen) {
    params.push(filtres.tipusOrigen)
    condicions.push(`"tipusOrigen" = $${params.length}`)
  }
  if (filtres.cerca) {
    params.push(`%${filtres.cerca}%`)
    condicions.push(
      `("nomOrigen" ILIKE $${params.length} OR "nomDesti" ILIKE $${params.length} OR "tipusProducte" ILIKE $${params.length})`
    )
  }
  const where = condicions.length > 0 ? `WHERE ${condicions.join(' AND ')}` : ''

  type FilaHistorial = {
    id: number
    tipusOrigen: 'sitja' | 'magatzem'
    nomOrigen: string
    tipusProducte: string | null
    nomDesti: string
    data: string
    quantitat: string
    unitat: string
    costTotal: string | null
  }

  const [totalRows, rows] = await Promise.all([
    queryTenant<{ total: string }>(
      ctx,
      `SELECT COUNT(*)::text AS total FROM (${HISTORIAL_CONSUMS_UNION}) combined ${where}`,
      params
    ),
    queryTenant<FilaHistorial>(
      ctx,
      `SELECT * FROM (${HISTORIAL_CONSUMS_UNION}) combined
       ${where}
       ORDER BY data DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filtres.midaPagina, (filtres.pagina - 1) * filtres.midaPagina]
    ),
  ])

  return {
    items: rows.map((r) => ({
      ...r,
      quantitat: Number(r.quantitat),
      costTotal: r.costTotal !== null ? Number(r.costTotal) : null,
    })),
    total: Number(totalRows[0]?.total ?? 0),
  }
}

/**
 * Registra un consum massiu, escrivint a la taula corresponent
 * segons el tipus d'origen, i descompta l'estoc.
 * @remarks Sense canvis respecte a la versió anterior — no
 * referencia `nom` ni `tipus_magatzem_id`.
 */
export async function registrarConsum(
  ctx: TenantContext,
  params: {
    origenTipus: 'sitja' | 'magatzem'
    origenId: number
    zonaDestiId: number
    quantitat: number
    unitat: 'kg' | 'Tones' | 'Unitats'
    data: string
  }
): Promise<{ estocResultant: number }> {
  if (params.origenTipus === 'sitja') {
    const rows = await queryTenant<{ estoc_actual_kg: string }>(
      ctx,
      `WITH nou_consum AS (
         INSERT INTO consums_pinso_nau (zona_id, sitge_id, data, kg_consumits, registrat_per, cost_total)
         SELECT $1, $2, $3, $4, $5, $4 * s.preu_mitja_kg
         FROM sitges s WHERE s.id = $2
       ),
       actualitza_estoc AS (
         UPDATE sitges
         SET estoc_actual_kg = estoc_actual_kg - $4
         WHERE id = $2
         RETURNING estoc_actual_kg
       )
       SELECT estoc_actual_kg FROM actualitza_estoc`,
      [params.zonaDestiId, params.origenId, params.data, params.quantitat, ctx.userId]
    )
    return { estocResultant: Number(rows[0]?.estoc_actual_kg ?? 0) }
  }

  const magatzemRows = await queryTenant<{ pes_mitja_bala_kg: string | null }>(
    ctx,
    `SELECT pes_mitja_bala_kg FROM magatzems_farratge WHERE id = $1`,
    [params.origenId]
  )
  const pesMitjaBala = magatzemRows[0]?.pes_mitja_bala_kg
  const pesMitjaBalaNum = pesMitjaBala !== null && pesMitjaBala !== undefined ? Number(pesMitjaBala) : null

  const quantitatTonesReal = calcularQuantitatEnTones(params.quantitat, params.unitat, pesMitjaBalaNum)

  const rows = await queryTenant<{ estoc_actual_tones: string }>(
    ctx,
    `WITH nou_moviment AS (
       INSERT INTO moviments_farratge (
         magatzem_id, zona_desti_id, data, quantitat, unitat,
         quantitat_kg_real, registrat_per, cost_total
       )
       SELECT $1, $2, $3, $4, $5, $6, $7, ($6::decimal / 1000) * mf.preu_mitja_tona
       FROM magatzems_farratge mf WHERE mf.id = $1
     ),
     actualitza_estoc AS (
       UPDATE magatzems_farratge
       SET estoc_actual_tones = estoc_actual_tones - $8
       WHERE id = $1
       RETURNING estoc_actual_tones
     )
     SELECT estoc_actual_tones FROM actualitza_estoc`,
    [
      params.origenId,
      params.zonaDestiId,
      params.data,
      params.quantitat,
      params.unitat,
      quantitatTonesReal * 1000,
      ctx.userId,
      quantitatTonesReal,
    ]
  )
  return { estocResultant: Number(rows[0]?.estoc_actual_tones ?? 0) }
}

/**
 * Canvia l'estat (Actiu/Deshabilitat) d'una sitja o magatzem de farratge.
 * @remarks Sense canvis respecte a la versió anterior.
 */
export async function canviarEstatMagatzem(
  ctx: TenantContext,
  tipus: 'sitja' | 'magatzem',
  id: number,
  estat: 'Actiu' | 'Deshabilitat'
): Promise<void> {
  const taula = tipus === 'sitja' ? 'sitges' : 'magatzems_farratge'
  await queryTenant(ctx, `UPDATE ${taula} SET estat = $1 WHERE id = $2`, [estat, id])
}

/**
 * Retorna el catàleg complet de tipus de pinso, amb els seus
 * components (ingredients i percentatges).
 * @remarks Sense canvis respecte a la versió anterior.
 */
export async function getTipusPinsoCataleg(ctx: TenantContext): Promise<TipusPinso[]> {
  const [tipus, components] = await Promise.all([
    queryTenant<{ id: number; codi: string; nom: string }>(
      ctx,
      `SELECT id, codi, nom FROM tipus_pinso_cataleg ORDER BY nom`
    ),
    queryTenant<{ id: number; tipusPinsoId: number; nomComponent: string; percentatge: string }>(
      ctx,
      `SELECT id, tipus_pinso_id AS "tipusPinsoId", nom_component AS "nomComponent", percentatge
       FROM component_pinso ORDER BY nom_component`
    ),
  ])

  return tipus.map((t) => ({
    ...t,
    components: components
      .filter((c) => c.tipusPinsoId === t.id)
      .map((c) => ({ id: c.id, nomComponent: c.nomComponent, percentatge: Number(c.percentatge) })),
  }))
}

/**
 * Crea un tipus de pinso nou amb la seva composició.
 * @remarks Sense canvis respecte a la versió anterior.
 */
export async function crearTipusPinso(
  ctx: TenantContext,
  params: { codi: string; nom: string; components: { nomComponent: string; percentatge: number }[] }
): Promise<{ id: number }> {
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `WITH nou_tipus AS (
       INSERT INTO tipus_pinso_cataleg (codi, nom)
       VALUES ($1, $2)
       RETURNING id
     ),
     nous_components AS (
       INSERT INTO component_pinso (tipus_pinso_id, nom_component, percentatge)
       SELECT nt.id, c.nom, c.percentatge
       FROM nou_tipus nt
       CROSS JOIN UNNEST($3::text[], $4::decimal[]) AS c(nom, percentatge)
     )
     SELECT id FROM nou_tipus`,
    [
      params.codi,
      params.nom,
      params.components.map((c) => c.nomComponent),
      params.components.map((c) => c.percentatge),
    ]
  )
  return rows[0]
}

/**
 * Actualitza un tipus de pinso existent, substituint completament
 * la seva llista de components.
 * @remarks Sense canvis respecte a la versió anterior.
 */
export async function actualitzarTipusPinso(
  ctx: TenantContext,
  id: number,
  params: { codi: string; nom: string; components: { nomComponent: string; percentatge: number }[] }
): Promise<void> {
  await queryTenant(
    ctx,
    `WITH actualitza_tipus AS (
       UPDATE tipus_pinso_cataleg SET codi = $2, nom = $3 WHERE id = $1
     ),
     esborra_components AS (
       DELETE FROM component_pinso WHERE tipus_pinso_id = $1
     )
     INSERT INTO component_pinso (tipus_pinso_id, nom_component, percentatge)
     SELECT $1::integer, c.nom, c.percentatge
     FROM UNNEST($4::text[], $5::decimal[]) AS c(nom, percentatge)`,
    [
      id,
      params.codi,
      params.nom,
      params.components.map((c) => c.nomComponent),
      params.components.map((c) => c.percentatge),
    ]
  )
}

/**
 * Elimina un tipus de pinso del catàleg (i els seus components, en
 * cascada).
 * @remarks Si alguna sitja té aquest tipus assignat, la BD ho
 * rebutja per FK (ON DELETE RESTRICT a `sitges.tipus_pinso_id`) —
 * es tradueix a un 409 amb missatge clar a l'endpoint.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function eliminarTipusPinso(ctx: TenantContext, id: number): Promise<void> {
  await queryTenant(ctx, `DELETE FROM tipus_pinso_cataleg WHERE id = $1`, [id])
}

/**
 * Retorna el catàleg tancat de Tipus de Magatzem (Palla, Alfals,
 * Llet en pols...).
 *
 * @remarks Nou juliol 2026 (migració
 * 14_migracio_magatzems_granja_directa.sql) — substitueix el camp
 * de text lliure "tipus_farratge".
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getTipusMagatzemCataleg(ctx: TenantContext): Promise<TipusMagatzem[]> {
  return queryTenant<TipusMagatzem>(
    ctx,
    `SELECT id, nom, categoria_cost AS "categoriaCost" FROM tipus_magatzem_cataleg ORDER BY nom`
  )
}

/**
 * Crea un tipus de magatzem nou al catàleg.
 * @remarks `nom` té una constraint UNIQUE — un nom duplicat
 * llençarà un error que l'endpoint ha de traduir a un missatge clar.
 * @remarks `categoriaCost` (agost 2026): decideix si els magatzems
 * d'aquest tipus imputen cost a "Cost alimentació" a Costos (veure
 * getFetsAlimentacio, src/lib/db/queries/costos.ts).
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function crearTipusMagatzem(
  ctx: TenantContext,
  params: { nom: string; categoriaCost: CategoriaCostMagatzem }
): Promise<{ id: number }> {
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `INSERT INTO tipus_magatzem_cataleg (nom, categoria_cost) VALUES ($1, $2) RETURNING id`,
    [params.nom, params.categoriaCost]
  )
  return rows[0]
}

/**
 * Actualitza un tipus de magatzem existent.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function actualitzarTipusMagatzem(
  ctx: TenantContext,
  id: number,
  params: { nom: string; categoriaCost: CategoriaCostMagatzem }
): Promise<void> {
  await queryTenant(
    ctx,
    `UPDATE tipus_magatzem_cataleg SET nom = $1, categoria_cost = $2 WHERE id = $3`,
    [params.nom, params.categoriaCost, id]
  )
}

/**
 * Elimina un tipus de magatzem del catàleg.
 * @remarks `tipus_magatzem_id` és NOT NULL a `magatzems_farratge` —
 * si algun magatzem té aquest tipus assignat, la BD ho rebutja per
 * FK (ON DELETE RESTRICT) — es tradueix a un 409 amb missatge clar
 * a l'endpoint.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function eliminarTipusMagatzem(ctx: TenantContext, id: number): Promise<void> {
  await queryTenant(ctx, `DELETE FROM tipus_magatzem_cataleg WHERE id = $1`, [id])
}

/**
 * Retorna el catàleg de Tipus de Llet (fórmules de llet en pols),
 * amb els seus components.
 *
 * @remarks Nou juliol 2026 — pensat per a un futur mòdul de costos
 * de vedells mamons, NO vinculat directament a cap magatzem.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getTipusLletCataleg(ctx: TenantContext): Promise<TipusLlet[]> {
  const [tipus, components] = await Promise.all([
    queryTenant<{ id: number; codi: string; nom: string }>(
      ctx,
      `SELECT id, codi, nom FROM tipus_llet_cataleg ORDER BY nom`
    ),
    queryTenant<{ id: number; tipusLletId: number; nomComponent: string; percentatge: string }>(
      ctx,
      `SELECT id, tipus_llet_id AS "tipusLletId", nom_component AS "nomComponent", percentatge
       FROM component_llet ORDER BY nom_component`
    ),
  ])

  return tipus.map((t) => ({
    ...t,
    components: components
      .filter((c) => c.tipusLletId === t.id)
      .map((c) => ({ id: c.id, nomComponent: c.nomComponent, percentatge: Number(c.percentatge) })),
  }))
}

/**
 * Crea un tipus de llet nou amb la seva composició.
 * @remarks Mateix patró que crearTipusPinso.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function crearTipusLlet(
  ctx: TenantContext,
  params: { codi: string; nom: string; components: { nomComponent: string; percentatge: number }[] }
): Promise<{ id: number }> {
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `WITH nou_tipus AS (
       INSERT INTO tipus_llet_cataleg (codi, nom)
       VALUES ($1, $2)
       RETURNING id
     ),
     nous_components AS (
       INSERT INTO component_llet (tipus_llet_id, nom_component, percentatge)
       SELECT nt.id, c.nom, c.percentatge
       FROM nou_tipus nt
       CROSS JOIN UNNEST($3::text[], $4::decimal[]) AS c(nom, percentatge)
     )
     SELECT id FROM nou_tipus`,
    [
      params.codi,
      params.nom,
      params.components.map((c) => c.nomComponent),
      params.components.map((c) => c.percentatge),
    ]
  )
  return rows[0]
}

/**
 * Actualitza un tipus de llet existent, substituint completament la
 * seva llista de components.
 * @remarks Mateix patró que actualitzarTipusPinso.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function actualitzarTipusLlet(
  ctx: TenantContext,
  id: number,
  params: { codi: string; nom: string; components: { nomComponent: string; percentatge: number }[] }
): Promise<void> {
  await queryTenant(
    ctx,
    `WITH actualitza_tipus AS (
       UPDATE tipus_llet_cataleg SET codi = $2, nom = $3 WHERE id = $1
     ),
     esborra_components AS (
       DELETE FROM component_llet WHERE tipus_llet_id = $1
     )
     INSERT INTO component_llet (tipus_llet_id, nom_component, percentatge)
     SELECT $1::integer, c.nom, c.percentatge
     FROM UNNEST($4::text[], $5::decimal[]) AS c(nom, percentatge)`,
    [
      id,
      params.codi,
      params.nom,
      params.components.map((c) => c.nomComponent),
      params.components.map((c) => c.percentatge),
    ]
  )
}

/**
 * Elimina un tipus de llet del catàleg (i els seus components, en
 * cascada).
 * @remarks No té cap FK entrant des de cap magatzem (docs/09, secció
 * 4b) — sempre es pot eliminar sense restricció.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function eliminarTipusLlet(ctx: TenantContext, id: number): Promise<void> {
  await queryTenant(ctx, `DELETE FROM tipus_llet_cataleg WHERE id = $1`, [id])
}

/**
 * Retorna totes les sitges amb el nom de la seva ubicació i del
 * tipus de pinso que emmagatzemen.
 * @remarks Sense canvis respecte a la versió anterior.
 */
export async function getSitges(ctx: TenantContext): Promise<Sitja[]> {
  const rows = await queryTenant<{
    id: number
    nom: string
    ubicacioId: number
    nomUbicacio: string
    tipusPinsoId: number | null
    nomTipusPinso: string | null
    capacitatKg: string | null
    estocActualKg: string
    estocMinimKg: string | null
    zonaVinculadaId: number | null
    nomZonaVinculada: string | null
    estat: 'Actiu' | 'Deshabilitat'
    preuMitjaKg: string
  }>(
    ctx,
    `SELECT
       s.id, s.nom,
       s.ubicacio_id  AS "ubicacioId",
       u.nom          AS "nomUbicacio",
       s.tipus_pinso_id AS "tipusPinsoId",
       tp.nom         AS "nomTipusPinso",
       s.capacitat_kg AS "capacitatKg",
       s.estoc_actual_kg AS "estocActualKg",
       s.estoc_minim_kg  AS "estocMinimKg",
       s.zona_vinculada_id AS "zonaVinculadaId",
       zv.nom AS "nomZonaVinculada",
       s.estat,
       s.preu_mitja_kg AS "preuMitjaKg"
     FROM sitges s
     JOIN ubicacions u ON u.id = s.ubicacio_id
     LEFT JOIN tipus_pinso_cataleg tp ON tp.id = s.tipus_pinso_id
     LEFT JOIN zones_infraestructura zv ON zv.id = s.zona_vinculada_id
     ORDER BY s.nom`
  )
  return rows.map((r) => ({
    ...r,
    capacitatKg: r.capacitatKg !== null ? Number(r.capacitatKg) : null,
    estocActualKg: Number(r.estocActualKg),
    estocMinimKg: r.estocMinimKg !== null ? Number(r.estocMinimKg) : null,
    preuMitjaKg: Number(r.preuMitjaKg),
  }))
}

/**
 * Crea una sitja nova.
 * @remarks Sense canvis respecte a la versió anterior.
 */
export async function crearSitja(
  ctx: TenantContext,
  params: {
    nom: string
    ubicacioId: number
    tipusPinsoId?: number
    capacitatKg?: number
    estocActualKg: number
    estocMinimKg?: number
    zonaVinculadaId?: number
  }
): Promise<{ id: number }> {
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `INSERT INTO sitges (nom, ubicacio_id, tipus_pinso_id, capacitat_kg, estoc_actual_kg, estoc_minim_kg, zona_vinculada_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      params.nom,
      params.ubicacioId,
      params.tipusPinsoId ?? null,
      params.capacitatKg ?? null,
      params.estocActualKg,
      params.estocMinimKg ?? null,
      params.zonaVinculadaId ?? null,
    ]
  )
  return rows[0]
}

/**
 * Actualitza una sitja existent (la ubicació no es pot canviar).
 * @remarks `preuMitjaKg` (agost 2026) és opcional — si no s'informa
 * es manté el valor existent (`COALESCE`), per permetre informar-lo
 * a posteriori sense obligar a repetir-lo a cada edició.
 */
export async function actualitzarSitja(
  ctx: TenantContext,
  id: number,
  params: {
    nom: string
    tipusPinsoId?: number
    capacitatKg?: number
    estocActualKg: number
    estocMinimKg?: number
    zonaVinculadaId?: number
    preuMitjaKg?: number
  }
): Promise<void> {
  await queryTenant(
    ctx,
    `UPDATE sitges
     SET nom = $1, tipus_pinso_id = $2, capacitat_kg = $3, estoc_actual_kg = $4,
         estoc_minim_kg = $5, zona_vinculada_id = $6, preu_mitja_kg = COALESCE($7, preu_mitja_kg)
     WHERE id = $8`,
    [
      params.nom,
      params.tipusPinsoId ?? null,
      params.capacitatKg ?? null,
      params.estocActualKg,
      params.estocMinimKg ?? null,
      params.zonaVinculadaId ?? null,
      params.preuMitjaKg ?? null,
      id,
    ]
  )
}

/**
 * Elimina una sitja.
 * @remarks Si hi ha consums registrats que en depenen
 * (`consums_pinso_nau`), la BD ho rebutja per FK (ON DELETE
 * RESTRICT) — es tradueix a un 409 amb missatge clar a l'endpoint.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function eliminarSitja(ctx: TenantContext, id: number): Promise<void> {
  await queryTenant(ctx, `DELETE FROM sitges WHERE id = $1`, [id])
}

/**
 * Retorna tots els magatzems amb el nom de la seva granja i tipus.
 *
 * @remarks Model ACTUALITZAT juliol 2026: JOIN a `ubicacions`
 * (granja, directe) en comptes de `zones_infraestructura`, i a
 * `tipus_magatzem_cataleg` en comptes del text lliure "tipus_farratge".
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getMagatzems(ctx: TenantContext): Promise<MagatzemFarratge[]> {
  const rows = await queryTenant<{
    id: number
    nom: string
    ubicacioId: number
    nomUbicacio: string
    tipusMagatzemId: number
    nomTipusMagatzem: string
    capacitatMaximaTones: string | null
    estocActualTones: string
    estocMinimTones: string | null
    pesMitjaBalaKg: string | null
    zonaVinculadaId: number | null
    nomZonaVinculada: string | null
    estat: 'Actiu' | 'Deshabilitat'
    preuMitjaTona: string
  }>(
    ctx,
    `SELECT
       mf.id, mf.nom,
       mf.ubicacio_id AS "ubicacioId",
       u.nom          AS "nomUbicacio",
       mf.tipus_magatzem_id AS "tipusMagatzemId",
       tm.nom               AS "nomTipusMagatzem",
       mf.capacitat_maxima_tones AS "capacitatMaximaTones",
       mf.estoc_actual_tones     AS "estocActualTones",
       mf.estoc_minim_tones      AS "estocMinimTones",
       mf.pes_mitja_bala_kg      AS "pesMitjaBalaKg",
       mf.zona_vinculada_id      AS "zonaVinculadaId",
       zv.nom                    AS "nomZonaVinculada",
       mf.estat,
       mf.preu_mitja_tona        AS "preuMitjaTona"
     FROM magatzems_farratge mf
     JOIN ubicacions u ON u.id = mf.ubicacio_id
     JOIN tipus_magatzem_cataleg tm ON tm.id = mf.tipus_magatzem_id
     LEFT JOIN zones_infraestructura zv ON zv.id = mf.zona_vinculada_id
     ORDER BY mf.nom`
  )
  return rows.map((r) => ({
    ...r,
    capacitatMaximaTones: r.capacitatMaximaTones !== null ? Number(r.capacitatMaximaTones) : null,
    estocActualTones: Number(r.estocActualTones),
    estocMinimTones: r.estocMinimTones !== null ? Number(r.estocMinimTones) : null,
    pesMitjaBalaKg: r.pesMitjaBalaKg !== null ? Number(r.pesMitjaBalaKg) : null,
    preuMitjaTona: Number(r.preuMitjaTona),
  }))
}

/**
 * Crea un magatzem nou, vinculat directament a una granja.
 *
 * @remarks Model ACTUALITZAT juliol 2026: ja no requereix cap zona
 * de tipus COBERT_EMMAGATZEMATGE — `ubicacioId` és directament la
 * granja. `nom` és ara un camp propi obligatori.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function crearMagatzem(
  ctx: TenantContext,
  params: {
    nom: string
    ubicacioId: number
    tipusMagatzemId: number
    capacitatMaximaTones?: number
    estocActualTones: number
    estocMinimTones?: number
    pesMitjaBalaKg?: number
    zonaVinculadaId?: number
  }
): Promise<{ id: number }> {
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `INSERT INTO magatzems_farratge (
       nom, ubicacio_id, tipus_magatzem_id, capacitat_maxima_tones,
       estoc_actual_tones, estoc_minim_tones, pes_mitja_bala_kg, zona_vinculada_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      params.nom,
      params.ubicacioId,
      params.tipusMagatzemId,
      params.capacitatMaximaTones ?? null,
      params.estocActualTones,
      params.estocMinimTones ?? null,
      params.pesMitjaBalaKg ?? null,
      params.zonaVinculadaId ?? null,
    ]
  )
  return rows[0]
}

/**
 * Actualitza un magatzem existent (la granja no es pot canviar).
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function actualitzarMagatzem(
  ctx: TenantContext,
  id: number,
  params: {
    nom: string
    tipusMagatzemId: number
    capacitatMaximaTones?: number
    estocActualTones: number
    estocMinimTones?: number
    pesMitjaBalaKg?: number
    zonaVinculadaId?: number
    preuMitjaTona?: number
  }
): Promise<void> {
  await queryTenant(
    ctx,
    `UPDATE magatzems_farratge
     SET nom = $1, tipus_magatzem_id = $2, capacitat_maxima_tones = $3, estoc_actual_tones = $4,
         estoc_minim_tones = $5, pes_mitja_bala_kg = $6, zona_vinculada_id = $7,
         preu_mitja_tona = COALESCE($8, preu_mitja_tona)
     WHERE id = $9`,
    [
      params.nom,
      params.tipusMagatzemId,
      params.capacitatMaximaTones ?? null,
      params.estocActualTones,
      params.estocMinimTones ?? null,
      params.pesMitjaBalaKg ?? null,
      params.zonaVinculadaId ?? null,
      params.preuMitjaTona ?? null,
      id,
    ]
  )
}

/**
 * Elimina un magatzem de farratge.
 * @remarks Si hi ha consums registrats que en depenen
 * (`moviments_farratge`), la BD ho rebutja per FK (ON DELETE
 * RESTRICT) — es tradueix a un 409 amb missatge clar a l'endpoint.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function eliminarMagatzem(ctx: TenantContext, id: number): Promise<void> {
  await queryTenant(ctx, `DELETE FROM magatzems_farratge WHERE id = $1`, [id])
}

/**
 * Registra una entrada d'estoc repartida manualment entre diversos
 * silos o magatzems del mateix tipus, i opcionalment assigna un
 * tipus de pinso comú a totes les sitges incloses en el repartiment.
 *
 * @remarks Preu (agost 2026, mòdul de Costos): cada fila pot incloure
 * `preuTotal` (cost pagat per aquesta quantitat en aquest repartiment).
 * @remarks FIX (agost 2026): abans, deixar `preuTotal` en blanc es
 * tractava com 0 i s'arrossegava immediatament al preu mitjà ponderat
 * cap avall (bug real, no només "no reflecteix més tard"). Ara, si no
 * s'informa `preuTotal`, el preu mitjà de la sitja/magatzem NO es
 * toca — l'entrada queda registrada a `entrades_estoc` amb
 * `preu_total = NULL` ("pendent"), completable més tard des de
 * "Entrades pendents de preu" (`completarPreuEntrada`), que llavors
 * sí recalcula el preu mitjà i repercuteix el cost als consums ja
 * registrats des de la data d'aquesta entrada.
 * @remarks `entrades_estoc` és ara la font de veritat per a la data
 * de cada entrada (abans no es guardava enlloc, només l'`UPDATE` cec
 * de l'estoc).
 */
export async function registrarEntradaEstoc(
  ctx: TenantContext,
  params: {
    tipus: 'sitja' | 'magatzem'
    data: string
    repartiment: { id: number; quantitat: number; preuTotal?: number; nombreBales?: number }[]
    tipusPinsoId?: number
  }
): Promise<{ nombreActualitzats: number }> {
  const ids = params.repartiment.map((r) => r.id)
  const quantitats = params.repartiment.map((r) => r.quantitat)
  const preusTotals = params.repartiment.map((r) => r.preuTotal ?? null)
  const nombresBales = params.repartiment.map((r) => r.nombreBales ?? null)

  if (params.tipus === 'sitja') {
    const rows = await queryTenant<{ id: number }>(
      ctx,
      `WITH repartiment AS (
         SELECT * FROM UNNEST($1::integer[], $2::decimal[], $3::decimal[]) AS t(id, quantitat, preu_total)
       ),
       actualitza_estoc AS (
         UPDATE sitges s
         SET estoc_actual_kg = s.estoc_actual_kg + r.quantitat,
             preu_mitja_kg = CASE
               WHEN r.preu_total IS NULL THEN s.preu_mitja_kg
               WHEN (s.estoc_actual_kg + r.quantitat) > 0
               THEN (s.estoc_actual_kg * s.preu_mitja_kg + r.preu_total) / (s.estoc_actual_kg + r.quantitat)
               ELSE s.preu_mitja_kg
             END
         FROM repartiment r
         WHERE s.id = r.id
         RETURNING s.id
       ),
       actualitza_pinso AS (
         UPDATE sitges
         SET tipus_pinso_id = $4::integer
         WHERE id = ANY($1::integer[]) AND $4::integer IS NOT NULL
       ),
       registra_entrades AS (
         INSERT INTO entrades_estoc (tipus, sitja_id, data, quantitat, preu_total, registrat_per)
         SELECT 'sitja', r.id, $5::date, r.quantitat, r.preu_total, $6
         FROM repartiment r
       )
       SELECT id FROM actualitza_estoc`,
      [ids, quantitats, preusTotals, params.tipusPinsoId ?? null, params.data, ctx.userId]
    )
    return { nombreActualitzats: rows.length }
  }

  const rows = await queryTenant<{ id: number }>(
    ctx,
    `WITH repartiment AS (
       SELECT * FROM UNNEST($1::integer[], $2::decimal[], $3::decimal[], $6::decimal[])
         AS t(id, quantitat, preu_total, nombre_bales)
     ),
     actualitza_estoc AS (
       UPDATE magatzems_farratge mf
       SET estoc_actual_tones = mf.estoc_actual_tones + r.quantitat,
           preu_mitja_tona = CASE
             WHEN r.preu_total IS NULL THEN mf.preu_mitja_tona
             WHEN (mf.estoc_actual_tones + r.quantitat) > 0
             THEN (mf.estoc_actual_tones * mf.preu_mitja_tona + r.preu_total) / (mf.estoc_actual_tones + r.quantitat)
             ELSE mf.preu_mitja_tona
           END
       FROM repartiment r
       WHERE mf.id = r.id
       RETURNING mf.id
     ),
     registra_entrades AS (
       INSERT INTO entrades_estoc (tipus, magatzem_id, data, quantitat, preu_total, nombre_bales, registrat_per)
       SELECT 'magatzem', r.id, $4::date, r.quantitat, r.preu_total, r.nombre_bales, $5
       FROM repartiment r
     )
     SELECT id FROM actualitza_estoc`,
    [ids, quantitats, preusTotals, params.data, ctx.userId, nombresBales]
  )
  return { nombreActualitzats: rows.length }
}

/**
 * Llista les entrades d'estoc registrades sense preu ("pendents"),
 * per mostrar-les a la pestanya Historial amb un botó "Completar preu".
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getEntradesPendents(ctx: TenantContext): Promise<EntradaPendent[]> {
  const rows = await queryTenant<{
    id: number
    tipus: 'sitja' | 'magatzem'
    nomOrigen: string
    data: string
    quantitat: string
  }>(
    ctx,
    `SELECT e.id, e.tipus,
            COALESCE(s.nom, mg.nom) AS "nomOrigen",
            e.data, e.quantitat
     FROM entrades_estoc e
     LEFT JOIN sitges s              ON s.id = e.sitja_id
     LEFT JOIN magatzems_farratge mg ON mg.id = e.magatzem_id
     WHERE e.preu_total IS NULL
     ORDER BY e.data DESC, e.id DESC`
  )
  return rows.map((r) => ({
    id: r.id,
    tipus: r.tipus,
    nomOrigen: r.nomOrigen,
    data: r.data,
    quantitat: Number(r.quantitat),
    unitat: r.tipus === 'sitja' ? 'kg' : 'tones',
  }))
}

/**
 * Completa el preu d'una entrada d'estoc pendent: recalcula el preu
 * mitjà ponderat de la sitja/magatzem incorporant-hi aquesta entrada,
 * i repercuteix el nou preu al `cost_total` de tots els consums
 * d'aquell origen registrats des de la data de l'entrada fins ara.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param entradaId - Id de l'entrada pendent a completar
 * @param preuTotal - Preu total pagat per la quantitat d'aquella entrada
 *
 * @remarks Aproximació (model no basat en lots): com que l'estoc no
 * fa seguiment de lots individuals, la fórmula tracta
 * `estoc_actual - quantitat_entrada` com la part ja valorada al preu
 * mitjà antic, i hi barreja aquesta entrada al seu preu real —
 * `GREATEST(..., 0)` evita un pes negatiu si part d'aquest estoc ja
 * s'ha consumit. És la mateixa aproximació raonable que la resta del
 * mòdul (mitjana ponderada única, no FIFO).
 * @remarks L'abast del recàlcul retroactiu (consums des de la data de
 * l'entrada) és una decisió confirmada amb l'usuari — no es tanca la
 * porta a consums anteriors a l'entrada, que no podien haver-la fet
 * servir.
 * @remarks Llença un error si l'entrada no existeix o ja tenia preu
 * (evita completar-la dues vegades).
 * @remarks Control d'accés: Admin i Treballador. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function completarPreuEntrada(
  ctx: TenantContext,
  entradaId: number,
  preuTotal: number
): Promise<void> {
  const entrades = await queryTenant<{
    tipus: 'sitja' | 'magatzem'
    sitjaId: number | null
    magatzemId: number | null
    quantitat: string
    data: string
  }>(
    ctx,
    `UPDATE entrades_estoc
     SET preu_total = $2
     WHERE id = $1 AND preu_total IS NULL
     RETURNING tipus, sitja_id AS "sitjaId", magatzem_id AS "magatzemId", quantitat, data`,
    [entradaId, preuTotal]
  )
  if (entrades.length === 0) {
    throw new Error('Aquesta entrada no existeix o ja té un preu informat')
  }
  const entrada = entrades[0]
  const quantitat = Number(entrada.quantitat)

  if (entrada.tipus === 'sitja') {
    await queryTenant(
      ctx,
      `WITH nou_preu AS (
         UPDATE sitges
         SET preu_mitja_kg = CASE
           WHEN estoc_actual_kg > 0
           THEN (GREATEST(estoc_actual_kg - $2::decimal, 0) * preu_mitja_kg + $3::decimal) / estoc_actual_kg
           ELSE preu_mitja_kg
         END
         WHERE id = $1
         RETURNING preu_mitja_kg
       )
       UPDATE consums_pinso_nau
       SET cost_total = kg_consumits * (SELECT preu_mitja_kg FROM nou_preu)
       WHERE sitge_id = $1 AND data >= $4::date`,
      [entrada.sitjaId, quantitat, preuTotal, entrada.data]
    )
  } else {
    await queryTenant(
      ctx,
      `WITH nou_preu AS (
         UPDATE magatzems_farratge
         SET preu_mitja_tona = CASE
           WHEN estoc_actual_tones > 0
           THEN (GREATEST(estoc_actual_tones - $2::decimal, 0) * preu_mitja_tona + $3::decimal) / estoc_actual_tones
           ELSE preu_mitja_tona
         END
         WHERE id = $1
         RETURNING preu_mitja_tona
       )
       UPDATE moviments_farratge
       SET cost_total = (quantitat_kg_real / 1000) * (SELECT preu_mitja_tona FROM nou_preu)
       WHERE magatzem_id = $1 AND data >= $4::date`,
      [entrada.magatzemId, quantitat, preuTotal, entrada.data]
    )
  }
}

/**
 * Edita un consum ja registrat (data i quantitat, en cas d'error),
 * revertint l'efecte antic sobre l'estoc i aplicant-hi el nou —
 * `cost_total` es recalcula amb el preu mitjà ACTUAL de l'origen (és
 * una correcció, no un re-snapshot del moment original).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param tipusOrigen - 'sitja' (consums_pinso_nau) o 'magatzem' (moviments_farratge)
 * @param id - Id del consum a editar
 * @param params - Nova data/quantitat (i unitat, per a magatzem)
 *
 * @remarks NOMÉS data/quantitat/unitat són editables — canviar
 * l'origen o el destí d'un consum equival a eliminar-lo i tornar-lo a
 * crear (decisió de disseny, evita haver de repensar la reversió
 * d'estoc entre dos orígens diferents).
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function actualitzarConsum(
  ctx: TenantContext,
  tipusOrigen: 'sitja' | 'magatzem',
  id: number,
  params: ActualitzarConsumInput
): Promise<void> {
  if (tipusOrigen === 'sitja') {
    await queryTenant(
      ctx,
      `WITH consum_antic AS (
         SELECT sitge_id, kg_consumits FROM consums_pinso_nau WHERE id = $1
       ),
       actualitza_consum AS (
         UPDATE consums_pinso_nau c
         SET data = $2, kg_consumits = $3,
             cost_total = $3::decimal * s.preu_mitja_kg
         FROM sitges s, consum_antic ca
         WHERE c.id = $1 AND s.id = ca.sitge_id
       )
       UPDATE sitges
       SET estoc_actual_kg = estoc_actual_kg + (SELECT kg_consumits FROM consum_antic) - $3::decimal
       WHERE id = (SELECT sitge_id FROM consum_antic)`,
      [id, params.data, params.quantitat]
    )
    return
  }

  const rows = await queryTenant<{
    magatzemId: number
    pesMitjaBalaKg: string | null
    quantitatKgRealAntic: string
  }>(
    ctx,
    `SELECT mf.magatzem_id AS "magatzemId", m.pes_mitja_bala_kg AS "pesMitjaBalaKg",
            mf.quantitat_kg_real AS "quantitatKgRealAntic"
     FROM moviments_farratge mf
     JOIN magatzems_farratge m ON m.id = mf.magatzem_id
     WHERE mf.id = $1`,
    [id]
  )
  if (rows.length === 0) return
  const fila = rows[0]
  const pesMitjaBalaNum = fila.pesMitjaBalaKg !== null ? Number(fila.pesMitjaBalaKg) : null
  const unitat = params.unitat ?? 'kg'
  const kgRealNou = calcularQuantitatEnTones(params.quantitat, unitat, pesMitjaBalaNum) * 1000
  const tonesAntigues = Number(fila.quantitatKgRealAntic) / 1000

  await queryTenant(
    ctx,
    `WITH actualitza_consum AS (
       UPDATE moviments_farratge mf
       SET data = $2, quantitat = $3, unitat = $4, quantitat_kg_real = $5,
           cost_total = ($5::decimal / 1000) * m.preu_mitja_tona
       FROM magatzems_farratge m
       WHERE mf.id = $1 AND m.id = mf.magatzem_id
     )
     UPDATE magatzems_farratge
     SET estoc_actual_tones = estoc_actual_tones + $6::decimal - ($5::decimal / 1000)
     WHERE id = $7`,
    [id, params.data, params.quantitat, unitat, kgRealNou, tonesAntigues, fila.magatzemId]
  )
}

/**
 * Elimina un consum ja registrat, revertint el seu efecte sobre
 * l'estoc (torna a sumar la quantitat consumida a l'origen).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param tipusOrigen - 'sitja' (consums_pinso_nau) o 'magatzem' (moviments_farratge)
 * @param id - Id del consum a eliminar
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function eliminarConsum(
  ctx: TenantContext,
  tipusOrigen: 'sitja' | 'magatzem',
  id: number
): Promise<void> {
  if (tipusOrigen === 'sitja') {
    await queryTenant(
      ctx,
      `WITH consum_esborrat AS (
         DELETE FROM consums_pinso_nau WHERE id = $1
         RETURNING sitge_id, kg_consumits
       )
       UPDATE sitges
       SET estoc_actual_kg = estoc_actual_kg + (SELECT kg_consumits FROM consum_esborrat)
       WHERE id = (SELECT sitge_id FROM consum_esborrat)`,
      [id]
    )
    return
  }

  await queryTenant(
    ctx,
    `WITH consum_esborrat AS (
       DELETE FROM moviments_farratge WHERE id = $1
       RETURNING magatzem_id, quantitat_kg_real
     )
     UPDATE magatzems_farratge
     SET estoc_actual_tones = estoc_actual_tones + (SELECT quantitat_kg_real FROM consum_esborrat) / 1000
     WHERE id = (SELECT magatzem_id FROM consum_esborrat)`,
    [id]
  )
}
