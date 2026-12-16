import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { respostaErrorSortida, respostaJaHaSortit, respostaSiBloquejats } from '@/lib/api/sortides'
import { registrarAbarrarMassiva } from '@/lib/db/queries/baixes'
import { registrarAbarrarMassivaSchema } from '@/lib/validators/baixes'

/**
 * POST /api/animals/abarrar-massiva
 *
 * Registra la sortida "Abarrar" (contracte de pes guanyat) de diversos
 * animals alhora, seleccionats per lot, granja, nau o DIB des de la
 * pestanya Sortides de Moviment Animals.
 *
 * @param request - Body: RegistrarAbarrarMassivaInput
 * @returns JSON { ok: true, nombreDonatsBaixa }, o error 400/401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari, igual que la resta
 * d'endpoints de sortides/baixa.
 * @remarks Validació prèvia: si QUALSEVOL animal seleccionat té un
 * bloqueig comercial o de moviment actiu, es rebutja tot el grup amb
 * 409 — mateix criteri que baixa-massiva (transacció única, sense
 * estats intermedis).
 * @remarks Multitenancy: delega a registrarAbarrarMassiva
 * (src/lib/db/queries/baixes.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = registrarAbarrarMassivaSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const bloquejats = await respostaSiBloquejats(ctx, parsed.data.animals.map((a) => a.animalId))
  if (bloquejats) return bloquejats

  let resultat: { nombreDonatsBaixa: number }
  try {
    resultat = await registrarAbarrarMassiva(ctx, parsed.data)
  } catch (err) {
    return respostaErrorSortida(err)
  }
  if (resultat.nombreDonatsBaixa === 0) return respostaJaHaSortit()

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'SORTIDA_ABARRAR_MASSIVA',
    taulaAfectada: 'baixes',
    dadesJson: parsed.data,
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json({ ok: true, ...resultat })
})
