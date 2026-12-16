import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { respostaErrorSortida, respostaJaHaSortit } from '@/lib/api/sortides'
import { registrarMort } from '@/lib/db/queries/baixes'
import { baixaMortSchema } from '@/lib/validators/baixes'

/**
 * POST /api/animals/[id]/baixa
 *
 * Registra la sortida per mort d'un animal
 * (docs/07_modul_arxiu_historic.md, secció 4).
 *
 * @param request - Body: BaixaMortInput
 * @returns JSON { ok: true }, o error 400/401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Des de desembre 2026 només accepta morts: les vendes i els
 * "Abarrar" van per `baixa-massiva` i `abarrar-massiva`, també quan és
 * un sol animal. Una mort no comprova els bloquejos de supressió.
 * @remarks Multitenancy: delega a registrarMort
 * (src/lib/db/queries/baixes.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const animalId = Number(id)

    const parsed = baixaMortSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      if (!(await registrarMort(ctx, animalId, parsed.data))) return respostaJaHaSortit()
    } catch (err) {
      return respostaErrorSortida(err)
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'BAIXA_MORT',
      taulaAfectada: 'baixes',
      registreId: animalId,
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
