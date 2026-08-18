import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarTipusPinso, eliminarTipusPinso } from '@/lib/db/queries/logistica'
import { actualitzarTipusPinsoSchema } from '@/lib/validators/logistica'

/**
 * PATCH /api/logistica/tipus-pinso/[id]
 *
 * Actualitza un tipus de pinso existent, substituint completament
 * la seva llista de components.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a actualitzarTipusPinso, aïllada via
 * queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarTipusPinsoSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      await actualitzarTipusPinso(ctx, Number(id), parsed.data)
    } catch (dbError) {
      const esDuplicat =
        dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json(
          { error: 'Aquest codi de pinso ja existeix' },
          { status: 409 }
        )
      }
      throw dbError
    }

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/logistica/tipus-pinso/[id]
 *
 * Elimina un tipus de pinso del catàleg.
 *
 * @remarks Si alguna sitja té aquest tipus assignat, la BD rebutja
 * l'eliminació per FK (ON DELETE RESTRICT) — es tradueix a un 409
 * amb missatge clar.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a eliminarTipusPinso, aïllada via
 * queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarTipusPinso(ctx, Number(id))
    } catch (dbError) {
      const esViolacioFk =
        dbError instanceof Error &&
        (dbError.message.includes('foreign key') || dbError.message.includes('violates'))
      if (esViolacioFk) {
        return NextResponse.json(
          { error: 'No es pot eliminar: hi ha sitges amb aquest tipus de pinso assignat' },
          { status: 409 }
        )
      }
      throw dbError
    }
    return NextResponse.json({ ok: true })
  }
)
