import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { moureAnimalsDeLot } from '@/lib/db/queries/lots'
import { moureAnimalsSchema } from '@/lib/validators/lots'

/**
 * POST /api/lots/moure
 *
 * Mou un o més animals a un altre lot, opcionalment canviant també
 * la cort de destí. Endpoint compartit: cridat tant des de la
 * pantalla de Lots (moure animals des del detall d'un lot) com des
 * de la pantalla d'Animals (selecció múltiple a la taula).
 *
 * @param request - Body: { animalIds, lotDestiId, cortDestiId? }
 * @returns JSON { nombreMoguts: number }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari (docs/14_modul_lots.md
 * i docs/08_modul_llistat_actius.md, secció 3).
 * @remarks Multitenancy: delega a moureAnimalsDeLot
 * (src/lib/db/queries/lots.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = moureAnimalsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const resultat = await moureAnimalsDeLot(ctx, parsed.data)

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'MOURE_ANIMALS_LOT',
    taulaAfectada: 'distribucio_animals',
    dadesJson: parsed.data,
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json(resultat)
})
