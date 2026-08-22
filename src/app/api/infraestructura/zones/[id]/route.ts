import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarZona, eliminarZona } from '@/lib/db/queries/infraestructura'
import { actualitzarZonaSchema } from '@/lib/validators/infraestructura'

/**
 * PATCH /api/infraestructura/zones/[id]
 *
 * Actualitza el nom d'una zona existent. El tipus de zona no es pot
 * canviar un cop creada (veure docs a src/lib/db/queries/infraestructura.ts).
 *
 * @param request - Body: { nom }
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a actualitzarZona
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarZonaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await actualitzarZona(ctx, Number(id), parsed.data.nom)

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/infraestructura/zones/[id]
 *
 * Elimina una zona, sempre que no tingui cap cort al seu interior.
 *
 * @returns JSON { ok: true }, o error 401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a eliminarZona
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarZona(ctx, Number(id))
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
      accio: 'ELIMINAR_ZONA',
      taulaAfectada: 'zones_infraestructura',
      registreId: Number(id),
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
