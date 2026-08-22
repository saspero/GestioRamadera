import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getMedicaments, afegirEntradaMedicament } from '@/lib/db/queries/sanitari'
import { afegirEntradaMedicamentSchema } from '@/lib/validators/sanitari'

/**
 * GET /api/sanitari/medicaments
 *
 * Retorna l'inventari complet de medicaments (entrades d'estoc, amb
 * les dades del catàleg incloses).
 *
 * @remarks Control d'accés: Admin i Veterinari (lectura+escriptura),
 * Treballador només lectura.
 * @remarks Multitenancy: delega a getMedicaments, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({}, async (_request, ctx) => {
  const medicaments = await getMedicaments(ctx)
  return NextResponse.json({ medicaments })
})

/**
 * POST /api/sanitari/medicaments
 *
 * Afegeix una entrada d'estoc (compra/lot) d'un medicament ja
 * existent al catàleg.
 *
 * @remarks Substitueix l'antiga semàntica d'aquest endpoint (que
 * creava catàleg+estoc alhora) — des de la migració del catàleg de
 * medicaments, el catàleg es crea per separat (POST
 * /api/sanitari/medicaments-cataleg) i aquest endpoint només
 * requereix `medicamentCatalegId`.
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a afegirEntradaMedicament, aïllada
 * via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = afegirEntradaMedicamentSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const resultat = await afegirEntradaMedicament(ctx, parsed.data)

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'AFEGIR_ENTRADA_MEDICAMENT',
    taulaAfectada: 'medicaments',
    registreId: resultat.id,
    dadesJson: { medicamentCatalegId: parsed.data.medicamentCatalegId, lot: parsed.data.lot },
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json(resultat, { status: 201 })
})
