import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getComparativaLots, getComparativaAnys } from '@/lib/db/queries/costos'
import { comparativaLotsQuerySchema, comparativaAnysQuerySchema } from '@/lib/validators/costos'

/**
 * GET /api/costos/comparativa
 *
 * Comparativa de cost entre lots (?tipus=lots&lotIds=1,2,3&dataInici=&dataFi=)
 * o entre anys per a una dimensió i un element concrets
 * (?tipus=anys&dimensio=&id=&anys=2024,2025,2026).
 *
 * @returns JSON { comparativa: CostComparativaLot[] | CostComparativaAny[] }, o 401/403/400
 *
 * @remarks Control d'accés: Admin i Veterinari (mateix criteri que
 * /api/costos/resum).
 * @remarks Multitenancy: delega a getComparativaLots/getComparativaAnys,
 * aïllades via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const params = request.nextUrl.searchParams
  const tipus = params.get('tipus')

  if (tipus === 'lots') {
    const parsed = comparativaLotsQuerySchema.safeParse({
      tipus: params.get('tipus'),
      lotIds: params.get('lotIds'),
      dataInici: params.get('dataInici'),
      dataFi: params.get('dataFi'),
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Paràmetres incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    const comparativa = await getComparativaLots(ctx, parsed.data)
    return NextResponse.json({ comparativa })
  }

  if (tipus === 'anys') {
    const parsed = comparativaAnysQuerySchema.safeParse({
      tipus: params.get('tipus'),
      dimensio: params.get('dimensio'),
      id: params.get('id'),
      anys: params.get('anys'),
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Paràmetres incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    const comparativa = await getComparativaAnys(ctx, parsed.data)
    return NextResponse.json({ comparativa })
  }

  return NextResponse.json({ error: 'Paràmetre "tipus" ha de ser "lots" o "anys"' }, { status: 400 })
})
