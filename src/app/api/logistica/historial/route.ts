import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { getHistorialConsumsPaginat } from '@/lib/db/queries/logistica'

const MIDA_PAGINA_MAX = 100

/**
 * GET /api/logistica/historial
 *
 * Retorna l'historial de consums (pinso i farratge/palla) dins d'un
 * rang de dates, paginat, per a la pantalla d'Historial del mòdul
 * Magatzems.
 *
 * @param request - Petició entrant. Query params: dataInici, dataFi
 * (AAAA-MM-DD, tots dos obligatoris), `tipusOrigen` ('sitja' |
 * 'magatzem', opcional), `cerca` (opcional), `pagina`/`midaPagina`
 * (opcionals, per defecte 1/25)
 * @returns JSON { historial, total, pagina, midaPagina }, o 400/401/403
 *
 * @remarks Control d'accés: Admin i Treballador. Veterinari sense
 * accés (docs/09_modul_logistica_farratges.md, secció 1).
 * @remarks Paginació real (agost 2026): delega a
 * getHistorialConsumsPaginat (src/lib/db/queries/logistica.ts) amb
 * LIMIT/OFFSET al backend — el filtre per tipus d'origen i la cerca
 * de text, que abans es resolien al client, ara també viatgen com a
 * paràmetres perquè la paginació sigui correcta sota qualsevol filtre.
 * @remarks Multitenancy: aïllada via queryTenant/search_path.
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
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Treballador') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const dataInici = searchParams.get('dataInici')
  const dataFi = searchParams.get('dataFi')
  if (!dataInici || !dataFi) {
    return NextResponse.json({ error: 'Cal indicar dataInici i dataFi' }, { status: 400 })
  }

  const tipusOrigenParam = searchParams.get('tipusOrigen')
  const tipusOrigen =
    tipusOrigenParam === 'sitja' || tipusOrigenParam === 'magatzem' ? tipusOrigenParam : undefined
  const cerca = searchParams.get('cerca')?.trim() || undefined
  const pagina = Math.max(1, Number(searchParams.get('pagina')) || 1)
  const midaPagina = Math.min(
    MIDA_PAGINA_MAX,
    Math.max(1, Number(searchParams.get('midaPagina')) || 25)
  )

  try {
    const { items, total } = await getHistorialConsumsPaginat(ctx, {
      dataInici,
      dataFi,
      tipusOrigen,
      cerca,
      pagina,
      midaPagina,
    })
    return NextResponse.json({ historial: items, total, pagina, midaPagina })
  } catch (error) {
    console.error('[GET /api/logistica/historial]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
