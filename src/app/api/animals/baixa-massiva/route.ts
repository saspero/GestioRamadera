import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { respostaErrorSortida, respostaJaHaSortit, respostaSiBloquejats } from '@/lib/api/sortides'
import { registrarBaixaMassiva } from '@/lib/db/queries/baixes'
import { registrarBaixaMassivaSchema } from '@/lib/validators/baixes'

/**
 * POST /api/animals/baixa-massiva
 *
 * Registra la venda d'un o més animals alhora (per exemple un lot
 * sencer a escorxador el mateix dia), amb pes propi per
 * animal i la resta de camps de la venda compartits.
 *
 * @param request - Body: RegistrarBaixaMassivaInput
 * @returns JSON { ok: true, nombreDonatsBaixa }, o error 400/401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari, igual que la resta
 * de sortides.
 * @remarks Validació prèvia: si QUALSEVOL animal seleccionat té un
 * bloqueig comercial actiu per període de supressió, es rebutja tot
 * el lot amb 409 (no només l'animal afectat) — coherent amb la
 * transacció única de registrarBaixaMassiva, que tampoc permet
 * estats intermedis.
 * @remarks Multitenancy: delega a registrarBaixaMassiva
 * (src/lib/db/queries/baixes.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = registrarBaixaMassivaSchema.safeParse(body)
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
    resultat = await registrarBaixaMassiva(ctx, parsed.data)
  } catch (err) {
    return respostaErrorSortida(err)
  }
  if (resultat.nombreDonatsBaixa === 0) return respostaJaHaSortit()

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'BAIXA_VENDA_MASSIVA',
    taulaAfectada: 'baixes',
    dadesJson: parsed.data,
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json({ ok: true, ...resultat })
})
