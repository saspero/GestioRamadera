import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getMedicamentsCataleg, crearMedicamentCataleg } from '@/lib/db/queries/sanitari'
import { crearMedicamentCatalegSchema } from '@/lib/validators/sanitari'

/**
 * GET /api/sanitari/medicaments-cataleg
 *
 * Retorna el catàleg complet de medicaments (dades mestres).
 *
 * @remarks Control d'accés: Admin i Veterinari (lectura+escriptura),
 * Treballador només lectura.
 * @remarks Multitenancy: delega a getMedicamentsCataleg, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({}, async (_request, ctx) => {
  const medicamentsCataleg = await getMedicamentsCataleg(ctx)
  return NextResponse.json({ medicamentsCataleg })
})

/**
 * POST /api/sanitari/medicaments-cataleg
 *
 * Crea un medicament nou al catàleg (només dades mestres, sense
 * cap entrada d'estoc).
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a crearMedicamentCataleg, aïllada
 * via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = crearMedicamentCatalegSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  let resultat
  try {
    resultat = await crearMedicamentCataleg(ctx, {
      ...parsed.data,
      posologiaStandard: parsed.data.posologiaStandard || undefined,
    })
  } catch (dbError) {
    const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
    if (esDuplicat) {
      return NextResponse.json(
        { error: 'Ja existeix un medicament amb aquest nom al catàleg' },
        { status: 409 }
      )
    }
    throw dbError
  }

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'CREAR_MEDICAMENT_CATALEG',
    taulaAfectada: 'medicaments_cataleg',
    registreId: resultat.id,
    dadesJson: { nomMedicament: parsed.data.nomMedicament },
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json(resultat, { status: 201 })
})
