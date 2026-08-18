import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getFitxaArxiu } from '@/lib/db/queries/arxiu'

/**
 * GET /api/arxiu/[id]
 *
 * Retorna la fitxa completa d'un animal de l'arxiu.
 *
 * @remarks Control d'accés: Admin i Veterinari (lectura).
 * @remarks Multitenancy: delega a getFitxaArxiu, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (_request, ctx, { id }) => {
    const fitxa = await getFitxaArxiu(ctx, Number(id))
    if (!fitxa) {
      return NextResponse.json({ error: 'Animal no trobat a l\'arxiu' }, { status: 404 })
    }
    return NextResponse.json(fitxa)
  }
)
