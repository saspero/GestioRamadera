import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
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
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Veterinari') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const { id } = await context.params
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
      tenantId,
      userId: ctx.userId,
      accio: 'ACTUALITZAR_LOT',
      taulaAfectada: 'lots',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json(resultat)
  } catch (error) {
    console.error('[PATCH /api/lots/[id]]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}

/**
 * DELETE /api/lots/[id]
 *
 * Elimina un lot, sempre que no tingui cap animal actiu assignat.
 *
 * @param request - Petició entrant
 * @param context - Paràmetres de ruta amb l'id del lot
 * @returns JSON { ok: true }, o error 401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari (docs/14_modul_lots.md).
 * @remarks Multitenancy: delega a eliminarLot (src/lib/db/queries/lots.ts),
 * aïllada via queryTenant/search_path.
 */
export async function DELETE(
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
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Veterinari') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const { id } = await context.params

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
      tenantId,
      userId: ctx.userId,
      accio: 'ELIMINAR_LOT',
      taulaAfectada: 'lots',
      registreId: Number(id),
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[DELETE /api/lots/[id]]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
