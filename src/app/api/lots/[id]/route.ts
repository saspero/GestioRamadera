import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { eliminarLot, actualitzarLot } from '@/lib/db/queries/lots'
import { actualitzarLotSchema } from '@/lib/validators/lots'

/**
 * PATCH /api/lots/[id]
 *
 * Edita un lot: nom, i opcionalment pes mitjà (kg) i cost per animal
 * (€), aplicats a tots els animals actius del lot.
 *
 * @param request - Body: { nomLot: string, pesMigKg?: number, preuPerAnimal?: number }
 * @returns JSON { nombreAnimalsActualitzats: number }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari (docs/14_modul_lots.md).
 * @remarks Multitenancy: delega a actualitzarLot (src/lib/db/queries/lots.ts),
 * aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarLotSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const resultat = await actualitzarLot(ctx, Number(id), parsed.data)

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ACTUALITZAR_LOT',
      taulaAfectada: 'lots',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat)
  }
)

/**
 * DELETE /api/lots/[id]
 *
 * Elimina un lot, sempre que no tingui cap animal actiu assignat.
 *
 * @returns JSON { ok: true }, o error 401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari (docs/14_modul_lots.md).
 * @remarks Multitenancy: delega a eliminarLot (src/lib/db/queries/lots.ts),
 * aïllada via queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarLot(ctx, Number(id))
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
      accio: 'ELIMINAR_LOT',
      taulaAfectada: 'lots',
      registreId: Number(id),
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
