import { queryTenant, type TenantContext } from '@/lib/db/client'
import {
  ORIGENS,
  CATALEG_PER_ORIGEN,
  MIDA_PAGINA_MAX_LLISTATS,
  MIDA_EXPORT_MAX,
} from '@/lib/llistats/catalegCamps'
import type {
  CrearLlistatInput,
  DefinicioLlistat,
  FiltreLlistat,
  LlistatDesat,
  LlistatResum,
  OrigenLlistat,
  ResultatLlistat,
  TipusCampLlistat,
} from '@/types/llistats'

export { MIDA_PAGINA_MAX_LLISTATS, MIDA_EXPORT_MAX }

type JoinDef = { sql: string; requereix?: string[] }
type CampSql = { expr: string; joins?: string[] }
type OrigenServidor = {
  from: string
  joins: Record<string, JoinDef>
  camps: Record<string, CampSql>
  /** Expressió usada com a desempat estable de l'ORDER BY (i per defecte si no se n'especifica cap). */
  ordreDefecte: string
}

/**
 * Catàleg SQL — NOMÉS SERVIDOR, mai s'envia al client. Per cada
 * origen, mapeja cada clau de camp (les mateixes claus que
 * `CATALEG_PER_ORIGEN` a src/lib/llistats/catalegCamps.ts) al seu
 * fragment SQL real i als JOINs que necessita.
 *
 * @remarks Aquesta whitelist és el mecanisme de seguretat central del
 * mòdul: el client només pot triar CLAUS d'aquest catàleg tancat — mai
 * s'interpola cap valor ni nom de columna vingut del client
 * directament a SQL. Si afegeixes una clau nova, afegeix-la també (amb
 * la mateixa clau exacta) a `CATALEG_PER_ORIGEN`.
 * @remarks Les relacions "possiblement múltiples" per fila (baixa,
 * tractaments, pesades, llet, per a l'origen `animals`) es resolen
 * amb subconsultes correlacionades `ORDER BY ... DESC LIMIT 1` en
 * lloc d'un JOIN, per no duplicar files si mai n'hi hagués més d'una
 * — a diferència de la cadena distribució/cort/zona/ubicació/lot/raça,
 * que sí és 1:1 per disseny (mateix criteri que `v_animals_actius` i
 * `getFitxaAnimal`).
 */
const CATALEG_SQL: Record<OrigenLlistat, OrigenServidor> = {
  animals: {
    from: 'animals a',
    joins: {
      distribucio: { sql: 'LEFT JOIN distribucio_animals da ON da.animal_id = a.id AND da.data_sortida IS NULL' },
      cort: { sql: 'LEFT JOIN corts c ON c.id = da.cort_id', requereix: ['distribucio'] },
      zona: { sql: 'LEFT JOIN zones_infraestructura z ON z.id = COALESCE(c.zona_id, da.zona_id)', requereix: ['distribucio', 'cort'] },
      ubicacio: { sql: 'LEFT JOIN ubicacions u ON u.id = z.ubicacio_id', requereix: ['zona'] },
      lot: { sql: 'LEFT JOIN lots l ON l.id = da.lot_id', requereix: ['distribucio'] },
      raca: { sql: 'LEFT JOIN races_cataleg r ON r.id = a.raca_id' },
    },
    camps: {
      dib: { expr: 'a.dib' },
      data_naixement: { expr: 'a.data_naixement' },
      edat_dies: { expr: '(CURRENT_DATE - a.data_naixement)' },
      sexe: { expr: 'a.sexe' },
      estat_salut: { expr: 'a.estat_salut' },
      estat_actiu: { expr: 'a.estat_actiu' },
      preu_compra: { expr: 'a.preu_compra' },
      creat_el: { expr: 'a.creat_el' },
      raca_nom: { expr: 'r.nom_raca', joins: ['raca'] },
      ubicacio_nom: { expr: 'u.nom', joins: ['distribucio', 'cort', 'zona', 'ubicacio'] },
      zona_nom: { expr: 'z.nom', joins: ['distribucio', 'cort', 'zona'] },
      cort_codi: { expr: 'c.codi_cort', joins: ['distribucio', 'cort'] },
      lot_nom: { expr: 'l.nom_lot', joins: ['distribucio', 'lot'] },
      data_entrada_lot: { expr: 'da.data_entrada', joins: ['distribucio'] },
      darrer_tractament_medicament: {
        expr: `(SELECT mc.nom_medicament FROM tractaments t2
                 JOIN medicaments m2 ON m2.id = t2.medicament_id
                 JOIN medicaments_cataleg mc ON mc.id = m2.medicament_cataleg_id
                 WHERE t2.animal_id = a.id ORDER BY t2.data_inici DESC LIMIT 1)`,
      },
      darrer_tractament_data: {
        expr: `(SELECT t2.data_inici FROM tractaments t2
                 WHERE t2.animal_id = a.id ORDER BY t2.data_inici DESC LIMIT 1)`,
      },
      en_supressio: {
        expr: `EXISTS (SELECT 1 FROM tractaments t3 WHERE t3.animal_id = a.id AND t3.data_alliberament > CURRENT_DATE)`,
      },
      ultim_pes_kg: {
        expr: `(SELECT rp.pes_kg FROM registre_pes rp WHERE rp.animal_id = a.id ORDER BY rp.data DESC LIMIT 1)`,
      },
      ultim_pes_data: {
        expr: `(SELECT rp.data FROM registre_pes rp WHERE rp.animal_id = a.id ORDER BY rp.data DESC LIMIT 1)`,
      },
      ultima_llet_litres: {
        expr: `(SELECT rl.litres FROM registre_llet rl WHERE rl.animal_id = a.id ORDER BY rl.data DESC LIMIT 1)`,
      },
      ultima_llet_data: {
        expr: `(SELECT rl.data FROM registre_llet rl WHERE rl.animal_id = a.id ORDER BY rl.data DESC LIMIT 1)`,
      },
      baixa_motiu: {
        expr: `(SELECT bx.motiu FROM baixes bx WHERE bx.animal_id = a.id ORDER BY bx.data_baixa DESC LIMIT 1)`,
      },
      baixa_data: {
        expr: `(SELECT bx.data_baixa FROM baixes bx WHERE bx.animal_id = a.id ORDER BY bx.data_baixa DESC LIMIT 1)`,
      },
    },
    ordreDefecte: 'a.dib',
  },
  tractaments: {
    from: 'tractaments t',
    joins: {
      animal: { sql: 'LEFT JOIN animals a ON a.id = t.animal_id' },
      raca: { sql: 'LEFT JOIN races_cataleg r ON r.id = a.raca_id', requereix: ['animal'] },
      distribucio: { sql: 'LEFT JOIN distribucio_animals da ON da.animal_id = a.id AND da.data_sortida IS NULL', requereix: ['animal'] },
      lot: { sql: 'LEFT JOIN lots l ON l.id = da.lot_id', requereix: ['distribucio'] },
      medicament: { sql: 'LEFT JOIN medicaments m ON m.id = t.medicament_id' },
      medicamentCataleg: { sql: 'LEFT JOIN medicaments_cataleg mc ON mc.id = m.medicament_cataleg_id', requereix: ['medicament'] },
      usuari: { sql: 'LEFT JOIN public.users usr ON usr.id = t.aplicat_per' },
    },
    camps: {
      data_inici: { expr: 't.data_inici' },
      data_fi_prevista: { expr: 't.data_fi_prevista' },
      data_fi_real: { expr: 't.data_fi_real' },
      dosi_aplicada: { expr: 't.dosi_aplicada' },
      unitat_dosi: { expr: 't.unitat_dosi' },
      data_alliberament: { expr: 't.data_alliberament' },
      bloqueig_moviment_dies: { expr: 't.bloqueig_moviment_dies' },
      data_fi_bloqueig_moviment: { expr: 't.data_fi_bloqueig_moviment' },
      cost_calculat: { expr: 't.cost_calculat' },
      notes: { expr: 't.notes' },
      animal_dib: { expr: 'a.dib', joins: ['animal'] },
      animal_raca: { expr: 'r.nom_raca', joins: ['animal', 'raca'] },
      animal_lot: { expr: 'l.nom_lot', joins: ['animal', 'distribucio', 'lot'] },
      medicament_nom: { expr: 'mc.nom_medicament', joins: ['medicament', 'medicamentCataleg'] },
      medicament_principi_actiu: { expr: 'mc.principi_actiu', joins: ['medicament', 'medicamentCataleg'] },
      medicament_lot: { expr: 'm.lot', joins: ['medicament'] },
      aplicat_per_nom: { expr: 'usr.nom', joins: ['usuari'] },
    },
    ordreDefecte: 't.data_inici',
  },
  baixes: {
    from: 'baixes b',
    joins: {
      animal: { sql: 'LEFT JOIN animals a ON a.id = b.animal_id' },
      raca: { sql: 'LEFT JOIN races_cataleg r ON r.id = a.raca_id', requereix: ['animal'] },
      usuari: { sql: 'LEFT JOIN public.users usr ON usr.id = b.registrat_per' },
    },
    camps: {
      motiu: { expr: 'b.motiu' },
      data_baixa: { expr: 'b.data_baixa' },
      pes_viu_kg: { expr: 'b.pes_viu_kg' },
      pes_canal_kg: { expr: 'b.pes_canal_kg' },
      preu_kg: { expr: 'b.preu_kg' },
      cost_transport: { expr: 'b.cost_transport' },
      comprador_escorxador: { expr: 'b.comprador_escorxador' },
      causa_mort: { expr: 'b.causa_mort' },
      codi_recollida_cadavers: { expr: 'b.codi_recollida_cadavers' },
      pes_entrada_kg: { expr: 'b.pes_entrada_kg' },
      pes_sortida_kg: { expr: 'b.pes_sortida_kg' },
      preu_kg_fins_llindar: { expr: 'b.preu_kg_fins_llindar' },
      preu_kg_mes_llindar: { expr: 'b.preu_kg_mes_llindar' },
      llindar_kg: { expr: 'b.llindar_kg' },
      animal_dib: { expr: 'a.dib', joins: ['animal'] },
      animal_raca: { expr: 'r.nom_raca', joins: ['animal', 'raca'] },
      registrat_per_nom: { expr: 'usr.nom', joins: ['usuari'] },
    },
    ordreDefecte: 'b.data_baixa',
  },
  registre_pes: {
    from: 'registre_pes rp',
    joins: {
      animal: { sql: 'LEFT JOIN animals a ON a.id = rp.animal_id' },
      raca: { sql: 'LEFT JOIN races_cataleg r ON r.id = a.raca_id', requereix: ['animal'] },
      distribucio: { sql: 'LEFT JOIN distribucio_animals da ON da.animal_id = a.id AND da.data_sortida IS NULL', requereix: ['animal'] },
      lot: { sql: 'LEFT JOIN lots l ON l.id = da.lot_id', requereix: ['distribucio'] },
      usuari: { sql: 'LEFT JOIN public.users usr ON usr.id = rp.registrat_per' },
    },
    camps: {
      data: { expr: 'rp.data' },
      pes_kg: { expr: 'rp.pes_kg' },
      animal_dib: { expr: 'a.dib', joins: ['animal'] },
      animal_raca: { expr: 'r.nom_raca', joins: ['animal', 'raca'] },
      animal_lot: { expr: 'l.nom_lot', joins: ['animal', 'distribucio', 'lot'] },
      registrat_per_nom: { expr: 'usr.nom', joins: ['usuari'] },
    },
    ordreDefecte: 'rp.data',
  },
  registre_llet: {
    from: 'registre_llet rl',
    joins: {
      animal: { sql: 'LEFT JOIN animals a ON a.id = rl.animal_id' },
      raca: { sql: 'LEFT JOIN races_cataleg r ON r.id = a.raca_id', requereix: ['animal'] },
      distribucio: { sql: 'LEFT JOIN distribucio_animals da ON da.animal_id = a.id AND da.data_sortida IS NULL', requereix: ['animal'] },
      lot: { sql: 'LEFT JOIN lots l ON l.id = da.lot_id', requereix: ['distribucio'] },
      usuari: { sql: 'LEFT JOIN public.users usr ON usr.id = rl.registrat_per' },
    },
    camps: {
      data: { expr: 'rl.data' },
      litres: { expr: 'rl.litres' },
      animal_dib: { expr: 'a.dib', joins: ['animal'] },
      animal_raca: { expr: 'r.nom_raca', joins: ['animal', 'raca'] },
      animal_lot: { expr: 'l.nom_lot', joins: ['animal', 'distribucio', 'lot'] },
      registrat_per_nom: { expr: 'usr.nom', joins: ['usuari'] },
    },
    ordreDefecte: 'rl.data',
  },
  estoc: {
    from: `(
      SELECT 'sitja' AS tipus, s.id, s.nom, tp.nom AS tipus_producte,
        s.estoc_actual_kg AS estoc_actual, 'kg' AS unitat,
        COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) AS llindar_alerta,
        s.estat,
        CASE
          WHEN s.estoc_actual_kg = 0 THEN 'Esgotat'
          WHEN s.estoc_actual_kg <= COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) THEN 'Baix'
          ELSE 'Normal'
        END AS estat_alerta,
        s.preu_mitja_kg AS preu_mitja,
        u.nom AS ubicacio_nom
      FROM sitges s
      LEFT JOIN tipus_pinso_cataleg tp ON tp.id = s.tipus_pinso_id
      LEFT JOIN ubicacions u ON u.id = s.ubicacio_id
      CROSS JOIN configuracio_general cg
      UNION ALL
      SELECT 'magatzem', mf.id, mf.nom, tm.nom,
        mf.estoc_actual_tones, 'tones',
        COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones),
        mf.estat,
        CASE
          WHEN mf.estoc_actual_tones = 0 THEN 'Esgotat'
          WHEN mf.estoc_actual_tones <= COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones) THEN 'Baix'
          ELSE 'Normal'
        END,
        mf.preu_mitja_tona,
        u2.nom
      FROM magatzems_farratge mf
      LEFT JOIN tipus_magatzem_cataleg tm ON tm.id = mf.tipus_magatzem_id
      LEFT JOIN ubicacions u2 ON u2.id = mf.ubicacio_id
      CROSS JOIN configuracio_general cg
    ) e`,
    joins: {},
    camps: {
      tipus: { expr: 'e.tipus' },
      nom: { expr: 'e.nom' },
      tipus_producte: { expr: 'e.tipus_producte' },
      estoc_actual: { expr: 'e.estoc_actual' },
      unitat: { expr: 'e.unitat' },
      llindar_alerta: { expr: 'e.llindar_alerta' },
      estat: { expr: 'e.estat' },
      estat_alerta: { expr: 'e.estat_alerta' },
      preu_mitja: { expr: 'e.preu_mitja' },
      ubicacio_nom: { expr: 'e.ubicacio_nom' },
    },
    ordreDefecte: 'e.nom',
  },
}

/** Llança un Error amb prefix "[LLISTATS 400]" — les rutes API el capturen per retornar 400. */
class DefinicioInvalidaError extends Error {}

function validarOrigen(origen: string, rol: string): OrigenLlistat {
  const def = ORIGENS.find((o) => o.key === origen)
  if (!def) throw new DefinicioInvalidaError(`Origen desconegut: ${origen}`)
  if (!def.rolsPermesos.includes(rol as never)) {
    throw new DefinicioInvalidaError(`El rol ${rol} no té accés a l'origen ${origen}`)
  }
  return def.key
}

function campSql(origen: OrigenLlistat, clau: string): CampSql {
  const camp = CATALEG_SQL[origen].camps[clau]
  if (!camp) throw new DefinicioInvalidaError(`Camp desconegut per a l'origen ${origen}: ${clau}`)
  return camp
}

function tipusCamp(origen: OrigenLlistat, clau: string): TipusCampLlistat {
  const def = CATALEG_PER_ORIGEN[origen].find((c) => c.key === clau)
  if (!def) throw new DefinicioInvalidaError(`Camp desconegut per a l'origen ${origen}: ${clau}`)
  return def.tipus
}

function esFiltrable(origen: OrigenLlistat, clau: string): boolean {
  const def = CATALEG_PER_ORIGEN[origen].find((c) => c.key === clau)
  return def?.filtrable !== false
}

/** Expandeix un conjunt de claus de JOIN amb totes les seves dependències transitives. */
function expandirJoins(origen: OrigenLlistat, claus: Set<string>): Set<string> {
  const joins = CATALEG_SQL[origen].joins
  const resultat = new Set<string>()
  const afegir = (clau: string) => {
    if (resultat.has(clau)) return
    const def = joins[clau]
    if (!def) throw new DefinicioInvalidaError(`JOIN desconegut per a l'origen ${origen}: ${clau}`)
    ;(def.requereix ?? []).forEach(afegir)
    resultat.add(clau)
  }
  claus.forEach(afegir)
  return resultat
}

function clausularFrom(origen: OrigenLlistat, joinsNecessaris: Set<string>): string {
  const def = CATALEG_SQL[origen]
  const joinsOrdenats = Object.keys(def.joins).filter((k) => joinsNecessaris.has(k))
  const clausulesJoin = joinsOrdenats.map((k) => def.joins[k].sql)
  return [`FROM ${def.from}`, ...clausulesJoin].join('\n')
}

function condicioFiltre(expr: string, filtre: FiltreLlistat, params: unknown[]): string {
  const { operador, valor } = filtre
  switch (operador) {
    case 'es_buit':
      return `${expr} IS NULL`
    case 'no_es_buit':
      return `${expr} IS NOT NULL`
    case 'igual':
      params.push(valor)
      return `${expr} = $${params.length}`
    case 'diferent':
      params.push(valor)
      return `${expr} <> $${params.length}`
    case 'conte':
      params.push(`%${String(valor)}%`)
      return `${expr}::text ILIKE $${params.length}`
    case 'mes_gran':
      params.push(valor)
      return `${expr} > $${params.length}`
    case 'mes_petit':
      params.push(valor)
      return `${expr} < $${params.length}`
    case 'entre': {
      const [v1, v2] = valor as (string | number)[]
      params.push(v1)
      const p1 = params.length
      params.push(v2)
      const p2 = params.length
      return `${expr} BETWEEN $${p1} AND $${p2}`
    }
    case 'es_un_de': {
      const vals = valor as (string | number)[]
      const marcadors = vals.map((v) => {
        params.push(v)
        return `$${params.length}`
      })
      return `${expr} IN (${marcadors.join(', ')})`
    }
    default:
      throw new DefinicioInvalidaError(`Operador de filtre desconegut: ${operador}`)
  }
}

type OpcionsExecucio = { pagina?: number; midaPagina: number }

/**
 * Construeix i executa la consulta d'un llistat (previsualització o
 * exportació — mateix executor per als dos casos, vegeu
 * `MIDA_EXPORT_MAX`).
 *
 * @remarks Seguretat: cada clau de `definicio.columnes`/`filtres`/`ordre`
 * es valida contra `CATALEG_SQL[origen]` abans de tocar cap SQL — un
 * camp desconegut llança `DefinicioInvalidaError` (la ruta la
 * converteix en 400). Mai s'interpola directament cap valor ni nom de
 * columna vingut del client.
 * @remarks Multitenancy: aïllat via queryTenant/search_path, com la
 * resta de l'aplicació.
 */
export async function executarLlistat(
  ctx: TenantContext,
  definicio: DefinicioLlistat,
  opcions: OpcionsExecucio
): Promise<ResultatLlistat> {
  const origen = validarOrigen(definicio.origen, ctx.rol)
  if (definicio.columnes.length === 0) {
    throw new DefinicioInvalidaError('Cal seleccionar almenys una columna')
  }

  const joinsNecessaris = new Set<string>()
  const columnesSql = definicio.columnes.map((clau) => {
    const camp = campSql(origen, clau)
    ;(camp.joins ?? []).forEach((j) => joinsNecessaris.add(j))
    return `${camp.expr} AS "${clau}"`
  })

  const params: unknown[] = []
  const condicions: string[] = []
  for (const filtre of definicio.filtres) {
    if (!esFiltrable(origen, filtre.camp)) {
      throw new DefinicioInvalidaError(`El camp ${filtre.camp} no és filtrable`)
    }
    const camp = campSql(origen, filtre.camp)
    ;(camp.joins ?? []).forEach((j) => joinsNecessaris.add(j))
    condicions.push(condicioFiltre(camp.expr, filtre, params))
  }

  let columnaOrdre = CATALEG_SQL[origen].ordreDefecte
  let direccioOrdre: 'ASC' | 'DESC' = 'ASC'
  if (definicio.ordre) {
    const camp = campSql(origen, definicio.ordre.camp)
    ;(camp.joins ?? []).forEach((j) => joinsNecessaris.add(j))
    columnaOrdre = camp.expr
    direccioOrdre = definicio.ordre.direccio === 'desc' ? 'DESC' : 'ASC'
  }

  const joinsExpandits = expandirJoins(origen, joinsNecessaris)
  const from = clausularFrom(origen, joinsExpandits)
  const where = condicions.length > 0 ? `WHERE ${condicions.join(' AND ')}` : ''
  const ordreDefecteExpr = CATALEG_SQL[origen].ordreDefecte

  const midaPagina = Math.min(opcions.midaPagina, opcions.pagina ? MIDA_PAGINA_MAX_LLISTATS : MIDA_EXPORT_MAX)
  const offset = opcions.pagina ? (opcions.pagina - 1) * midaPagina : 0

  const [totalRows, items] = await Promise.all([
    queryTenant<{ total: string }>(ctx, `SELECT COUNT(*)::text AS total\n${from}\n${where}`, params),
    queryTenant<Record<string, string | number | boolean | null>>(
      ctx,
      `SELECT ${columnesSql.join(', ')}\n${from}\n${where}\nORDER BY ${columnaOrdre} ${direccioOrdre} NULLS LAST, ${ordreDefecteExpr} ASC\nLIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, midaPagina, offset]
    ),
  ])

  return { files: items, total: Number(totalRows[0]?.total ?? 0) }
}

export function esErrorDefinicioInvalida(error: unknown): error is DefinicioInvalidaError {
  return error instanceof DefinicioInvalidaError
}

// ----------------------------------------------------------------
// CRUD de llistats desats (public.users JOIN per al nom de qui l'ha creat)
// ----------------------------------------------------------------

const CAMPS_LLISTAT_DESAT = `
  ld.id, ld.nom, ld.descripcio, ld.origen,
  ld.columnes, ld.filtres, ld.ordre,
  usr.nom AS "creatPerNom",
  ld.creat_el AS "creatEl",
  ld.actualitzat_el AS "actualitzatEl"
`

export async function llistarLlistatsDesats(ctx: TenantContext): Promise<LlistatResum[]> {
  return queryTenant<LlistatResum>(
    ctx,
    `SELECT ld.id, ld.nom, ld.descripcio, ld.origen, usr.nom AS "creatPerNom",
       ld.creat_el AS "creatEl", ld.actualitzat_el AS "actualitzatEl"
     FROM llistats_desats ld
     LEFT JOIN public.users usr ON usr.id = ld.creat_per
     ORDER BY ld.actualitzat_el DESC`
  )
}

export async function obtenirLlistat(ctx: TenantContext, id: number): Promise<LlistatDesat | null> {
  const rows = await queryTenant<LlistatDesat>(
    ctx,
    `SELECT ${CAMPS_LLISTAT_DESAT} FROM llistats_desats ld
     LEFT JOIN public.users usr ON usr.id = ld.creat_per
     WHERE ld.id = $1`,
    [id]
  )
  return rows[0] ?? null
}

export async function crearLlistat(
  ctx: TenantContext,
  input: CrearLlistatInput
): Promise<{ id: number }> {
  validarOrigen(input.origen, ctx.rol)
  const rows = await queryTenant<{ id: number }>(
    ctx,
    `INSERT INTO llistats_desats (nom, descripcio, origen, columnes, filtres, ordre, creat_per)
     VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7)
     RETURNING id`,
    [
      input.nom,
      input.descripcio ?? null,
      input.origen,
      JSON.stringify(input.columnes),
      JSON.stringify(input.filtres),
      input.ordre ? JSON.stringify(input.ordre) : null,
      ctx.userId,
    ]
  )
  return rows[0]
}

export async function actualitzarLlistat(
  ctx: TenantContext,
  id: number,
  input: CrearLlistatInput
): Promise<void> {
  validarOrigen(input.origen, ctx.rol)
  await queryTenant(
    ctx,
    `UPDATE llistats_desats
     SET nom = $1, descripcio = $2, origen = $3, columnes = $4::jsonb, filtres = $5::jsonb, ordre = $6::jsonb
     WHERE id = $7`,
    [
      input.nom,
      input.descripcio ?? null,
      input.origen,
      JSON.stringify(input.columnes),
      JSON.stringify(input.filtres),
      input.ordre ? JSON.stringify(input.ordre) : null,
      id,
    ]
  )
}

export async function eliminarLlistat(ctx: TenantContext, id: number): Promise<void> {
  await queryTenant(ctx, `DELETE FROM llistats_desats WHERE id = $1`, [id])
}
