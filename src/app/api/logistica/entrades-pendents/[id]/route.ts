import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { completarPreuEntrada } from '@/lib/db/queries/logistica'
import { completarPreuEntradaSchema } from '@/lib/validators/logistica'

/**
 * PATCH /api/logistica/entrades-pendents/[id]
 *
 * Completa el preu d'una entrada d'estoc pendent — recalcula el preu
 * mitjà ponderat de la sitja/magatzem i repercuteix el cost als
 * consums ja registrats des de la data d'aquella entrada.
 *
 * @param request - Body: { preuTotal }
 * @returns JSON { ok: true }, o error 400/401/403/404/500
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a completarPreuEntrada
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = completarPreuEntradaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      await completarPreuEntrada(ctx, Number(id), parsed.data.preuTotal)
    } catch (dbError) {
      const missatge = dbError instanceof Error ? dbError.message : 'Error intern del servidor'
      return NextResponse.json({ error: missatge }, { status: 404 })
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'COMPLETAR_PREU_ENTRADA',
      taulaAfectada: 'entrades_estoc',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
