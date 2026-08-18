import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
import {
  getAnimalsActius,
  cercarPerDib,
  crearAnimalIndividual,
  getAnimalsActiusPaginat,
  type AnimalsOrdreCol,
} from '@/lib/db/queries/animals'
import { crearAnimalSchema } from '@/lib/validators/animals'

const COLUMNES_ORDRE_VALIDES: AnimalsOrdreCol[] = [
  'dib', 'nomRaca', 'nomZona', 'nomLot', 'estatSalut', 'edatDies',
]
const MIDA_PAGINA_MAX = 100

/**
 * GET /api/animals
 *
 * Retorna el llistat d'animals actius, amb tots els ids d'ubicació
 * (granja, zona, lot) per al filtratge en cascada al client. Si es
 * passa el paràmetre de consulta `cerca`, filtra per coincidència
 * parcial del DIB.
 *
 * @param request - Petició entrant; el middleware ja hi ha afegit les
 * capçaleres x-user-id, x-tenant-schema i x-user-rol a partir del JWT.
 * Paràmetre opcional `?cerca=` a la query string.
 * @returns JSON { animals: AnimalActiu[] }, o 401 si no hi ha context
 * de tenant vàlid
 *
 * @remarks Control d'accés: lectura oberta als 3 rols.
 * @remarks Multitenancy: delega a getAnimalsActius/cercarPerDib/
 * getAnimalsActiusPaginat (src/lib/db/queries/animals.ts), aïllades
 * via queryTenant/search_path.
 * @remarks Paginació real (agost 2026): si es passa `?pagina=`, es
 * delega a getAnimalsActiusPaginat, amb filtres Granja/Zona/Cort/Lot,
 * ordenació i LIMIT/OFFSET resolts al backend — usat per la taula
 * principal d'Animals (TaulaAnimals.tsx). Sense `?pagina=`, es manté
 * el comportament anterior (llistat complet o cerca amb LIMIT 50)
 * intacte per als altres consumidors d'aquest endpoint que necessiten
 * el roster complet (Moviment Animals, Omplir Cort, selector d'animal
 * a Costos) — documentat com a `?pagina=` opcional per no trencar-los.
 */
export async function GET(request: NextRequest) {
  const ctx: TenantContext = {
    userId: Number(request.headers.get('x-user-id')),
    tenantSchema: request.headers.get('x-tenant-schema') ?? '',
    rol: request.headers.get('x-user-rol') as Rol,
  }

  if (!ctx.tenantSchema) {
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }

  try {
    const params = request.nextUrl.searchParams
    const cerca = params.get('cerca')?.trim() || undefined

    const paginaParam = params.get('pagina')
    if (paginaParam === null) {
      const animals = cerca ? await cercarPerDib(ctx, cerca) : await getAnimalsActius(ctx)
      return NextResponse.json({ animals })
    }

    const pagina = Math.max(1, Number(paginaParam) || 1)
    const midaPagina = Math.min(MIDA_PAGINA_MAX, Math.max(1, Number(params.get('midaPagina')) || 25))
    const ordreColParam = params.get('ordreCol')
    const ordreCol = COLUMNES_ORDRE_VALIDES.includes(ordreColParam as AnimalsOrdreCol)
      ? (ordreColParam as AnimalsOrdreCol)
      : undefined
    const ordreDir = params.get('ordreDir') === 'desc' ? 'desc' : 'asc'
    const numOrUndefined = (v: string | null) => (v ? Number(v) : undefined)

    const { items, total } = await getAnimalsActiusPaginat(ctx, {
      cerca,
      ubicacioId: numOrUndefined(params.get('ubicacioId')),
      zonaId: numOrUndefined(params.get('zonaId')),
      cortId: numOrUndefined(params.get('cortId')),
      lotId: numOrUndefined(params.get('lotId')),
      enSupressio: params.get('enSupressio') === 'true',
      ordreCol,
      ordreDir,
      pagina,
      midaPagina,
    })

    return NextResponse.json({ animals: items, total, pagina, midaPagina })
  } catch (error) {
    console.error('[GET /api/animals]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}

/**
 * POST /api/animals
 *
 * Dona d'alta un animal individual amb la seva distribució inicial.
 *
 * @param request - Body: CrearAnimalInput
 * @returns JSON { id: number }, o error 400/401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a crearAnimalIndividual, aïllada via
 * queryTenant/search_path.
 */
export async function POST(request: NextRequest) {
  const ctx: TenantContext = {
    userId: Number(request.headers.get('x-user-id')),
    tenantSchema: request.headers.get('x-tenant-schema') ?? '',
    rol: request.headers.get('x-user-rol') as Rol,
  }
  const tenantId = Number(request.headers.get('x-tenant-id'))

  if (!ctx.tenantSchema) {
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Veterinari') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const parsed = crearAnimalSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { dib, racaId, dataNaixement, sexe, lotId, cortId, zonaId } = parsed.data

    let resultat
    try {
      resultat = await crearAnimalIndividual(ctx, {
        dib,
        racaId,
        dataNaixement: dataNaixement || undefined,
        sexe: (sexe || undefined) as 'Mascle' | 'Femella' | undefined,
        lotId,
        cortId,
        zonaId,
      })
    } catch (dbError) {
      const isDuplicat =
        dbError instanceof Error && dbError.message.includes('duplicate key')
      if (isDuplicat) {
        return NextResponse.json(
          { error: 'Aquest DIB ja existeix a la base de dades' },
          { status: 409 }
        )
      }
      throw dbError
    }

    await auditLog({
      tenantId,
      userId: ctx.userId,
      accio: 'ALTA_INDIVIDUAL',
      taulaAfectada: 'animals',
      registreId: resultat.id,
      dadesJson: { dib },
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json(resultat, { status: 201 })
  } catch (error) {
    console.error('[POST /api/animals]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
