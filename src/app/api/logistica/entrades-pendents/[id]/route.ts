import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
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
 * @param context - Paràmetres de ruta amb l'id de l'entrada
 * @returns JSON { ok: true }, o error 400/401/403/404/500
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a completarPreuEntrada
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx: TenantContext = {
    userId: Number(request.headers.get('x-user-id')),
    tenantSchema: request.headers.get('x-tenant-schema') ?? '',
    rol: request.headers.get('x-user-rol') as Rol,
  }
  const tenantId = Number(request.headers.get('x-tenant-id'))

  if (!ctx.tenantSchema) {
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Treballador') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const { id } = await context.params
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
      tenantId,
      userId: ctx.userId,
      accio: 'COMPLETAR_PREU_ENTRADA',
      taulaAfectada: 'entrades_estoc',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[PATCH /api/logistica/entrades-pendents/[id]]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
