import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarTipusMagatzem, eliminarTipusMagatzem } from '@/lib/db/queries/logistica'
import { actualitzarTipusMagatzemSchema } from '@/lib/validators/logistica'

/**
 * PATCH /api/logistica/tipus-magatzem/[id]
 *
 * Actualitza un tipus de magatzem existent.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a actualitzarTipusMagatzem, aïllada
 * via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarTipusMagatzemSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      await actualitzarTipusMagatzem(ctx, Number(id), parsed.data)
    } catch (dbError) {
      const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json({ error: 'Aquest tipus ja existeix al catàleg' }, { status: 409 })
      }
      throw dbError
    }

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/logistica/tipus-magatzem/[id]
 *
 * Elimina un tipus de magatzem del catàleg.
 *
 * @remarks Si algun magatzem té aquest tipus assignat, la BD rebutja
 * l'eliminació per FK (ON DELETE RESTRICT) — es tradueix a un 409
 * amb missatge clar.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a eliminarTipusMagatzem, aïllada via
 * queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarTipusMagatzem(ctx, Number(id))
    } catch (dbError) {
      const esViolacioFk =
        dbError instanceof Error &&
        (dbError.message.includes('foreign key') || dbError.message.includes('violates'))
      if (esViolacioFk) {
        return NextResponse.json(
          { error: 'No es pot eliminar: hi ha magatzems amb aquest tipus assignat' },
          { status: 409 }
        )
      }
      throw dbError
    }
    return NextResponse.json({ ok: true })
  }
)
