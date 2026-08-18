import { NextResponse } from 'next/server'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarMedicamentCataleg, eliminarMedicamentCataleg } from '@/lib/db/queries/sanitari'
import { actualitzarMedicamentCatalegSchema } from '@/lib/validators/sanitari'

/**
 * PATCH /api/sanitari/medicaments-cataleg/[id]
 *
 * Actualitza un medicament del catàleg (dades mestres).
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a actualitzarMedicamentCataleg,
 * aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarMedicamentCatalegSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      await actualitzarMedicamentCataleg(ctx, Number(id), {
        ...parsed.data,
        posologiaStandard: parsed.data.posologiaStandard || undefined,
      })
    } catch (dbError) {
      const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json(
          { error: 'Ja existeix un medicament amb aquest nom al catàleg' },
          { status: 409 }
        )
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ACTUALITZAR_MEDICAMENT_CATALEG',
      taulaAfectada: 'medicaments_cataleg',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/sanitari/medicaments-cataleg/[id]
 *
 * Elimina un medicament del catàleg.
 *
 * @remarks Si hi ha entrades d'estoc que en depenen, la BD rebutja
 * l'eliminació per FK (ON DELETE RESTRICT) — es tradueix a un 409
 * amb missatge clar.
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a eliminarMedicamentCataleg, aïllada
 * via queryTenant/search_path.
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    try {
      await eliminarMedicamentCataleg(ctx, Number(id))
    } catch (dbError) {
      const esViolacioFk =
        dbError instanceof Error &&
        (dbError.message.includes('foreign key') || dbError.message.includes('violates'))
      if (esViolacioFk) {
        return NextResponse.json(
          { error: 'No es pot eliminar: hi ha entrades d\'estoc que fan servir aquest medicament' },
          { status: 409 }
        )
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ELIMINAR_MEDICAMENT_CATALEG',
      taulaAfectada: 'medicaments_cataleg',
      registreId: Number(id),
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true })
  }
)
