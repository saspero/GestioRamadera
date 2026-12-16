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
 * Si canvia la dosi, s'ajusten l'estoc del medicament i el cost.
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

    let actualitzat
    try {
      actualitzat = await actualitzarTractament(ctx, Number(id), {
        ...parsed.data,
        dataFiPrevista: parsed.data.dataFiPrevista || undefined,
        notes: parsed.data.notes || undefined,
      })
    } catch (dbError) {
      const missatge = dbError instanceof Error ? dbError.message : ''
      if (missatge.includes('medicaments_nombre_unitats_valid')) {
        return NextResponse.json(
          { error: 'No hi ha prou medicament disponible per a aquesta dosi' },
          { status: 409 }
        )
      }
      if (missatge.includes('tractament_dates_check')) {
        return NextResponse.json(
          { error: 'La data de fi no pot ser anterior a la data d\'inici' },
          { status: 400 }
        )
      }
      throw dbError
    }

    if (!actualitzat) {
      return NextResponse.json({ error: 'Tractament no trobat' }, { status: 404 })
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ACTUALITZAR_TRACTAMENT',
      taulaAfectada: 'tractaments',
      registreId: Number(id),
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)

/**
 * DELETE /api/sanitari/tractaments/[id]
 *
 * Elimina un tractament (DELETE real — decisió confirmada amb
 * l'usuari), després de registrar-ne una còpia al log
 * d'eliminacions amb el motiu i retornar la dosi a l'estoc.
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
