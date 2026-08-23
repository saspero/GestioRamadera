import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { executarLlistat, esErrorDefinicioInvalida, MIDA_EXPORT_MAX } from '@/lib/db/queries/llistats'
import { previsualitzarLlistatSchema } from '@/lib/validators/llistats'

/**
 * POST /api/llistats/previsualitzar
 *
 * Executa una definició de llistat (desada o encara sense desar) i
 * en retorna els resultats. Un únic executor per a dos casos d'ús:
 *   - Previsualització en viu de l'editor: es crida amb `pagina`
 *     informat (capat a 100 files, com Animals/Tractaments).
 *   - Font de dades per a l'exportació Excel/PDF: es crida sense
 *     `pagina` (capat a MIDA_EXPORT_MAX files) — l'exportació en si
 *     la genera el navegador amb aquestes dades, no aquest endpoint.
 *
 * @param request - Body: DefinicioLlistat + { pagina?, midaPagina }
 * @returns JSON { files, total }, o error 400/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari, i cada origen es
 * revalida contra el rol dins d'`executarLlistat` (p. ex. 'estoc'
 * rebutja Veterinari encara que el catàleg exposat al client ja
 * l'hagi amagat — defensa en profunditat).
 * @remarks Multitenancy: delega a executarLlistat
 * (src/lib/db/queries/llistats.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = previsualitzarLlistatSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  try {
    const resultat = await executarLlistat(ctx, parsed.data, {
      pagina: parsed.data.pagina,
      midaPagina: parsed.data.midaPagina,
    })
    return NextResponse.json({
      ...resultat,
      truncat: !parsed.data.pagina && resultat.total > MIDA_EXPORT_MAX,
    })
  } catch (error) {
    if (esErrorDefinicioInvalida(error)) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    throw error
  }
})
