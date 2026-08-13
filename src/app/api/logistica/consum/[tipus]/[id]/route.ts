import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
import { actualitzarConsum, eliminarConsum } from '@/lib/db/queries/logistica'
import { actualitzarConsumSchema } from '@/lib/validators/logistica'

function parseTipus(tipus: string): 'sitja' | 'magatzem' | null {
  return tipus === 'sitja' || tipus === 'magatzem' ? tipus : null
}

/**
 * PATCH /api/logistica/consum/[tipus]/[id]
 *
 * Edita un consum ja registrat (data i quantitat, en cas d'error) —
 * `tipus` a la URL ha de ser 'sitja' (consums_pinso_nau) o 'magatzem'
 * (moviments_farratge).
 *
 * @param request - Body: ActualitzarConsumInput
 * @param context - Paràmetres de ruta: tipus i id
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Treballador, mateix criteri que
 * POST /api/logistica/consum.
 * @remarks Multitenancy: delega a actualitzarConsum
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ tipus: string; id: string }> }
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
    const { tipus: tipusParam, id } = await context.params
    const tipus = parseTipus(tipusParam)
    if (!tipus) {
      return NextResponse.json({ error: 'Tipus no vàlid' }, { status: 400 })
    }

    const body = await request.json()
    const parsed = actualitzarConsumSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    if (tipus === 'sitja' && parsed.data.unitat && parsed.data.unitat !== 'kg') {
      return NextResponse.json(
        { error: 'Les sitges només admeten consums en kg' },
        { status: 400 }
      )
    }

    await actualitzarConsum(ctx, tipus, Number(id), parsed.data)

    await auditLog({
      tenantId,
      userId: ctx.userId,
      accio: 'ACTUALITZAR_CONSUM',
      taulaAfectada: tipus === 'sitja' ? 'consums_pinso_nau' : 'moviments_farratge',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[PATCH /api/logistica/consum/[tipus]/[id]]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}

/**
 * DELETE /api/logistica/consum/[tipus]/[id]
 *
 * Elimina un consum ja registrat, revertint el seu efecte sobre
 * l'estoc de l'origen.
 *
 * @param context - Paràmetres de ruta: tipus i id
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a eliminarConsum
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ tipus: string; id: string }> }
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
    const { tipus: tipusParam, id } = await context.params
    const tipus = parseTipus(tipusParam)
    if (!tipus) {
      return NextResponse.json({ error: 'Tipus no vàlid' }, { status: 400 })
    }

    await eliminarConsum(ctx, tipus, Number(id))

    await auditLog({
      tenantId,
      userId: ctx.userId,
      accio: 'ELIMINAR_CONSUM',
      taulaAfectada: tipus === 'sitja' ? 'consums_pinso_nau' : 'moviments_farratge',
      registreId: Number(id),
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[DELETE /api/logistica/consum/[tipus]/[id]]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
