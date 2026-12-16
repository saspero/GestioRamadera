import { queryTenant, type TenantContext } from '../client'
import type { AnimalActiu } from '@/types/db'
import type { FiltresAnimals, FitxaAnimal } from '@/types/animals-extra'

/**
 * Expressió booleana: l'animal té algun tractament vigent avui.
 *
 * @remarks Criteri confirmat amb l'usuari (desembre 2026): el
 * tractament compta des de `data_inici` fins a `data_fi_prevista`
 * (aquest dia inclòs). Sense data de fi, només el dia d'inici. És
 * independent del període de supressió, que es mostra a part.
 * @remarks Substitueix `animals.estat_salut`, que cap pantalla no
 * actualitzava i sempre valia 'Sa'. Requereix l'àlies `a` per a animals.
 */
const EN_TRACTAMENT = `EXISTS (
         SELECT 1 FROM tractaments tv
         WHERE tv.animal_id = a.id
           AND tv.data_inici <= CURRENT_DATE
           AND COALESCE(tv.data_fi_prevista, tv.data_inici) >= CURRENT_DATE
       )`

/**
 * Columnes i joins compartits per totes les variants de "llistat
 * d'animals actius" (getAnimalsActius, cercarPerDib,
 * getAnimalsActiusPaginat) — abans es repetien literalment a cada
 * funció; extret perquè un canvi (p. ex. un nou camp) no s'oblidi
 * d'aplicar-se a alguna de les tres.
 */
const CAMPS_ANIMAL_ACTIU = `
       a.id,
       a.dib,
       r.nom_raca       AS "nomRaca",
       a.data_naixement AS "dataNaixement",
       ${EN_TRACTAMENT} AS "enTractament",
       a.sexe,
       l.nom_lot        AS "nomLot",
       l.id             AS "lotId",
       c.codi_cort      AS "codiCort",
       c.id             AS "cortId",
       z.nom            AS "nomZona",
       z.id             AS "zonaId",
       u.nom            AS "nomUbicacio",
       u.id             AS "ubicacioId",
       da.data_entrada  AS "dataEntrada",
       (CURRENT_DATE - a.data_naixement) AS "edatDies",
       EXISTS (SELECT 1 FROM v_animals_en_supressio s WHERE s.animal_id = a.id) AS "enSupressio",
       up.pes_kg::double precision AS "ultimPesKg"`

const FROM_ANIMALS_ACTIUS = `
     FROM animals a
     LEFT JOIN distribucio_animals da ON da.animal_id = a.id AND da.data_sortida IS NULL
     LEFT JOIN lots l                 ON l.id = da.lot_id
     LEFT JOIN corts c                ON c.id = da.cort_id
     LEFT JOIN zones_infraestructura z ON z.id = COALESCE(c.zona_id, da.zona_id)
     LEFT JOIN ubicacions u           ON u.id = z.ubicacio_id
     LEFT JOIN races_cataleg r        ON r.id = a.raca_id
     LEFT JOIN LATERAL (
       SELECT pes_kg FROM registre_pes rp WHERE rp.animal_id = a.id ORDER BY rp.data DESC, rp.id DESC LIMIT 1
     ) up ON TRUE`

/**
 * Retorna tots els animals actius amb lot, cort, zona, ubicació i
 * edat calculada, incloent els seus ids (per al filtratge en
 * cascada) i si tenen bloqueig comercial actiu per supressió.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array d'animals actius, ordenats pel DIB
 *
 * @remarks Ja NO es basa en la vista v_animals_actius (que només
 * exposava els NOMS de lot/cort/zona), sinó en un JOIN directe que
 * exposa també els ids — necessaris per als desplegables de filtre
 * Granja/Zona/Lot (docs/08_modul_llistat_actius.md).
 * @remarks FIX (juliol 2026): "enSupressio" es calcula amb un EXISTS
 * escalar, no amb un LEFT JOIN a v_animals_en_supressio — un animal
 * amb més d'un tractament actiu simultàniament tindria més d'una
 * fila en aquesta vista, i el LEFT JOIN multiplicava la fila de
 * l'animal al resultat (una fila duplicada per cada tractament
 * actiu). L'EXISTS retorna sempre un únic booleà per animal.
 * @remarks Control d'accés: visible per als 3 rols (Admin, Veterinari,
 * Treballador).
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getAnimalsActius(ctx: TenantContext): Promise<AnimalActiu[]> {
  return queryTenant<AnimalActiu>(
    ctx,
    `SELECT ${CAMPS_ANIMAL_ACTIU}
     ${FROM_ANIMALS_ACTIUS}
     WHERE a.estat_actiu = TRUE
     ORDER BY a.dib`
  )
}

/**
 * Cerca animals actius pel DIB (cerca parcial en temps real).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param terme - Text introduït pel cercador (coincidència parcial)
 * @returns Array d'animals que coincideixen, màxim 50 resultats
 *
 * @remarks Utilitza l'índex trigram idx_animals_dib_trgm per a
 * cerques ILIKE eficients.
 * @remarks Control d'accés: visible per als 3 rols.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function cercarPerDib(
  ctx: TenantContext,
  terme: string
): Promise<AnimalActiu[]> {
  return queryTenant<AnimalActiu>(
    ctx,
    `SELECT ${CAMPS_ANIMAL_ACTIU}
     ${FROM_ANIMALS_ACTIUS}
     WHERE a.estat_actiu = TRUE AND a.dib ILIKE $1
     ORDER BY a.dib
     LIMIT 50`,
    [`%${terme}%`]
  )
}

export type AnimalsOrdreCol = 'dib' | 'nomRaca' | 'nomZona' | 'nomLot' | 'enTractament' | 'edatDies'

export type FiltresAnimalsPaginat = {
  cerca?: string
  ubicacioId?: number
  zonaId?: number
  cortId?: number
  lotId?: number
  enSupressio?: boolean
  ordreCol?: AnimalsOrdreCol
  ordreDir?: 'asc' | 'desc'
  pagina: number
  midaPagina: number
}

/** Whitelist de columnes ordenables — mai interpolar `ordreCol` directament al SQL. */
const COLUMNES_ORDRE_PERMESES: Record<AnimalsOrdreCol, string> = {
  dib: 'a.dib',
  nomRaca: '"nomRaca"',
  nomZona: '"nomZona"',
  nomLot: '"nomLot"',
  enTractament: '"enTractament"',
  edatDies: '"edatDies"',
}

/**
 * Versió paginada de getAnimalsActius, amb filtres (Granja/Zona/Cort/
 * Lot/supressió), cerca per DIB i ordenació — tot resolt al backend
 * amb LIMIT/OFFSET real, per a la taula principal d'Animals.
 *
 * @remarks NOMÉS s'usa des de GET /api/animals quan es passa el
 * paràmetre `pagina` — getAnimalsActius/cercarPerDib es mantenen
 * intactes per als altres consumidors (Moviment Animals, Omplir
 * Cort, selector d'animal a Costos) que necessiten el llistat
 * complet sense paginar.
 * @remarks L'ordenació és sempre NULLS LAST (en ASC i en DESC) per
 * replicar el comportament de l'antic sort en memòria al client.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getAnimalsActiusPaginat(
  ctx: TenantContext,
  filtres: FiltresAnimalsPaginat
): Promise<{ items: AnimalActiu[]; total: number }> {
  const condicions: string[] = ['a.estat_actiu = TRUE']
  const params: unknown[] = []

  if (filtres.cerca) {
    params.push(`%${filtres.cerca}%`)
    condicions.push(`a.dib ILIKE $${params.length}`)
  }
  if (filtres.ubicacioId !== undefined) {
    params.push(filtres.ubicacioId)
    condicions.push(`u.id = $${params.length}`)
  }
  if (filtres.zonaId !== undefined) {
    params.push(filtres.zonaId)
    condicions.push(`z.id = $${params.length}`)
  }
  if (filtres.cortId !== undefined) {
    params.push(filtres.cortId)
    condicions.push(`c.id = $${params.length}`)
  }
  if (filtres.lotId !== undefined) {
    params.push(filtres.lotId)
    condicions.push(`l.id = $${params.length}`)
  }
  if (filtres.enSupressio) {
    condicions.push(`EXISTS (SELECT 1 FROM v_animals_en_supressio s WHERE s.animal_id = a.id)`)
  }

  const where = condicions.join(' AND ')
  const columnaOrdre = COLUMNES_ORDRE_PERMESES[filtres.ordreCol ?? 'dib'] ?? 'a.dib'
  const direccio = filtres.ordreDir === 'desc' ? 'DESC' : 'ASC'

  const [totalRows, items] = await Promise.all([
    queryTenant<{ total: string }>(
      ctx,
      `SELECT COUNT(*)::text AS total ${FROM_ANIMALS_ACTIUS} WHERE ${where}`,
      params
    ),
    queryTenant<AnimalActiu>(
      ctx,
      `SELECT ${CAMPS_ANIMAL_ACTIU}
       ${FROM_ANIMALS_ACTIUS}
       WHERE ${where}
       ORDER BY ${columnaOrdre} ${direccio} NULLS LAST, a.dib ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filtres.midaPagina, (filtres.pagina - 1) * filtres.midaPagina]
    ),
  ])

  return { items, total: Number(totalRows[0]?.total ?? 0) }
}

/**
 * Retorna els catàlegs necessaris per als desplegables de filtre en
 * cascada (Granja → Zona → Lot) de la pantalla d'Animals.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Ubicacions, zones (amb el seu ubicacioId) i lots
 *
 * @remarks Control d'accés: visible per als 3 rols (necessari per
 * mostrar els filtres, encara que el resultat sigui el mateix per
 * a tots).
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getFiltresAnimals(ctx: TenantContext): Promise<FiltresAnimals> {
  const [ubicacions, zones, corts, lots] = await Promise.all([
    queryTenant<{ id: number; nom: string }>(
      ctx,
      `SELECT id, nom FROM ubicacions ORDER BY nom`
    ),
    queryTenant<{ id: number; nom: string; ubicacioId: number }>(
      ctx,
      `SELECT id, nom, ubicacio_id AS "ubicacioId"
       FROM zones_infraestructura
       WHERE tipus_zona = 'NAU_ANIMALS'
       ORDER BY nom`
    ),
    queryTenant<{ id: number; nom: string; zonaId: number }>(
      ctx,
      `SELECT id, codi_cort AS nom, zona_id AS "zonaId"
       FROM corts
       ORDER BY codi_cort`
    ),
    queryTenant<{ id: number; nom: string }>(
      ctx,
      `SELECT id, nom_lot AS nom FROM lots ORDER BY nom_lot`
    ),
  ])
  return { ubicacions, zones, corts, lots }
}

/**
 * Retorna la fitxa completa d'un animal: dades bàsiques, ubicació
 * actual, historial de pesos i historial de tractaments.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalId - Id de l'animal
 * @returns Fitxa completa, o null si l'animal no existeix
 *
 * @remarks Control d'accés: visible per als 3 rols (consulta de
 * només lectura; el botó de baixa es controla a l'endpoint de baixa,
 * no aquí).
 * @remarks Multitenancy: aïllat via queryTenant/search_path. Quatre
 * consultes independents (dades bàsiques, ubicació, pesos,
 * tractaments) en comptes d'un únic JOIN gegant, per simplicitat —
 * el volum de files per animal és sempre baix.
 * @remarks FIX (juliol 2026): la consulta de historialTractaments
 * afegeix el JOIN a medicaments_cataleg per obtenir nom_medicament
 * — des de la migració 10_migracio_cataleg_medicaments.sql, aquesta
 * columna ja no viu a `medicaments` (error 42703 "column
 * m.nom_medicament does not exist" abans d'aquest fix).
 */
export async function getFitxaAnimal(
  ctx: TenantContext,
  animalId: number
): Promise<FitxaAnimal | null> {
  const basiques = await queryTenant<{
    id: number
    dib: string
    nomRaca: string | null
    dataNaixement: string | null
    sexe: 'Mascle' | 'Femella' | null
    enTractament: boolean
    estatActiu: boolean
    nomUbicacio: string | null
    nomZona: string | null
    codiCort: string | null
    nomLot: string | null
    dataEntradaLot: string | null
    edatDies: number | null
  }>(
    ctx,
    `SELECT
       a.id,
       a.dib,
       r.nom_raca       AS "nomRaca",
       a.data_naixement AS "dataNaixement",
       a.sexe,
       ${EN_TRACTAMENT} AS "enTractament",
       a.estat_actiu    AS "estatActiu",
       u.nom            AS "nomUbicacio",
       z.nom            AS "nomZona",
       c.codi_cort      AS "codiCort",
       l.nom_lot        AS "nomLot",
       da.data_entrada  AS "dataEntradaLot",
       (CURRENT_DATE - a.data_naixement) AS "edatDies"
     FROM animals a
     LEFT JOIN distribucio_animals da ON da.animal_id = a.id AND da.data_sortida IS NULL
     LEFT JOIN lots l                 ON l.id = da.lot_id
     LEFT JOIN corts c                ON c.id = da.cort_id
     LEFT JOIN zones_infraestructura z ON z.id = COALESCE(c.zona_id, da.zona_id)
     LEFT JOIN ubicacions u           ON u.id = z.ubicacio_id
     LEFT JOIN races_cataleg r        ON r.id = a.raca_id
     WHERE a.id = $1`,
    [animalId]
  )

  if (basiques.length === 0) return null

  const [historialPes, historialTractaments] = await Promise.all([
    queryTenant<{ data: string; pesKg: string }>(
      ctx,
      `SELECT data, pes_kg AS "pesKg"
       FROM registre_pes
       WHERE animal_id = $1
       ORDER BY data DESC`,
      [animalId]
    ),
    queryTenant<{
      id: number
      nomMedicament: string
      dataInici: string
      dataAlliberament: string | null
      dosiAplicada: string | null
      unitatDosi: string | null
      notes: string | null
    }>(
      ctx,
      `SELECT
         t.id,
         mc.nom_medicament  AS "nomMedicament",
         t.data_inici       AS "dataInici",
         t.data_alliberament AS "dataAlliberament",
         t.dosi_aplicada    AS "dosiAplicada",
         t.unitat_dosi      AS "unitatDosi",
         t.notes
       FROM tractaments t
       JOIN medicaments m          ON m.id = t.medicament_id
       JOIN medicaments_cataleg mc ON mc.id = m.medicament_cataleg_id
       WHERE t.animal_id = $1
       ORDER BY t.data_inici DESC`,
      [animalId]
    ),
  ])

  return {
    ...basiques[0],
    historialPes: historialPes.map((p) => ({ ...p, pesKg: Number(p.pesKg) })),
    historialTractaments: historialTractaments.map((t) => ({
      ...t,
      dosiAplicada: t.dosiAplicada !== null ? Number(t.dosiAplicada) : null,
    })),
  }
}

/**
 * Comprova quins DIB d'una llista ja existeixen a la base de dades.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param dibs - Llista de DIB a comprovar
 * @returns Array només amb els DIB que ja existeixen
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function trobarDibsExistents(
  ctx: TenantContext,
  dibs: string[]
): Promise<string[]> {
  if (dibs.length === 0) return []
  const rows = await queryTenant<{ dib: string }>(
    ctx,
    `SELECT dib FROM animals WHERE dib = ANY($1)`,
    [dibs]
  )
  return rows.map((r) => r.dib)
}

/**
 * Catàleg de races disponibles (globals + pròpies del tenant).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array de races ordenades alfabèticament
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getRacesCataleg(
  ctx: TenantContext
): Promise<{ id: number; nomRaca: string; esGlobal: boolean }[]> {
  return queryTenant(
    ctx,
    `SELECT id, nom_raca AS "nomRaca", es_global AS "esGlobal"
     FROM races_cataleg
     ORDER BY nom_raca`
  )
}

/**
 * Llistat de lots existents (per al desplegable d'assignació base).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array de lots ordenats pel més recent primer
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getLots(
  ctx: TenantContext
): Promise<{ id: number; nomLot: string }[]> {
  return queryTenant(
    ctx,
    `SELECT id, nom_lot AS "nomLot" FROM lots ORDER BY data_creacio DESC`
  )
}

/**
 * Llistat de corts existents amb el nom i l'id de la seva zona (per
 * al desplegable d'assignació base — el zonaId permet filtrar les
 * corts disponibles un cop triada la nau).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array de corts amb el nom i l'id de zona
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getCorts(
  ctx: TenantContext
): Promise<{ id: number; codiCort: string; nomZona: string; zonaId: number }[]> {
  return queryTenant(
    ctx,
    `SELECT c.id, c.codi_cort AS "codiCort", z.nom AS "nomZona", z.id AS "zonaId"
     FROM corts c
     JOIN zones_infraestructura z ON z.id = c.zona_id
     ORDER BY z.nom, c.codi_cort`
  )
}

/**
 * Llistat de naus (zones de tipus NAU_ANIMALS) disponibles per
 * assignar-hi animals directament, sense triar encara una cort
 * concreta.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @returns Array de naus ordenades pel nom
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function getZonesNau(
  ctx: TenantContext
): Promise<{ id: number; nom: string }[]> {
  return queryTenant(
    ctx,
    `SELECT id, nom FROM zones_infraestructura
     WHERE tipus_zona = 'NAU_ANIMALS'
     ORDER BY nom`
  )
}

/**
 * Crea un animal individual amb la seva distribució inicial (lot +
 * cort o nau).
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param params - Dades de l'animal i la seva ubicació inicial
 * @returns L'id de l'animal creat
 *
 * @remarks `cortId`/`zonaId` són excloents (validat pel zod schema
 * abans d'arribar aquí): si no es tria una cort concreta, l'animal
 * s'assigna directament a la nau (`zonaId`) i se li podrà assignar
 * una cort més endavant des de "Moure animals".
 * @remarks Control d'accés: Admin i Veterinari. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function crearAnimalIndividual(
  ctx: TenantContext,
  params: {
    dib: string
    racaId?: number
    dataNaixement?: string
    sexe?: 'Mascle' | 'Femella'
    lotId: number
    cortId?: number
    zonaId?: number
    preuCompra?: number
  }
): Promise<{ id: number }> {
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `WITH nou_animal AS (
       INSERT INTO animals (dib, raca_id, data_naixement, sexe, preu_compra)
       VALUES ($1, $2, $3, $4, $8)
       RETURNING id
     ),
     nova_distribucio AS (
       INSERT INTO distribucio_animals (animal_id, lot_id, cort_id, zona_id, data_entrada)
       SELECT id, $5, $6, $7, CURRENT_DATE FROM nou_animal
     )
     SELECT id FROM nou_animal`,
    [
      params.dib,
      params.racaId ?? null,
      params.dataNaixement ?? null,
      params.sexe ?? null,
      params.lotId,
      params.cortId ?? null,
      params.zonaId ?? null,
      params.preuCompra ?? null,
    ]
  )
  return rows[0]
}

/**
 * Resol un conjunt de noms de lot a IDs, creant els que no existeixin.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param nomsLot - Noms de lot únics a resoldre
 * @returns Mapa nom de lot → id
 *
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export async function resoldreLotsPerNom(
  ctx: TenantContext,
  nomsLot: string[]
): Promise<Map<string, number>> {
  const resultat = new Map<string, number>()
  if (nomsLot.length === 0) return resultat

  const nomsUnics = [...new Set(nomsLot)]

  const existents = await queryTenant<{ id: number; nom_lot: string }>(
    ctx,
    `SELECT id, nom_lot FROM lots WHERE nom_lot = ANY($1)`,
    [nomsUnics]
  )
  existents.forEach((l) => resultat.set(l.nom_lot, l.id))

  const pendents = nomsUnics.filter((n) => !resultat.has(n))
  if (pendents.length > 0) {
    const creats = await queryTenant<{ id: number; nom_lot: string }>(
      ctx,
      `INSERT INTO lots (nom_lot)
       SELECT nom FROM UNNEST($1::text[]) AS t(nom)
       RETURNING id, nom_lot`,
      [pendents]
    )
    creats.forEach((l) => resultat.set(l.nom_lot, l.id))
  }

  return resultat
}

/**
 * Importa un bloc d'animals de cop (alta massiva), amb assignació
 * base comuna (raça i cort/nau) per a tots, i lot opcional per fila.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animals - Files ja validades del CSV; `lotId` opcional per fila
 * @param assignacio - Raça (opcional), lot per defecte, i cort o nau de destí
 * @returns Nombre d'animals creats
 *
 * @remarks `racaId` opcional des de juliol 2026 (decisió confirmada
 * amb l'usuari) — si no s'informa, els animals es creen sense raça
 * assignada (raca_id NULL), editable individualment després.
 * @remarks `cortId`/`zonaId` excloents (agost 2026): si no es tria
 * una cort concreta, tot el bloc s'assigna directament a la nau
 * (`zonaId`) — útil per a un ramat nou on encara no s'ha decidit el
 * repartiment intern. La cort es pot assignar més endavant amb
 * "Moure animals".
 * @remarks Control d'accés: Admin únicament. Comprovat a l'endpoint.
 * @remarks Multitenancy: aïllat via queryTenant/search_path. Una
 * única transacció: si qualsevol INSERT falla, tot es desfà.
 * L'aparellament animal↔lot es fa per dib (únic dins la transacció).
 * @remarks Pes/preu (agost 2026, tots dos opcionals, mateix valor per
 * a tots els animals del bloc): `preuCompraPerAnimal` ja arriba
 * calculat des de l'endpoint (si l'usuari va indicar un import total
 * del lot, ja s'ha dividit pel nombre d'animals). `pesMigKg`, si
 * s'informa, es desa com una fila més a `registre_pes` per a cada
 * animal (data = avui) — mateixa taula que el pesatge individual.
 * @remarks `dataEntrada` (agost 2026, opcional): data d'entrada a la
 * granja per a tot el bloc (`distribucio_animals.data_entrada`) — si
 * no s'informa, es manté `CURRENT_DATE` (comportament anterior).
 * Aplica a totes les files, independentment del lot final de cada
 * animal (propi o per defecte).
 */
export async function importarAnimalsMassiu(
  ctx: TenantContext,
  animals: {
    dib: string
    dataNaixement?: string
    sexe?: 'Mascle' | 'Femella'
    lotId?: number
  }[],
  assignacio: {
    racaId?: number
    lotId: number | null
    lotNouNom: string | null
    cortId?: number
    zonaId?: number
    pesMigKg?: number
    preuCompraPerAnimal?: number
    dataEntrada?: string
  }
): Promise<{ nombreCreats: number }> {
  let lotPerDefecte = assignacio.lotId
  // Només cal el lot per defecte si hi ha alguna fila sense lot propi
  // (lot_nom). Si totes les files ja porten lotId (resolt abans via
  // resoldreLotsPerNom), crear-lo igualment duplicaria el lot: un de
  // nou sense animals i el que ja s'ha creat/reutilitzat per les files.
  const necessitaLotPerDefecte = animals.some((a) => a.lotId === undefined)
  if (lotPerDefecte === null && necessitaLotPerDefecte) {
    if (!assignacio.lotNouNom) {
      throw new Error('Cal indicar un lot existent o el nom d\'un lot nou')
    }
    const existent = await queryTenant<{ id: number }>(
      ctx,
      `SELECT id FROM lots WHERE nom_lot = $1`,
      [assignacio.lotNouNom]
    )
    if (existent.length > 0) {
      lotPerDefecte = existent[0].id
    } else {
      const lotRows = await queryTenant<{ id: number }>(
        ctx,
        `INSERT INTO lots (nom_lot) VALUES ($1) RETURNING id`,
        [assignacio.lotNouNom]
      )
      lotPerDefecte = lotRows[0].id
    }
  }

  const dibs = animals.map((a) => a.dib)
  const datesNaixement = animals.map((a) => a.dataNaixement ?? null)
  const sexes = animals.map((a) => a.sexe ?? null)
  const lotsFinals = animals.map((a) => a.lotId ?? lotPerDefecte)

  const rows = await queryTenant<{ animal_id: number; lot_id: number }>(
    ctx,
    `WITH files AS (
       SELECT dib, data_naixement, sexe, lot_id, ordinality
       FROM UNNEST($1::text[], $2::text[], $3::text[], $4::integer[])
         WITH ORDINALITY AS t(dib, data_naixement, sexe, lot_id, ordinality)
     ),
     nous_animals AS (
       INSERT INTO animals (dib, raca_id, data_naixement, sexe, preu_compra)
       SELECT f.dib, $5::integer, f.data_naixement::date, f.sexe::sexe_enum, $8::decimal
       FROM files f
       ORDER BY f.ordinality
       RETURNING id, dib
     ),
     animals_amb_lot AS (
       SELECT na.id AS animal_id, f.lot_id
       FROM nous_animals na
       JOIN files f ON f.dib = na.dib
     ),
     noves_distribucions AS (
       INSERT INTO distribucio_animals (animal_id, lot_id, cort_id, zona_id, data_entrada)
       SELECT animal_id, lot_id, $6::integer, $7::integer, COALESCE($11::date, CURRENT_DATE)
       FROM animals_amb_lot
       RETURNING animal_id, lot_id
     ),
     nous_pesos AS (
       INSERT INTO registre_pes (animal_id, data, pes_kg, registrat_per)
       SELECT id, CURRENT_DATE, $9::decimal, $10::integer
       FROM nous_animals
       WHERE $9::decimal IS NOT NULL
     )
     SELECT animal_id, lot_id FROM noves_distribucions`,
    [
      dibs,
      datesNaixement,
      sexes,
      lotsFinals,
      assignacio.racaId ?? null,
      assignacio.cortId ?? null,
      assignacio.zonaId ?? null,
      assignacio.preuCompraPerAnimal ?? null,
      assignacio.pesMigKg ?? null,
      ctx.userId,
      assignacio.dataEntrada ?? null,
    ]
  )

  return { nombreCreats: rows.length }
}
