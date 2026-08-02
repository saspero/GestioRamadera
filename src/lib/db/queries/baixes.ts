import { queryTenant, type TenantContext } from '../client'
import type { RegistrarBaixaInput, RegistrarBaixaMassivaInput } from '@/lib/validators/baixes'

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
  } else {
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
  }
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
