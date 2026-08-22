import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarUbicacio, eliminarUbicacio } from '@/lib/db/queries/infraestructura'
import { actualitzarUbicacioSchema } from '@/lib/validators/infraestructura'

/**
 * PATCH /api/infraestructura/[id]
 *
 * Actualitza el nom o codi de pastura extensiu d'una ubicació existent.
 *
 * @param request - Body: { nom, codiPasturaExtensiu? }
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a actualitzarUbicacio
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarUbicacioSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await actualitzarUbicacio(ctx, Number(id), {
      nom: parsed.data.nom,
      codiPasturaExtensiu: parsed.data.codiPasturaExtensiu || undefined,
    })

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/infraestructura/[id]
 *
 * Elimina una ubicació (granja), sempre que no tingui cap zona al
 * seu interior.
 *
 * @returns JSON { ok: true }, o error 401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a eliminarUbicacio
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarUbicacio(ctx, Number(id))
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
      accio: 'ELIMINAR_UBICACIO',
      taulaAfectada: 'ubicacions',
      registreId: Number(id),
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
