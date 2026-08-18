import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarMagatzem, eliminarMagatzem } from '@/lib/db/queries/logistica'
import { actualitzarMagatzemSchema } from '@/lib/validators/logistica'

/**
 * PATCH /api/logistica/magatzems/[id]
 *
 * Actualitza un magatzem existent (la granja no es pot canviar).
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a actualitzarMagatzem, aïllada via
 * queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarMagatzemSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      await actualitzarMagatzem(ctx, Number(id), parsed.data)
    } catch (dbError) {
      const esZonaVinculadaInvalida =
        dbError instanceof Error && dbError.message.includes('zona vinculada ha de ser una nau')
      if (esZonaVinculadaInvalida) {
        return NextResponse.json(
          { error: 'La zona vinculada ha de ser una nau d\'animals o una pastura' },
          { status: 422 }
        )
      }
      throw dbError
    }
    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/logistica/magatzems/[id]
 *
 * Elimina un magatzem de farratge.
 *
 * @remarks Si hi ha consums registrats que en depenen, la BD rebutja
 * l'eliminació per FK (ON DELETE RESTRICT) — es tradueix a un 409
 * amb missatge clar.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a eliminarMagatzem, aïllada via
 * queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarMagatzem(ctx, Number(id))
    } catch (dbError) {
      const esViolacioFk =
        dbError instanceof Error &&
        (dbError.message.includes('foreign key') || dbError.message.includes('violates'))
      if (esViolacioFk) {
        return NextResponse.json(
          { error: 'No es pot eliminar: hi ha consums registrats en aquest magatzem' },
          { status: 409 }
        )
      }
      throw dbError
    }
    return NextResponse.json({ ok: true })
  }
)
