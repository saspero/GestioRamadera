import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getAnimalsDelLot } from '@/lib/db/queries/lots'

/**
 * GET /api/lots/[id]/animals
 *
 * Retorna els animals actius d'un lot concret, per al detall
 * expandible de la pantalla de Lots.
 *
 * @returns JSON { animals: AnimalDelLot[] }, o 401
 *
 * @remarks Control d'accés: lectura oberta als 3 rols.
 * @remarks Multitenancy: delega a getAnimalsDelLot
 * (src/lib/db/queries/lots.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext<{ id: string }>({}, async (_request, ctx, { id }) => {
  const animals = await getAnimalsDelLot(ctx, Number(id))
  return NextResponse.json({ animals })
})
