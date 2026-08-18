import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { canviarEstatMagatzem } from '@/lib/db/queries/logistica'
import { canviarEstatMagatzemSchema } from '@/lib/validators/logistica'

/**
 * PATCH /api/logistica/estoc/[tipus]/[id]
 *
 * Canvia l'estat (Actiu/Deshabilitat) d'una sitja o magatzem de
 * farratge. `tipus` a la URL ha de ser 'sitja' o 'magatzem'.
 *
 * @param request - Body: { tipus, estat } (tipus es revalida contra
 * el paràmetre de ruta per coherència)
 * @returns JSON { ok: true }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin únicament
 * (docs/09_modul_logistica_farratges.md, secció 4.2).
 * @remarks Multitenancy: delega a canviarEstatMagatzem
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext<{ tipus: string; id: string }>(
  { rolsPermesos: ['Admin'] },
  async (request, ctx, { tipus, id }) => {
    const body = await request.json()
    const parsed = canviarEstatMagatzemSchema.safeParse({ ...body, tipus })
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await canviarEstatMagatzem(ctx, parsed.data.tipus, Number(id), parsed.data.estat)
    return NextResponse.json({ ok: true })
  }
)
