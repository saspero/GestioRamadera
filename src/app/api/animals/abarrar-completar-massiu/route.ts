import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
import { actualitzarDadesAbarrarMassiu } from '@/lib/db/queries/baixes'
import { actualitzarSortidaAbarrarMassivaSchema } from '@/lib/validators/baixes'

/**
 * PATCH /api/animals/abarrar-completar-massiu
 *
 * Completa de cop el pes de sortida (propi de cada animal) i el
 * preu/llindar (compartits) de diverses sortides "Abarrar" pendents
 * alhora — pensat per completar tot un lot amb un preu mitjà en lloc
 * d'animal per animal.
 *
 * @param request - Body: ActualitzarSortidaAbarrarMassivaInput
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari, igual que la resta
 * d'endpoints de sortides/baixa.
 * @remarks Multitenancy: delega a actualitzarDadesAbarrarMassiu
 * (src/lib/db/queries/baixes.ts), aïllada via queryTenant/search_path.
 */
export async function PATCH(request: NextRequest) {
  const ctx: TenantContext = {
    userId: Number(request.headers.get('x-user-id')),
    tenantSchema: request.headers.get('x-tenant-schema') ?? '',
    rol: request.headers.get('x-user-rol') as Rol,
  }
  const tenantId = Number(request.headers.get('x-tenant-id'))

  if (!ctx.tenantSchema) {
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Veterinari') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const parsed = actualitzarSortidaAbarrarMassivaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await actualitzarDadesAbarrarMassiu(ctx, parsed.data)

    await auditLog({
      tenantId,
      userId: ctx.userId,
      accio: 'SORTIDA_ABARRAR_MASSIVA_ACTUALITZADA',
      taulaAfectada: 'baixes',
      dadesJson: parsed.data,
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[PATCH /api/animals/abarrar-completar-massiu]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
