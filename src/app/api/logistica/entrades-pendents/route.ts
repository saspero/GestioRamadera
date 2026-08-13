import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { getEntradesPendents } from '@/lib/db/queries/logistica'

/**
 * GET /api/logistica/entrades-pendents
 *
 * Retorna les entrades d'estoc registrades sense preu, per mostrar-les
 * a la pestanya Historial amb un botó "Completar preu".
 *
 * @remarks Control d'accés: Admin i Treballador (mateix criteri que
 * la resta del mòdul Magatzems).
 * @remarks Multitenancy: delega a getEntradesPendents, aïllada via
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
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Treballador') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const entrades = await getEntradesPendents(ctx)
    return NextResponse.json({ entrades })
  } catch (error) {
    console.error('[GET /api/logistica/entrades-pendents]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
