import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarTipusLlet, eliminarTipusLlet } from '@/lib/db/queries/logistica'
import { actualitzarTipusLletSchema } from '@/lib/validators/logistica'

/**
 * PATCH /api/logistica/tipus-llet/[id]
 *
 * Actualitza un tipus de llet existent, substituint completament la
 * seva llista de components.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a actualitzarTipusLlet, aïllada via
 * queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarTipusLletSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      await actualitzarTipusLlet(ctx, Number(id), parsed.data)
    } catch (dbError) {
      const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json({ error: 'Aquest codi de tipus de llet ja existeix' }, { status: 409 })
      }
      throw dbError
    }

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/logistica/tipus-llet/[id]
 *
 * Elimina un tipus de llet del catàleg.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a eliminarTipusLlet, aïllada via
 * queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx, { id }) => {
    await eliminarTipusLlet(ctx, Number(id))
    return NextResponse.json({ ok: true })
  }
)
