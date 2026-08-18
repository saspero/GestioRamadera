import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { actualitzarUsuari } from '@/lib/db/queries/configuracio'
import { actualitzarUsuariSchema } from '@/lib/validators/configuracio'

/**
 * PATCH /api/configuracio/usuaris/[id]
 *
 * Actualitza el nom, rol i estat actiu d'un usuari.
 *
 * @remarks Protecció contra autobloqueig: un Admin no es pot
 * desactivar ni degradar-se a si mateix (rol != 'Admin' o
 * actiu = false sobre el seu propi id) — evitaria que el tenant es
 * quedés sense cap Admin operatiu. No hi ha cap altra validació
 * (per exemple, "no deixar el tenant sense cap Admin actiu entre
 * tots els usuaris") en aquesta primera versió.
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a actualitzarUsuari, aïllada per
 * tenant_id explícit.
 */
export const PATCH = withTenantContext<{ id: string }>(
  { rolsPermesos: ['Admin'] },
  async (request, ctx, { id }) => {
    const body = await request.json()
    const parsed = actualitzarUsuariSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const esUnMateix = Number(id) === ctx.userId
    if (esUnMateix && (parsed.data.rol !== 'Admin' || !parsed.data.actiu)) {
      return NextResponse.json(
        { error: 'No et pots desactivar ni treure\'t el rol d\'Admin a tu mateix' },
        { status: 400 }
      )
    }

    await actualitzarUsuari(ctx.tenantId, Number(id), parsed.data)
    return NextResponse.json({ ok: true })
  }
)
