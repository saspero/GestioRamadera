import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { getSortidesAbarrarPendents } from '@/lib/db/queries/baixes'

/**
 * GET /api/animals/sortides-pendents
 *
 * Retorna les sortides "Abarrar" amb el pes de sortida o algun dels
 * preus encara sense informar, per mostrar-les a la pestanya
 * Sortides de Moviment Animals amb un botó "Completar dades".
 *
 * @param request - Petició entrant
 * @returns JSON { sortides: SortidaAbarrarPendent[] }, o 401/403
 *
 * @remarks Control d'accés: Admin i Veterinari, igual que la resta
 * d'endpoints de sortides/baixa.
 * @remarks Multitenancy: delega a getSortidesAbarrarPendents
 * (src/lib/db/queries/baixes.ts), aïllada via queryTenant/search_path.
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
    const sortides = await getSortidesAbarrarPendents(ctx)
    return NextResponse.json({ sortides })
  } catch (error) {
    console.error('[GET /api/animals/sortides-pendents]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
