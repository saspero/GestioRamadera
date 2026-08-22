import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getLotsAmbRecompte, crearLot } from '@/lib/db/queries/lots'
import { crearLotSchema } from '@/lib/validators/lots'

/**
 * GET /api/lots
 *
 * Retorna tots els lots amb el recompte d'animals actius que contenen.
 *
 * @param request - Petició entrant; el middleware ja hi ha afegit les
 * capçaleres x-user-id, x-tenant-schema i x-user-rol a partir del JWT
 * @returns JSON { lots: LotResum[] }, o 401
 *
 * @remarks Control d'accés: lectura oberta als 3 rols (docs/14_modul_lots.md).
 * @remarks Multitenancy: delega a getLotsAmbRecompte
 * (src/lib/db/queries/lots.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext({}, async (_request, ctx) => {
  const lots = await getLotsAmbRecompte(ctx)
  return NextResponse.json({ lots })
})

/**
 * POST /api/lots
 *
 * Crea un nou lot.
 *
 * @param request - Body: { nomLot }
 * @returns JSON { id: number }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a crearLot
 * (src/lib/db/queries/lots.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = crearLotSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const resultat = await crearLot(ctx, parsed.data.nomLot)

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'CREAR_LOT',
    taulaAfectada: 'lots',
    registreId: resultat.id,
    dadesJson: { nomLot: parsed.data.nomLot },
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json(resultat, { status: 201 })
})
