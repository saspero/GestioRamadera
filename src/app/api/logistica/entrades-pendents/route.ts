import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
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
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const entrades = await getEntradesPendents(ctx)
  return NextResponse.json({ entrades })
})
