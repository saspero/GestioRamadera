import { queryTenant, type TenantContext } from '../client'
import type {
  BaixaMortInput,
  RegistrarBaixaMassivaInput,
  RegistrarAbarrarMassivaInput,
} from '@/lib/validators/baixes'

/**
 * Comprova quins dels animals indicats tenen un bloqueig de moviment
 * fora de la granja actiu (camp independent del bloqueig comercial per
 * supressió — docs/06_modul_sanitari.md, "Bloquejat de moviment").
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalIds - Ids dels animals a comprovar
 * @returns Array (buit si cap) amb els animals bloquejats
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function comprovarBloquejosMoviment(
  ctx: TenantContext,
  animalIds: number[]
): Promise<{ dib: string; dataFiBloquejaMoviment: string; nomMedicament: string }[]> {
  return queryTenant(
    ctx,
    `SELECT dib, data_fi_bloqueig_moviment AS "dataFiBloquejaMoviment", nom_medicament AS "nomMedicament"
     FROM v_animals_bloqueig_moviment
     WHERE animal_id = ANY($1::integer[])`,
    [animalIds]
  )
}

/**
 * Registra la sortida per mort d'un animal (docs/07_modul_arxiu_historic.md,
 * secció 4.3). Les vendes i els "Abarrar" van sempre per les versions
 * massives, també quan és un sol animal.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalId - Id de l'animal
 * @param params - Data, causa i codi de recollida, ja validats amb Zod
 * @returns True si s'ha registrat; false si l'animal no existeix o ja havia sortit
 *
 * @remarks Una sola sentència: només es crea la baixa si l'UPDATE
 * d'`animals` troba l'animal encara actiu, de manera que un doble clic
 * o dos usuaris alhora no poden registrar-ne dues sortides.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function registrarMort(
  ctx: TenantContext,
  animalId: number,
  params: BaixaMortInput
): Promise<boolean> {
  const rows = await queryTenant<{ animal_id: number }>(
    ctx,
    `WITH actiu AS (
       UPDATE animals SET estat_actiu = FALSE
       WHERE id = $1 AND estat_actiu
       RETURNING id
     ),
     nova_baixa AS (
       INSERT INTO baixes (
         animal_id, motiu, data_baixa, causa_mort,
         codi_recollida_cadavers, registrat_per
       )
       SELECT id, 'Mort', $2::date, $3, $4, $5::integer FROM actiu
       RETURNING animal_id
     ),
     tanca_distribucio AS (
       UPDATE distribucio_animals
       SET data_sortida = $2::date
       WHERE animal_id IN (SELECT id FROM actiu) AND data_sortida IS NULL
     )
     SELECT animal_id FROM nova_baixa`,
    [animalId, params.dataBaixa, params.causaMort, params.codiRecollidaCadavers, ctx.userId]
  )
  return rows.length > 0
}

/**
 * Llista les sortides "Abarrar" pendents de completar (pes de sortida
 * o algun dels preus encara no informats), per mostrar-les a la
 * pestanya Sortides de Moviment Animals agrupades per lot, amb un
 * formulari de completar-les totes alhora.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Sortides d'Abarrar amb algun camp pendent, les més recents primer
 *
 * @remarks `lotId`/`nomLot` provenen de l'última distribució tancada
 * de l'animal (`data_sortida = data_baixa`, mateix criteri que
 * `getBaixesAmbLot` a costos.ts) — permeten agrupar la llista per lot
 * a la UI. Poden ser NULL si l'animal no pertanyia a cap lot en sortir.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getSortidesAbarrarPendents(ctx: TenantContext): Promise<
  {
    animalId: number
    dib: string
    lotId: number | null
    nomLot: string | null
    dataBaixa: string
    pesEntradaKg: number | null
    pesSortidaKg: number | null
    preuKgFinsLlindar: number | null
    preuKgMesLlindar: number | null
    llindarKg: number
  }[]
> {
  return queryTenant(
    ctx,
    `SELECT
       b.animal_id              AS "animalId",
       a.dib,
       da.lot_id                AS "lotId",
       l.nom_lot                AS "nomLot",
       b.data_baixa             AS "dataBaixa",
       b.pes_entrada_kg         AS "pesEntradaKg",
       b.pes_sortida_kg         AS "pesSortidaKg",
       b.preu_kg_fins_llindar   AS "preuKgFinsLlindar",
       b.preu_kg_mes_llindar    AS "preuKgMesLlindar",
       b.llindar_kg             AS "llindarKg"
     FROM baixes b
     JOIN animals a ON a.id = b.animal_id
     LEFT JOIN LATERAL (
       SELECT d.lot_id
       FROM distribucio_animals d
       WHERE d.animal_id = b.animal_id AND d.data_sortida = b.data_baixa
       ORDER BY d.data_entrada DESC
       LIMIT 1
     ) da ON TRUE
     LEFT JOIN lots l ON l.id = da.lot_id
     WHERE b.motiu = 'Abarrar'
       AND (b.pes_sortida_kg IS NULL OR b.preu_kg_fins_llindar IS NULL OR b.preu_kg_mes_llindar IS NULL)
     ORDER BY b.data_baixa DESC`
  )
}

/**
 * Completa el pes de sortida (individual per animal) i els preus/
 * llindar (compartits per a tot el grup) de diverses sortides
 * "Abarrar" alhora — pensat per completar tot un lot pendent d'un cop
 * amb un preu mitjà, en lloc d'animal per animal.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param params - Animals (amb el seu pes de sortida propi, opcional) + preus/llindar compartits
 * @returns Promise que es resol un cop actualitzades totes les baixes
 *
 * @remarks Criteri COALESCE: un camp no informat no esborra el valor ja desat, només se sobreescriu
 * si s'envia un de nou.
 * @remarks Multitenancy: aïllat via queryTenant/search_path. Tots els
 * animals s'actualitzen en una única crida a queryTenant — una sola
 * transacció BEGIN/COMMIT.
 */
export async function actualitzarDadesAbarrarMassiu(
  ctx: TenantContext,
  params: {
    animals: { animalId: number; pesSortidaKg?: number }[]
    preuKgFinsLlindar?: number
    preuKgMesLlindar?: number
    llindarKg?: number
  }
): Promise<void> {
  const animalIds = params.animals.map((a) => a.animalId)
  const pesosSortidaKg = params.animals.map((a) => a.pesSortidaKg ?? null)

  await queryTenant(
    ctx,
    `UPDATE baixes b
     SET pes_sortida_kg       = COALESCE(t.pes_sortida_kg, b.pes_sortida_kg),
         preu_kg_fins_llindar = COALESCE($3, b.preu_kg_fins_llindar),
         preu_kg_mes_llindar  = COALESCE($4, b.preu_kg_mes_llindar),
         llindar_kg           = COALESCE($5, b.llindar_kg)
     FROM UNNEST($1::integer[], $2::numeric[]) AS t(animal_id, pes_sortida_kg)
     WHERE b.animal_id = t.animal_id AND b.motiu = 'Abarrar'`,
    [
      animalIds,
      pesosSortidaKg,
      params.preuKgFinsLlindar ?? null,
      params.preuKgMesLlindar ?? null,
      params.llindarKg ?? null,
    ]
  )
}

/**
 * Comprova quins dels animals indicats tenen un bloqueig comercial
 * actiu per període de supressió (docs/07_modul_arxiu_historic.md,
 * secció 3.3), abans de registrar-ne la sortida.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalIds - Ids dels animals a comprovar
 * @returns Array (buit si cap) amb els animals bloquejats
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function comprovarBloquejosComercials(
  ctx: TenantContext,
  animalIds: number[]
): Promise<{ dib: string; dataAlliberament: string; nomMedicament: string }[]> {
  return queryTenant(
    ctx,
    `SELECT dib, data_alliberament AS "dataAlliberament", nom_medicament AS "nomMedicament"
     FROM v_animals_en_supressio
     WHERE animal_id = ANY($1::integer[])`,
    [animalIds]
  )
}

/**
 * Registra la baixa per venda d'un o més animals alhora (agost 2026)
 * — pensat per a vendes a escorxador d'un lot sencer el mateix dia.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param params - Animals (amb el seu pes propi) + camps de venda compartits
 * @returns Nombre d'animals donats de baixa; 0 (i res canviat) si algun
 * ja no era actiu
 *
 * @remarks Només per a motiu Venda — les morts
 * es detecten i registren d'una en una (registrarMort).
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint,
 * junt amb el bloqueig comercial de cada animal (comprovarBloquejosComercials).
 * @remarks Multitenancy: aïllat via queryTenant/search_path. Tots els
 * passos (INSERT baixes, UPDATE animals, UPDATE distribucio_animals
 * per a TOTS els animals) s'executen en una única crida a queryTenant
 * — una sola transacció BEGIN/COMMIT — si qualsevol animal fallés
 * (ex: violació d'una constraint), tota la baixa massiva es desfà,
 * evitant estats intermedis amb alguns animals donats de baixa i
 * altres no. `unnest()` permet inserir/actualitzar totes les files
 * d'una sola sentència en lloc d'un bucle amb una query per animal.
 */
export async function registrarBaixaMassiva(
  ctx: TenantContext,
  params: RegistrarBaixaMassivaInput
): Promise<{ nombreDonatsBaixa: number }> {
  const animalIds = params.animals.map((a) => a.animalId)
  const pesosViuKg = params.animals.map((a) => a.pesViuKg)
  const pesosCanalKg = params.animals.map((a) => a.pesCanalKg ?? null)

  const rows = await queryTenant<{ animal_id: number }>(
    ctx,
    `WITH dades AS (
       SELECT * FROM unnest($1::integer[], $2::numeric[], $3::numeric[])
         AS t(animal_id, pes_viu_kg, pes_canal_kg)
     ),
     actius AS (
       UPDATE animals SET estat_actiu = FALSE
       WHERE id = ANY($1::integer[]) AND estat_actiu
         AND (SELECT COUNT(*) FROM animals WHERE id = ANY($1::integer[]) AND estat_actiu)
             = CARDINALITY($1::integer[])
       RETURNING id
     ),
     noves_baixes AS (
       INSERT INTO baixes (
         animal_id, motiu, data_baixa, pes_viu_kg, pes_canal_kg,
         preu_kg, cost_transport, comprador_escorxador, registrat_per
       )
       SELECT animal_id, 'Venda', $4::date, pes_viu_kg, pes_canal_kg, $5::numeric, $6::numeric, $7, $8::integer
       FROM dades JOIN actius ON actius.id = dades.animal_id
       RETURNING animal_id
     ),
     tanca_distribucio AS (
       UPDATE distribucio_animals
       SET data_sortida = $4::date
       WHERE animal_id IN (SELECT id FROM actius) AND data_sortida IS NULL
     )
     SELECT animal_id FROM noves_baixes`,
    [
      animalIds,
      pesosViuKg,
      pesosCanalKg,
      params.dataBaixa,
      params.preuKg,
      params.costTransport ?? null,
      params.compradorEscorxador || null,
      ctx.userId,
    ]
  )

  return { nombreDonatsBaixa: rows.length }
}

/**
 * Registra la sortida "Abarrar" (contracte de pes guanyat) d'un o
 * més animals alhora, des de la selecció per lot/granja/nau/DIB de
 * Moviment Animals — mirall de registrarBaixaMassiva() però per a
 * motiu 'Abarrar'.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param params - Animals (amb el seu pes d'entrada/sortida propis) + llindar/preus compartits
 * @returns Nombre d'animals amb sortida registrada; 0 (i res canviat) si
 * algun ja no era actiu
 *
 * @remarks Tots els camps de pes i preu són opcionals — es poden
 * completar més tard amb actualitzarDadesAbarrarMassiu.
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint,
 * junt amb els bloquejos comercial i de moviment de cada animal.
 * @remarks Multitenancy: aïllat via queryTenant/search_path. Tots els
 * passos (INSERT baixes, UPDATE animals, UPDATE distribucio_animals
 * per a TOTS els animals) s'executen en una única crida a queryTenant
 * — una sola transacció BEGIN/COMMIT.
 */
export async function registrarAbarrarMassiva(
  ctx: TenantContext,
  params: RegistrarAbarrarMassivaInput
): Promise<{ nombreDonatsBaixa: number }> {
  const animalIds = params.animals.map((a) => a.animalId)
  const pesosEntradaKg = params.animals.map((a) => a.pesEntradaKg ?? null)
  const pesosSortidaKg = params.animals.map((a) => a.pesSortidaKg ?? null)

  const rows = await queryTenant<{ animal_id: number }>(
    ctx,
    `WITH dades AS (
       SELECT * FROM unnest($1::integer[], $2::numeric[], $3::numeric[])
         AS t(animal_id, pes_entrada_kg, pes_sortida_kg)
     ),
     actius AS (
       UPDATE animals SET estat_actiu = FALSE
       WHERE id = ANY($1::integer[]) AND estat_actiu
         AND (SELECT COUNT(*) FROM animals WHERE id = ANY($1::integer[]) AND estat_actiu)
             = CARDINALITY($1::integer[])
       RETURNING id
     ),
     noves_baixes AS (
       INSERT INTO baixes (
         animal_id, motiu, data_baixa, pes_entrada_kg, pes_sortida_kg,
         preu_kg_fins_llindar, preu_kg_mes_llindar, llindar_kg, registrat_per
       )
       SELECT animal_id, 'Abarrar', $4::date, pes_entrada_kg, pes_sortida_kg, $5::numeric, $6::numeric, COALESCE($7::numeric, 100), $8::integer
       FROM dades JOIN actius ON actius.id = dades.animal_id
       RETURNING animal_id
     ),
     tanca_distribucio AS (
       UPDATE distribucio_animals
       SET data_sortida = $4::date
       WHERE animal_id IN (SELECT id FROM actius) AND data_sortida IS NULL
     )
     SELECT animal_id FROM noves_baixes`,
    [
      animalIds,
      pesosEntradaKg,
      pesosSortidaKg,
      params.dataBaixa,
      params.preuKgFinsLlindar ?? null,
      params.preuKgMesLlindar ?? null,
      params.llindarKg ?? null,
      ctx.userId,
    ]
  )

  return { nombreDonatsBaixa: rows.length }
}
