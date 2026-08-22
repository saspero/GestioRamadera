import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarEntradaMedicament } from '@/lib/db/queries/sanitari'
import { actualitzarEntradaMedicamentSchema } from '@/lib/validators/sanitari'

/**
 * PATCH /api/sanitari/medicaments/[id]
 *
 * Actualitza una entrada d'estoc existent (lot, quantitat, unitat, preu).
 *
 * @remarks `medicamentCatalegId` no és editable — no forma part
 * d'aquest schema.
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a actualitzarEntradaMedicament,
 * aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarEntradaMedicamentSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await actualitzarEntradaMedicament(ctx, Number(id), parsed.data)

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ACTUALITZAR_ENTRADA_MEDICAMENT',
      taulaAfectada: 'medicaments',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
