import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { getRendibilitatLots } from '@/lib/db/queries/costos'

/**
 * GET /api/costos/rendibilitat
 *
 * Rendibilitat de tots els lots amb almenys una sortida registrada:
 * cost total acumulat (tota la vida del lot) vs. ingressos de les
 * seves sortides (Venda/Abarrar/Mort).
 *
 * @param request - Petició entrant, sense query params
 * @returns JSON { lots: RendibilitatLot[] }, o 401/403
 *
 * @remarks Sense filtre de dates — a diferència de /resum i
 * /comparativa, aquí l'objectiu és el resultat complet del lot.
 * @remarks Control d'accés: Admin i Veterinari, mateix criteri que la
 * resta d'endpoints de Costos.
 * @remarks Multitenancy: delega a getRendibilitatLots, aïllada via
 * queryTenant/search_path.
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
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Veterinari') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const lots = await getRendibilitatLots(ctx)
    return NextResponse.json({ lots })
  } catch (error) {
    console.error('[GET /api/costos/rendibilitat]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
