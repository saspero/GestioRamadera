import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getCatalegsConsum } from '@/lib/db/queries/logistica'

/**
 * GET /api/logistica/catalegs
 *
 * Retorna els orígens (magatzems/sitges ACTIUS) i destins (zones)
 * per al formulari de Consums Massius.
 *
 * @param request - Petició entrant
 * @returns JSON CatalegsConsum, o 401/403
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a getCatalegsConsum
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const catalegs = await getCatalegsConsum(ctx)
  return NextResponse.json(catalegs)
})
