import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { eliminarRacaCustom } from '@/lib/db/queries/configuracio'

/**
 * DELETE /api/configuracio/races/[id]
 *
 * Elimina una raça personalitzada del catàleg. Les races globals
 * (es_global=TRUE) queden protegides a nivell de query — aquesta
 * crida no elimina res si l'id correspon a una raça global.
 *
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a eliminarRacaCustom, aïllada via
 * queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin'] },
  async (_request, ctx, { id }) => {
    await eliminarRacaCustom(ctx, Number(id))
    return NextResponse.json({ ok: true })
  }
)
