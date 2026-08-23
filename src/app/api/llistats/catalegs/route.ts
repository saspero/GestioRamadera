import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { origenPerRol, CATALEG_PER_ORIGEN } from '@/lib/llistats/catalegCamps'

/**
 * GET /api/llistats/catalegs
 *
 * Catàleg de camps disponibles per a construir un llistat, filtrat
 * pel rol de l'usuari (p. ex. l'origen 'estoc' no apareix per a
 * Veterinari — vegeu docs/17_modul_llistats.md).
 *
 * @remarks Control d'accés: Admin i Veterinari (mòdul Llistats).
 * @remarks Aquest endpoint només exposa metadada descriptiva
 * (src/lib/llistats/catalegCamps.ts) — mai els fragments SQL reals,
 * que viuen exclusivament a src/lib/db/queries/llistats.ts.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (_request, ctx) => {
  const origens = origenPerRol(ctx.rol)
  const cataleg = Object.fromEntries(origens.map((o) => [o.key, CATALEG_PER_ORIGEN[o.key]]))
  return NextResponse.json({ origens, cataleg })
})
