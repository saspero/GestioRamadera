import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { registrarConsum } from '@/lib/db/queries/logistica'
import { registrarConsumSchema } from '@/lib/validators/logistica'

/**
 * POST /api/logistica/consum
 *
 * Registra un consum massiu, escrivint a la taula corresponent
 * segons el tipus d'origen (consums_pinso_nau per a sitges,
 * moviments_farratge per a magatzems de farratge).
 *
 * @param request - Body: RegistrarConsumInput
 * @returns JSON { estocResultant: number, alertaGenerada: boolean }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Validació addicional: si l'origen és una sitja, `unitat`
 * ha de ser 'kg' — les sitges no admeten Tones ni Unitats (bales),
 * a diferència dels magatzems de farratge.
 * @remarks Multitenancy: delega a registrarConsum
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = registrarConsumSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    if (parsed.data.origenTipus === 'sitja' && parsed.data.unitat !== 'kg') {
      return NextResponse.json(
        { error: 'Les sitges només admeten consums en kg' },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await registrarConsum(ctx, parsed.data)
    } catch (dbError) {
      const missatge =
        dbError instanceof Error ? dbError.message : 'Error en registrar el consum'
      return NextResponse.json({ error: missatge }, { status: 400 })
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'REGISTRAR_CONSUM',
      taulaAfectada: parsed.data.origenTipus === 'sitja' ? 'consums_pinso_nau' : 'moviments_farratge',
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat)
  }
)
