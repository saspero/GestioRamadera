import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { getHistorialConsums } from '@/lib/db/queries/logistica'

/**
 * GET /api/logistica/historial
 *
 * Retorna l'historial de consums (pinso i farratge/palla) dins d'un
 * rang de dates, per a la pantalla d'Historial del mòdul Magatzems.
 *
 * @param request - Petició entrant. Query params: dataInici, dataFi (AAAA-MM-DD, tots dos obligatoris)
 * @returns JSON { historial: ConsumHistorial[] }, o 400/401/403
 *
 * @remarks Control d'accés: Admin i Treballador. Veterinari sense
 * accés (docs/09_modul_logistica_farratges.md, secció 1).
 * @remarks Multitenancy: delega a getHistorialConsums
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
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

  try {
    const historial = await getHistorialConsums(ctx, { dataInici, dataFi })
    return NextResponse.json({ historial })
  } catch (error) {
    console.error('[GET /api/logistica/historial]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
