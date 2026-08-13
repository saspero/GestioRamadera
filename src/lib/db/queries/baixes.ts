import { queryTenant, type TenantContext } from '../client'
import type {
  RegistrarBaixaInput,
  RegistrarBaixaMassivaInput,
  RegistrarAbarrarMassivaInput,
} from '@/lib/validators/baixes'

/**
 * Comprova si un animal té un bloqueig comercial actiu per període
 * de supressió (docs/07_modul_arxiu_historic.md, secció 3.3).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalId - Id de l'animal a comprovar
 * @returns Dades del bloqueig si n'hi ha un actiu, o null si no
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function comprovarBloquejComercial(
  ctx: TenantContext,
  animalId: number
): Promise<{ dib: string; dataAlliberament: string; nomMedicament: string } | null> {
  const rows = await queryTenant<{
    dib: string
    dataAlliberament: string
    nomMedicament: string
  }>(
    ctx,
    `SELECT dib, data_alliberament AS "dataAlliberament", nom_medicament AS "nomMedicament"
     FROM v_animals_en_supressio
     WHERE animal_id = $1`,
    [animalId]
  )
  return rows[0] ?? null
}

/**
 * Comprova si un animal té un bloqueig de moviment fora de la granja
 * actiu (camp independent del bloqueig comercial per supressió —
 * veure docs/06_modul_sanitari.md, "Bloquejat de moviment").
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalId - Id de l'animal a comprovar
 * @returns Dades del bloqueig si n'hi ha un actiu, o null si no
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function comprovarBloquejMoviment(
  ctx: TenantContext,
  animalId: number
): Promise<{ dib: string; dataFiBloquejaMoviment: string; nomMedicament: string } | null> {
  const rows = await queryTenant<{
    dib: string
    dataFiBloquejaMoviment: string
    nomMedicament: string
  }>(
    ctx,
    `SELECT dib, data_fi_bloqueig_moviment AS "dataFiBloquejaMoviment", nom_medicament AS "nomMedicament"
     FROM v_animals_bloqueig_moviment
     WHERE animal_id = $1`,
    [animalId]
  )
  return rows[0] ?? null
}

/**
 * Versió massiva de comprovarBloquejMoviment(), per validar tot un
 * lot d'una sola consulta abans d'una sortida massiva.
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
 * Registra la baixa d'un animal (venda o mort), seguint exactament
 * el flux documentat a docs/07_modul_arxiu_historic.md, seccions
 * 3.4 (venda) i 4.3 (mort).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalId - Id de l'animal a donar de baixa
 * @param params - Camps de venda o mort, ja validats amb Zod
 * @returns Promise que es resol un cop registrada la baixa
 *
 * @remarks Control d'accés: Admin i Veterinari (ampliació sobre el
 * disseny original, que reservava el registre de baixes exclusivament
 * a Admin — veure docs/08_modul_llistat_actius.md, secció sobre la
 * fitxa d'animal). Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path. Els tres
 * passos (INSERT baixes, UPDATE animals, UPDATE distribucio_animals)
 * s'executen en una única crida a queryTenant — una sola transacció
 * BEGIN/COMMIT — evitant estats intermedis si qualsevol pas fallés.
 * @remarks FIX (agost 2026, Bloc 5, decisió confirmada amb l'usuari):
 * per a mort, ja NO es posa estat_salut a 'Crític' automàticament
 * (el document original, secció 4.3, ho especificava així, però es
 * va decidir que estat_salut no ha de canviar mai automàticament,
 * sense acció explícita de l'usuari — l'animal ja queda exclòs de
 * tot arreu via estat_actiu = FALSE).
 */
export async function registrarBaixa(
  ctx: TenantContext,
  animalId: number,
  params: RegistrarBaixaInput
): Promise<void> {
  if (params.motiu === 'Venda') {
    await queryTenant(
      ctx,
      `WITH nova_baixa AS (
         INSERT INTO baixes (
           animal_id, motiu, data_baixa, pes_viu_kg, pes_canal_kg,
           preu_kg, cost_transport, comprador_escorxador, registrat_per
         )
         VALUES ($1, 'Venda', $2, $3, $4, $5, $6, $7, $8)
       ),
       actualitza_animal AS (
         UPDATE animals SET estat_actiu = FALSE WHERE id = $1
       )
       UPDATE distribucio_animals
       SET data_sortida = $2
       WHERE animal_id = $1 AND data_sortida IS NULL`,
      [
        animalId,
        params.dataBaixa,
        params.pesViuKg,
        params.pesCanalKg ?? null,
        params.preuKg,
        params.costTransport ?? null,
        params.compradorEscorxador || null,
        ctx.userId,
      ]
    )
  } else if (params.motiu === 'Mort') {
    await queryTenant(
      ctx,
      `WITH nova_baixa AS (
         INSERT INTO baixes (
           animal_id, motiu, data_baixa, causa_mort,
           codi_recollida_cadavers, registrat_per
         )
         VALUES ($1, 'Mort', $2, $3, $4, $5)
       ),
       actualitza_animal AS (
         UPDATE animals SET estat_actiu = FALSE WHERE id = $1
       )
       UPDATE distribucio_animals
       SET data_sortida = $2
       WHERE animal_id = $1 AND data_sortida IS NULL`,
      [animalId, params.dataBaixa, params.causaMort, params.codiRecollidaCadavers, ctx.userId]
    )
  } else {
    await queryTenant(
      ctx,
      `WITH nova_baixa AS (
         INSERT INTO baixes (
           animal_id, motiu, data_baixa, pes_entrada_kg, pes_sortida_kg,
           preu_kg_fins_llindar, preu_kg_mes_llindar, llindar_kg, registrat_per
         )
         VALUES ($1, 'Abarrar', $2, $3, $4, $5, $6, COALESCE($7, 100), $8)
       ),
       actualitza_animal AS (
         UPDATE animals SET estat_actiu = FALSE WHERE id = $1
       )
       UPDATE distribucio_animals
       SET data_sortida = $2
       WHERE animal_id = $1 AND data_sortida IS NULL`,
      [
        animalId,
        params.dataBaixa,
        params.pesEntradaKg ?? null,
        params.pesSortidaKg ?? null,
        params.preuKgFinsLlindar ?? null,
        params.preuKgMesLlindar ?? null,
        params.llindarKg ?? null,
        ctx.userId,
      ]
    )
  }
}

/**
 * Completa o actualitza el pes de sortida i els preus/llindar d'una
 * sortida "Abarrar" ja registrada (agost 2026) — pensat per al cas
 * habitual on aquestes dades no es coneixen fins més tard.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalId - Id de l'animal amb la sortida d'Abarrar a completar
 * @param params - Camps a actualitzar, ja validats amb Zod
 * @returns Promise que es resol un cop actualitzada la baixa
 *
 * @remarks Un animal amb estat_actiu = FALSE té com a màxim una fila
 * a `baixes` (mateixa assumpció que getFitxaArxiu), per això
 * n'hi ha prou amb animal_id + motiu='Abarrar' per identificar-la.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function actualitzarDadesAbarrar(
  ctx: TenantContext,
  animalId: number,
  params: {
    pesEntradaKg?: number
    pesSortidaKg?: number
    preuKgFinsLlindar?: number
    preuKgMesLlindar?: number
    llindarKg?: number
  }
): Promise<void> {
  await queryTenant(
    ctx,
    `UPDATE baixes
     SET pes_entrada_kg        = COALESCE($2, pes_entrada_kg),
         pes_sortida_kg        = COALESCE($3, pes_sortida_kg),
         preu_kg_fins_llindar  = COALESCE($4, preu_kg_fins_llindar),
         preu_kg_mes_llindar   = COALESCE($5, preu_kg_mes_llindar),
         llindar_kg            = COALESCE($6, llindar_kg)
     WHERE animal_id = $1 AND motiu = 'Abarrar'`,
    [
      animalId,
      params.pesEntradaKg ?? null,
      params.pesSortidaKg ?? null,
      params.preuKgFinsLlindar ?? null,
      params.preuKgMesLlindar ?? null,
      params.llindarKg ?? null,
    ]
  )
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
 * @remarks Mateix criteri COALESCE que actualitzarDadesAbarrar: un
 * camp no informat no esborra el valor ja desat, només se sobreescriu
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
 * actiu per període de supressió — versió massiva de
 * comprovarBloquejComercial(), per validar tot un lot d'una sola
 * consulta abans d'una baixa massiva.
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
 * @returns Nombre d'animals donats de baixa
 *
 * @remarks Només per a motiu Venda — a diferència de la baixa
 * individual, no hi ha equivalent massiu per a Mort (les morts es
 * detecten i registren d'una en una, no en lot).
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
     noves_baixes AS (
       INSERT INTO baixes (
         animal_id, motiu, data_baixa, pes_viu_kg, pes_canal_kg,
         preu_kg, cost_transport, comprador_escorxador, registrat_per
       )
       SELECT animal_id, 'Venda', $4, pes_viu_kg, pes_canal_kg, $5, $6, $7, $8
       FROM dades
       RETURNING animal_id
     ),
     actualitza_animals AS (
       UPDATE animals SET estat_actiu = FALSE WHERE id = ANY($1::integer[])
     )
     UPDATE distribucio_animals
     SET data_sortida = $4
     WHERE animal_id = ANY($1::integer[]) AND data_sortida IS NULL
     RETURNING animal_id`,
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
 * @returns Nombre d'animals amb sortida registrada
 *
 * @remarks Tots els camps de pes i preu són opcionals — es poden
 * completar més tard amb actualitzarDadesAbarrar per a cada animal.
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
     noves_baixes AS (
       INSERT INTO baixes (
         animal_id, motiu, data_baixa, pes_entrada_kg, pes_sortida_kg,
         preu_kg_fins_llindar, preu_kg_mes_llindar, llindar_kg, registrat_per
       )
       SELECT animal_id, 'Abarrar', $4, pes_entrada_kg, pes_sortida_kg, $5, $6, COALESCE($7, 100), $8
       FROM dades
       RETURNING animal_id
     ),
     actualitza_animals AS (
       UPDATE animals SET estat_actiu = FALSE WHERE id = ANY($1::integer[])
     )
     UPDATE distribucio_animals
     SET data_sortida = $4
     WHERE animal_id = ANY($1::integer[]) AND data_sortida IS NULL
     RETURNING animal_id`,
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
