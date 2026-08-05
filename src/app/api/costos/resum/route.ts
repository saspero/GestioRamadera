import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { getResumCostos } from '@/lib/db/queries/costos'
import { resumCostosQuerySchema } from '@/lib/validators/costos'

/**
 * GET /api/costos/resum
 *
 * Resum de cost (sanitari + alimentació) per a una dimensió
 * (animal/lot/cort/granja), un element i un període concrets.
 *
 * @param request - Query params: ?dimensio=&id=&dataInici=&dataFi=
 * @returns JSON { resum: ResumCostos }, o 401/403/400
 *
 * @remarks Control d'accés: Admin i Veterinari — informació econòmica,
 * mateix criteri que `preu_compra` a Sanitari (Treballador no hi té
 * accés).
 * @remarks Multitenancy: delega a getResumCostos, aïllada via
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
    const params = request.nextUrl.searchParams
    const parsed = resumCostosQuerySchema.safeParse({
      dimensio: params.get('dimensio'),
      id: params.get('id'),
      dataInici: params.get('dataInici'),
      dataFi: params.get('dataFi'),
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Paràmetres incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const resum = await getResumCostos(ctx, parsed.data)
    return NextResponse.json({ resum })
  } catch (error) {
    console.error('[GET /api/costos/resum]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
