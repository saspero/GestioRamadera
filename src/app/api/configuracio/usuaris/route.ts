import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getUsuaris, crearUsuari } from '@/lib/db/queries/configuracio'
import { crearUsuariSchema } from '@/lib/validators/configuracio'

/**
 * GET /api/configuracio/usuaris
 *
 * Retorna tots els usuaris del tenant.
 *
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a getUsuaris, aïllada per tenant_id
 * explícit (la taula users viu a l'schema public, compartida).
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin'] }, async (_request, ctx) => {
  const usuaris = await getUsuaris(ctx.tenantId)
  return NextResponse.json({ usuaris })
})

/**
 * POST /api/configuracio/usuaris
 *
 * Crea un usuari nou per al tenant.
 *
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a crearUsuari, aïllada per tenant_id
 * explícit.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = crearUsuariSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  let resultat
  try {
    resultat = await crearUsuari(ctx.tenantId, parsed.data)
  } catch (dbError) {
    const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
    if (esDuplicat) {
      return NextResponse.json({ error: 'Aquest email ja està en ús' }, { status: 409 })
    }
    throw dbError
  }

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'CREAR_USUARI',
    taulaAfectada: 'public.users',
    registreId: resultat.id,
    dadesJson: { nom: parsed.data.nom, email: parsed.data.email, rol: parsed.data.rol },
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json(resultat, { status: 201 })
})
