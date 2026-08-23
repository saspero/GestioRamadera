import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import {
  obtenirLlistat,
  actualitzarLlistat,
  eliminarLlistat,
  esErrorDefinicioInvalida,
} from '@/lib/db/queries/llistats'
import { desarLlistatSchema } from '@/lib/validators/llistats'

/**
 * GET /api/llistats/[id]
 *
 * Retorna la definició completa d'un llistat desat, per obrir-lo a
 * l'editor o executar-lo.
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export const GET = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (_request, ctx, { id }) => {
    const llistat = await obtenirLlistat(ctx, Number(id))
    if (!llistat) {
      return NextResponse.json({ error: 'Llistat no trobat' }, { status: 404 })
    }
    return NextResponse.json(llistat)
  }
)

/**
 * PATCH /api/llistats/[id]
 *
 * Actualitza un llistat desat (nom, descripció, origen, columnes,
 * filtres, ordre).
 *
 * @remarks Control d'accés: Admin i Veterinari.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = desarLlistatSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      await actualitzarLlistat(ctx, Number(id), {
        ...parsed.data,
        descripcio: parsed.data.descripcio || undefined,
      })

      await auditLog({
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        accio: 'ACTUALITZAR_LLISTAT',
        taulaAfectada: 'llistats_desats',
        registreId: Number(id),
        dadesJson: { nom: parsed.data.nom, origen: parsed.data.origen },
        ipOrigen: extreureIp(request.headers),
      })

      return NextResponse.json({ ok: true })
    } catch (error) {
      if (esErrorDefinicioInvalida(error)) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }
      throw error
    }
  }
)

/**
 * DELETE /api/llistats/[id]
 *
 * @remarks Control d'accés: Admin i Veterinari (qualsevol dels dos
 * pot eliminar un llistat desat per un altre — són eines de treball
 * compartides del tenant, no propietat individual).
 */
export const DELETE = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx, { id }) => {
    await eliminarLlistat(ctx, Number(id))

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'ELIMINAR_LLISTAT',
      taulaAfectada: 'llistats_desats',
      registreId: Number(id),
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
