import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { canviarContrasenyaUsuari } from '@/lib/db/queries/configuracio'
import { canviarContrasenyaSchema } from '@/lib/validators/configuracio'
import { revocarTotsRefreshTokensUsuari } from '@/lib/auth/refreshTokens'

/**
 * PATCH /api/configuracio/usuaris/[id]/password
 *
 * Canvia la contrasenya d'un usuari del tenant.
 *
 * @remarks Endpoint separat de l'edició general (nom/rol/actiu) per
 * mantenir aquesta acció sensible aïllada i fàcil d'auditar.
 * @remarks No es registra la contrasenya nova ni la seva mida a
 * l'audit_log — només que l'acció ha tingut lloc.
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a canviarContrasenyaUsuari, aïllada
 * per tenant_id explícit.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = canviarContrasenyaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await canviarContrasenyaUsuari(ctx.tenantId, Number(id), parsed.data.password)

    // Un token robat (o una sessió que ja no hauria de ser vàlida)
    // no ha de sobreviure a un canvi de contrasenya imposat per Admin.
    await revocarTotsRefreshTokensUsuari(Number(id))

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CANVIAR_CONTRASENYA_USUARI',
      taulaAfectada: 'public.users',
      registreId: Number(id),
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json({ ok: true })
  }
)
