import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getRacesConfigurables, crearRacaCustom } from '@/lib/db/queries/configuracio'
import { crearRacaSchema } from '@/lib/validators/configuracio'

/**
 * GET /api/configuracio/races
 *
 * Retorna el catàleg complet de races (globals + pròpies del tenant).
 *
 * @remarks Control d'accés: Admin únicament (pantalla de gestió).
 * @remarks Multitenancy: delega a getRacesConfigurables, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin'] }, async (_request, ctx) => {
  const races = await getRacesConfigurables(ctx)
  return NextResponse.json({ races })
})

/**
 * POST /api/configuracio/races
 *
 * Crea una raça personalitzada per al tenant.
 *
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a crearRacaCustom, aïllada via
 * queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = crearRacaSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  let resultat
  try {
    resultat = await crearRacaCustom(ctx, parsed.data.nomRaca)
  } catch (dbError) {
    const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
    if (esDuplicat) {
      return NextResponse.json({ error: 'Aquesta raça ja existeix al catàleg' }, { status: 409 })
    }
    throw dbError
  }

  await auditLog({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    accio: 'CREAR_RACA',
    taulaAfectada: 'races_cataleg',
    registreId: resultat.id,
    dadesJson: { nomRaca: parsed.data.nomRaca },
    ipOrigen: extreureIp(request.headers),
  })

  return NextResponse.json(resultat, { status: 201 })
})
