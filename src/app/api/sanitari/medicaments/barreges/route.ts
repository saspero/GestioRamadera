import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { crearBarrejaMedicament } from '@/lib/db/queries/sanitari'
import { crearBarrejaMedicamentSchema } from '@/lib/validators/sanitari'

/**
 * POST /api/sanitari/medicaments/barreges
 *
 * Crea una barreja ("porro") a partir de l'estoc de diversos
 * medicaments existents, descomptant-ne l'estoc origen.
 *
 * @remarks Estoc insuficient (agost 2026, FIX — alineat amb
 * `POST /api/sanitari/tractaments`): es detecta pel prefix
 * `ESTOC_INSUFICIENT:` del missatge (no per subcadena de text lliure)
 * i es retorna 409, amb el mateix fallback pel nom de la constraint
 * `medicaments_nombre_unitats_valid` per si dues peticions simultànies
 * consumeixen el mateix medicament origen.
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a crearBarrejaMedicament, aïllada via
 * queryTenant/search_path.
 * @remarks Catch propi (no el genèric de withTenantContext): aquest
 * endpoint distingeix errors de validació de negoci (400, p. ex.
 * "unitat de contingut" incompatible) d'errors realment inesperats
 * (500) — comportament preservat tal com era abans de la migració.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  try {
    const body = await request.json()
    const parsed = crearBarrejaMedicamentSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await crearBarrejaMedicament(ctx, parsed.data)
    } catch (dbError) {
      const esEstocInsuficient =
        dbError instanceof Error &&
        (dbError.message.startsWith('ESTOC_INSUFICIENT') ||
          dbError.message.includes('medicaments_nombre_unitats_valid'))
      if (esEstocInsuficient) {
        const missatge = dbError.message.startsWith('ESTOC_INSUFICIENT')
          ? dbError.message.replace('ESTOC_INSUFICIENT: ', '')
          : 'No hi ha prou medicament disponible'
        return NextResponse.json({ error: missatge }, { status: 409 })
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_BARREJA_MEDICAMENT',
      taulaAfectada: 'medicaments',
      registreId: resultat.id,
      dadesJson: {
        nomMedicament: parsed.data.nomMedicament,
        components: parsed.data.components,
        preuCompra: resultat.preuCompra,
        diesSupressio: resultat.diesSupressio,
      },
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  } catch (error) {
    console.error('[POST /api/sanitari/medicaments/barreges]', error)
    const missatge = error instanceof Error ? error.message : 'Error intern del servidor'
    const esErrorValidacio =
      error instanceof Error &&
      (missatge.includes('unitat de contingut') || missatge.includes('no existeix'))
    return NextResponse.json(
      { error: esErrorValidacio ? missatge : 'Error intern del servidor' },
      { status: esErrorValidacio ? 400 : 500 }
    )
  }
})
