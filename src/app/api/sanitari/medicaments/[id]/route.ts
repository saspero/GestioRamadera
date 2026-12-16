import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarEntradaMedicament, eliminarEntradaMedicament } from '@/lib/db/queries/sanitari'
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

/**
 * DELETE /api/sanitari/medicaments/[id]
 *
 * Elimina una entrada d'estoc.
 *
 * @remarks Si hi ha tractaments o barreges que en depenen, la BD rebutja
 * l'eliminació per FK (ON DELETE RESTRICT) — es tradueix a un 409 amb
 * missatge clar.
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a eliminarEntradaMedicament, aïllada
 * via queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarEntradaMedicament(ctx, Number(id))
    } catch (dbError) {
      if (dbError instanceof Error && dbError.message.includes('foreign key')) {
        return NextResponse.json(
          { error: 'No es pot eliminar: hi ha tractaments o barreges que fan servir aquesta entrada' },
          { status: 409 }
        )
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ELIMINAR_ENTRADA_MEDICAMENT',
      taulaAfectada: 'medicaments',
      registreId: Number(id),
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
