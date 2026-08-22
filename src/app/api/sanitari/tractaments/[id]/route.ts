import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarTractament, eliminarTractament } from '@/lib/db/queries/sanitari'
import { actualitzarTractamentSchema, eliminarTractamentSchema } from '@/lib/validators/sanitari'

/**
 * PATCH /api/sanitari/tractaments/[id]
 *
 * Edita un tractament ja aplicat (dosi, data de fi prevista, notes).
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a actualitzarTractament, aïllada via
 * queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarTractamentSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await actualitzarTractament(ctx, Number(id), {
      ...parsed.data,
      dataFiPrevista: parsed.data.dataFiPrevista || undefined,
      notes: parsed.data.notes || undefined,
    })
    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/sanitari/tractaments/[id]
 *
 * Elimina un tractament (DELETE real — decisió confirmada amb
 * l'usuari), després de registrar-ne una còpia al log
 * d'eliminacions amb el motiu.
 *
 * @remarks IMPORTANT: si l'animal encara estava en període de
 * supressió per aquest tractament, el bloqueig comercial s'aixeca a
 * l'instant en eliminar-lo — documentat i confirmat explícitament.
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a eliminarTractament, aïllada via
 * queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = eliminarTractamentSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const eliminat = await eliminarTractament(ctx, Number(id), {
      motiu: parsed.data.motiu,
      motiuAltres: parsed.data.motiuAltres || undefined,
    })

    if (!eliminat) {
      return NextResponse.json({ error: 'Tractament no trobat' }, { status: 404 })
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ELIMINAR_TRACTAMENT',
      taulaAfectada: 'tractaments',
      registreId: Number(id),
      dadesJson: { motiu: parsed.data.motiu, motiuAltres: parsed.data.motiuAltres },
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
