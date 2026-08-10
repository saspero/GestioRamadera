import { queryTenant, type TenantContext } from '../client'
import type { LotResum, AnimalDelLot } from '@/types/lots'

/**
 * Retorna tots els lots amb el recompte d'animals actius que contenen.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array de lots amb nom, data de creació i nombre d'animals
 *
 * @remarks Control d'accés: lectura oberta als 3 rols (Admin,
 * Veterinari, Treballador) — docs/14_modul_lots.md.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 * @remarks COUNT() de PostgreSQL retorna bigint, que el driver pg
 * serialitza com a string per evitar pèrdua de precisió amb números
 * grans. Es converteix explícitament amb Number() abans de retornar,
 * igual que a la resta de queries del projecte amb COUNT (per exemple
 * getTotalAnimals a src/lib/db/queries/dashboard.ts) — sense aquesta
 * conversió, el camp arriba com a string al frontend i trenca
 * qualsevol ús numèric silenciosament.
 */
export async function getLotsAmbRecompte(ctx: TenantContext): Promise<LotResum[]> {
  const rows = await queryTenant<{
    id: number
    nomLot: string
    dataCreacio: string
    nombreAnimals: string
  }>(
    ctx,
    `SELECT
       l.id,
       l.nom_lot AS "nomLot",
       l.data_creacio AS "dataCreacio",
       COUNT(da.animal_id) AS "nombreAnimals"
     FROM lots l
     LEFT JOIN distribucio_animals da
       ON da.lot_id = l.id AND da.data_sortida IS NULL
     LEFT JOIN animals a
       ON a.id = da.animal_id AND a.estat_actiu = TRUE
     GROUP BY l.id, l.nom_lot, l.data_creacio
     ORDER BY l.data_creacio DESC`
  )

  return rows.map((r) => ({ ...r, nombreAnimals: Number(r.nombreAnimals) }))
}

/**
 * Retorna els animals actius que pertanyen a un lot concret.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param lotId - Id del lot
 * @returns Array d'animals del lot, amb raça, cort i cobert (zona) actuals
 *
 * @remarks nomZona afegit (agost 2026, Bloc 4) perquè la pantalla de
 * Lots pugui filtrar i mostrar el "Cobert" de cada animal, igual que
 * ja fa la pantalla d'Animals.
 * @remarks Control d'accés: lectura oberta als 3 rols.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getAnimalsDelLot(
  ctx: TenantContext,
  lotId: number
): Promise<AnimalDelLot[]> {
  return queryTenant<AnimalDelLot>(
    ctx,
    `SELECT
       a.id,
       a.dib,
       r.nom_raca AS "nomRaca",
       c.codi_cort AS "codiCort",
       z.nom AS "nomZona",
       da.data_entrada AS "dataEntrada"
     FROM distribucio_animals da
     JOIN animals a ON a.id = da.animal_id AND a.estat_actiu = TRUE
     LEFT JOIN corts c ON c.id = da.cort_id
     LEFT JOIN zones_infraestructura z ON z.id = COALESCE(c.zona_id, da.zona_id)
     LEFT JOIN races_cataleg r ON r.id = a.raca_id
     WHERE da.lot_id = $1 AND da.data_sortida IS NULL
     ORDER BY a.dib`,
    [lotId]
  )
}

/**
 * Crea un nou lot.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param nomLot - Nom del lot nou
 * @returns L'id del lot creat
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function crearLot(
  ctx: TenantContext,
  nomLot: string
): Promise<{ id: number }> {
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `INSERT INTO lots (nom_lot) VALUES ($1) RETURNING id`,
    [nomLot]
  )
  return rows[0]
}

/**
 * Edita un lot: el nom sempre; el pes mitjà i el cost per animal,
 * opcionalment, aplicats a tots els animals ACTIUS d'aquest lot en
 * el moment de desar.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param id - Id del lot a editar
 * @param params - Nom nou, i pes mitjà (kg) / cost per animal (€) opcionals
 * @returns Nombre d'animals actius del lot als quals s'ha aplicat el pes/preu
 *
 * @remarks `pesMigKg`, si s'informa, INSERTa una fila nova a
 * `registre_pes` (data d'avui) per a cada animal actiu del lot — un
 * nou pesatge, no sobreescriu l'historial (mateix criteri que
 * `importarAnimalsMassiu`). `preuPerAnimal`, si s'informa,
 * SOBREESCRIU `animals.preu_compra` de cada animal actiu del lot —
 * a diferència del pes, el preu de compra és un valor únic per
 * animal, no un historial.
 * @remarks `dataEntrada` (agost 2026), si s'informa, SOBREESCRIU
 * `distribucio_animals.data_entrada` de la distribució VIGENT
 * (`data_sortida IS NULL`) de cada animal actiu del lot — mateix
 * camp que s'informa a l'alta massiva (`importarAnimalsMassiu`),
 * editable a posteriori. No toca distribucions ja tancades
 * (historial de moviments de lot/cort).
 * @remarks Escriptura atòmica: una única query amb CTEs encadenats,
 * amb el mateix patró `WHERE $x IS NOT NULL` que `importarAnimalsMassiu`
 * per ometre les parts opcionals sense trencar la resta de la
 * transacció.
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function actualitzarLot(
  ctx: TenantContext,
  id: number,
  params: { nomLot: string; pesMigKg?: number; preuPerAnimal?: number; dataEntrada?: string }
): Promise<{ nombreAnimalsActualitzats: number }> {
  const rows = await queryTenant<{ animal_id: number }>(
    ctx,
    `WITH lot_animals AS (
       SELECT da.animal_id
       FROM distribucio_animals da
       JOIN animals a ON a.id = da.animal_id AND a.estat_actiu = TRUE
       WHERE da.lot_id = $1 AND da.data_sortida IS NULL
     ),
     actualitza_nom AS (
       UPDATE lots SET nom_lot = $2 WHERE id = $1
     ),
     actualitza_preu AS (
       UPDATE animals a
       SET preu_compra = $3::decimal
       WHERE a.id IN (SELECT animal_id FROM lot_animals) AND $3::decimal IS NOT NULL
     ),
     nous_pesos AS (
       INSERT INTO registre_pes (animal_id, data, pes_kg, registrat_per)
       SELECT animal_id, CURRENT_DATE, $4::decimal, $5::integer
       FROM lot_animals
       WHERE $4::decimal IS NOT NULL
     ),
     actualitza_data_entrada AS (
       UPDATE distribucio_animals da
       SET data_entrada = $6::date
       FROM lot_animals la
       WHERE da.animal_id = la.animal_id AND da.data_sortida IS NULL AND $6::date IS NOT NULL
     )
     SELECT animal_id FROM lot_animals`,
    [
      id,
      params.nomLot,
      params.preuPerAnimal ?? null,
      params.pesMigKg ?? null,
      ctx.userId,
      params.dataEntrada ?? null,
    ]
  )

  return { nombreAnimalsActualitzats: rows.length }
}

/**
 * Elimina un lot, sempre que no tingui cap animal actiu assignat.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param id - Id del lot a eliminar
 * @returns Promise que es resol un cop eliminat
 *
 * @throws Error amb missatge clar si encara té animals actius
 * assignats — cal moure'ls a un altre lot primer (mateix criteri que
 * eliminarCort/eliminarZona a src/lib/db/queries/infraestructura.ts).
 * @remarks Les distribucions ja tancades (historial d'animals que ja
 * han passat per aquest lot) no bloquegen l'eliminació: `lot_id`
 * queda a NULL per a elles (`ON DELETE SET NULL` a la BD) — es perd
 * l'etiqueta del lot en aquest historial, no la resta de la traça.
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function eliminarLot(ctx: TenantContext, id: number): Promise<void> {
  const actius = await queryTenant<{ count: string }>(
    ctx,
    `SELECT COUNT(*) AS count FROM distribucio_animals WHERE lot_id = $1 AND data_sortida IS NULL`,
    [id]
  )
  if (Number(actius[0].count) > 0) {
    throw new Error('No es pot eliminar: encara hi ha animals assignats a aquest lot')
  }

  await queryTenant(ctx, `DELETE FROM lots WHERE id = $1`, [id])
}

/**
 * Mou un o més animals de lot i/o cort/nau, tancant la seva
 * distribució actual i obrint-ne una de nova.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param params - Animals a moure, lot de destí opcional, i cort o nau de destí opcional
 * @returns Nombre d'animals moguts
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Segueix el flux ja documentat a docs/08_modul_llistat_actius.md,
 * secció 3.3 (Flux de Canvi de Lot): per cada animal, es tanca la
 * distribucio_animals activa (data_sortida = avui) i se'n crea una
 * de nova amb el lot destí (l'actual si no se n'especifica un de nou)
 * i la cort/nau (l'actual si no se n'especifica una de nova).
 * @remarks FIX (agost 2026): `lotDestiId` ara és opcional — abans
 * calia sempre triar un lot nou, fent impossible moure un animal
 * només de cort mantenint el mateix lot. Ara `lot_id` es resol amb
 * `COALESCE($2::integer, lot_id)`, exactament igual que ja es feia
 * amb `cort_id`.
 * @remarks `cortDestiId`/`zonaDestiId` excloents (agost 2026, validat
 * pel zod schema): triar una cort esborra la zona directa de
 * l'animal (i viceversa) — mai queden informades alhora. Si cap dels
 * dos s'especifica, l'animal manté la seva cort/zona actual
 * (`ELSE cort_id`/`ELSE zona_id` de la CASE).
 * @remarks Multitenancy: aïllat via queryTenant/search_path. Tota
 * l'operació s'executa en una única crida a queryTenant (una sola
 * transacció BEGIN/COMMIT) — si qualsevol animal fallés, tot el
 * moviment es desfà, evitant estats intermedis (alguns animals
 * moguts i altres no).
 */
export async function moureAnimalsDeLot(
  ctx: TenantContext,
  params: {
    animalIds: number[]
    lotDestiId?: number
    cortDestiId?: number
    zonaDestiId?: number
  }
): Promise<{ nombreMoguts: number }> {
  const rows = await queryTenant<{ animal_id: number }>(
    ctx,
    `WITH tancament AS (
       UPDATE distribucio_animals
       SET data_sortida = CURRENT_DATE
       WHERE animal_id = ANY($1::integer[])
         AND data_sortida IS NULL
       RETURNING animal_id, lot_id, cort_id, zona_id
     ),
     nova_distribucio AS (
       INSERT INTO distribucio_animals (animal_id, lot_id, cort_id, zona_id, data_entrada)
       SELECT
         animal_id,
         COALESCE($2::integer, lot_id),
         CASE
           WHEN $3::integer IS NOT NULL THEN $3::integer
           WHEN $4::integer IS NOT NULL THEN NULL
           ELSE cort_id
         END,
         CASE
           WHEN $3::integer IS NOT NULL THEN NULL
           WHEN $4::integer IS NOT NULL THEN $4::integer
           ELSE zona_id
         END,
         CURRENT_DATE
       FROM tancament
       RETURNING animal_id
     )
     SELECT animal_id FROM nova_distribucio`,
    [
      params.animalIds,
      params.lotDestiId ?? null,
      params.cortDestiId ?? null,
      params.zonaDestiId ?? null,
    ]
  )

  return { nombreMoguts: rows.length }
}
