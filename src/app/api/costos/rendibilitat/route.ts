import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getRendibilitatLots } from '@/lib/db/queries/costos'

/**
 * GET /api/costos/rendibilitat
 *
 * Rendibilitat de tots els lots amb almenys una sortida registrada:
 * cost total acumulat (tota la vida del lot) vs. ingressos de les
 * seves sortides (Venda/Abarrar/Mort).
 *
 * @returns JSON { lots: RendibilitatLot[] }, o 401/403
 *
 * @remarks Sense filtre de dates — a diferència de /resum i
 * /comparativa, aquí l'objectiu és el resultat complet del lot.
 * @remarks Control d'accés: Admin i Veterinari, mateix criteri que la
 * resta d'endpoints de Costos.
 * @remarks Multitenancy: delega a getRendibilitatLots, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (_request, ctx) => {
  const lots = await getRendibilitatLots(ctx)
  return NextResponse.json({ lots })
})
