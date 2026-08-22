import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarDadesAbarrarMassiu } from '@/lib/db/queries/baixes'
import { actualitzarSortidaAbarrarMassivaSchema } from '@/lib/validators/baixes'

/**
 * PATCH /api/animals/abarrar-completar-massiu
 *
 * Completa de cop el pes de sortida (propi de cada animal) i el
 * preu/llindar (compartits) de diverses sortides "Abarrar" pendents
 * alhora — pensat per completar tot un lot amb un preu mitjà en lloc
 * d'animal per animal.
 *
 * @param request - Body: ActualitzarSortidaAbarrarMassivaInput
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari, igual que la resta
 * d'endpoints de sortides/baixa.
 * @remarks Multitenancy: delega a actualitzarDadesAbarrarMassiu
 * (src/lib/db/queries/baixes.ts), aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = actualitzarSortidaAbarrarMassivaSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  await actualitzarDadesAbarrarMassiu(ctx, parsed.data)

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'SORTIDA_ABARRAR_MASSIVA_ACTUALITZADA',
    taulaAfectada: 'baixes',
    dadesJson: parsed.data,
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json({ ok: true })
})
