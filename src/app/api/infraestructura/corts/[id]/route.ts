import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarCort, eliminarCort } from '@/lib/db/queries/infraestructura'
import { actualitzarCortSchema } from '@/lib/validators/infraestructura'

/**
 * PATCH /api/infraestructura/corts/[id]
 *
 * Actualitza el codi o la capacitat màxima d'una cort existent.
 *
 * @param request - Body: { codiCort, capacitatMaxima? }
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a actualitzarCort
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarCortSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await actualitzarCort(ctx, Number(id), parsed.data)

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/infraestructura/corts/[id]
 *
 * Elimina una cort, sempre que no tingui cap animal actiu assignat.
 *
 * @returns JSON { ok: true }, o error 401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a eliminarCort
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarCort(ctx, Number(id))
    } catch (dbError) {
      const missatge = dbError instanceof Error ? dbError.message : ''
      if (missatge.startsWith('No es pot eliminar')) {
        return NextResponse.json({ error: missatge }, { status: 409 })
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ELIMINAR_CORT',
      taulaAfectada: 'corts',
      registreId: Number(id),
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
