import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { getDesglossAlimentacio } from '@/lib/db/queries/costos'
import { resumCostosQuerySchema } from '@/lib/validators/costos'

/**
 * GET /api/costos/desglossament-alimentacio
 *
 * Desglossament del cost d'alimentació (que a `/api/costos/resum` es
 * retorna com un únic número) per cobert i font (Pinso/Farratge), per
 * a una dimensió, un element i un període concrets.
 *
 * @param request - Query params: ?dimensio=&id=&dataInici=&dataFi= (mateixos que /resum)
 * @returns JSON { desglossament: DesglossAlimentacioZona[] }, o 401/403/400
 *
 * @remarks Endpoint separat de `/resum` (no un camp addicional a
 * `ResumCostos`) perquè només es calcula quan l'usuari desplega la
 * targeta "Cost alimentació" — evita fer-ho a cada consulta del Resum.
 * @remarks Control d'accés: Admin i Veterinari, mateix criteri que
 * `/api/costos/resum`.
 * @remarks Multitenancy: delega a getDesglossAlimentacio, aïllada via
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

    const desglossament = await getDesglossAlimentacio(ctx, parsed.data)
    return NextResponse.json({ desglossament })
  } catch (error) {
    console.error('[GET /api/costos/desglossament-alimentacio]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
