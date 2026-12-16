import { NextResponse } from 'next/server'
import type { TenantContext } from '@/lib/db/client'
import { comprovarBloquejosComercials, comprovarBloquejosMoviment } from '@/lib/db/queries/baixes'
import { formatDate } from '@/lib/format'

/**
 * Comprova que cap dels animals tingui un bloqueig que n'impedeixi la
 * sortida viva de la granja (Venda o Abarrar): període de supressió o
 * bloqueig de moviment.
 *
 * @param ctx - Context del tenant (schema, usuari, rol)
 * @param animalIds - Ids dels animals que han de sortir
 * @returns Resposta 409 amb el detall, o null si poden sortir tots
 *
 * @remarks Tot o res: amb un sol animal bloquejat es rebutja tot el
 * grup. No s'aplica a les morts — un animal pot morir en supressió
 * (docs/07_modul_arxiu_historic.md, secció 3.3).
 */
export async function respostaSiBloquejats(
  ctx: TenantContext,
  animalIds: number[]
): Promise<NextResponse | null> {
  const supressio = await comprovarBloquejosComercials(ctx, animalIds)
  if (supressio.length > 0) {
    const llista = supressio
      .map((b) => `${b.dib} (fins al ${formatDate(b.dataAlliberament)}, ${b.nomMedicament})`)
      .join(', ')
    return NextResponse.json(
      { error: `No es pot registrar la sortida. En període de supressió: ${llista}.` },
      { status: 409 }
    )
  }

  const moviment = await comprovarBloquejosMoviment(ctx, animalIds)
  if (moviment.length > 0) {
    const llista = moviment
      .map((b) => `${b.dib} (fins al ${formatDate(b.dataFiBloquejaMoviment)}, ${b.nomMedicament})`)
      .join(', ')
    return NextResponse.json(
      { error: `No es pot registrar la sortida. Amb bloqueig de moviment: ${llista}.` },
      { status: 409 }
    )
  }

  return null
}

/** Resposta 409 quan algun animal ja havia sortit (o no existeix): no s'ha canviat res. */
export function respostaJaHaSortit(): NextResponse {
  return NextResponse.json(
    { error: 'Algun dels animals ja no és actiu. Actualitza la pàgina i torna-ho a provar.' },
    { status: 409 }
  )
}

/**
 * Tradueix la violació de `distribucio_dates_check` (sortida anterior a
 * l'entrada al lot o cort actual) a un 400 entenedor.
 *
 * @param err - Error capturat en registrar la sortida
 * @returns Resposta 400
 * @throws El mateix error si és qualsevol altra cosa (withTenantContext el converteix en 500)
 */
export function respostaErrorSortida(err: unknown): NextResponse {
  if ((err as { constraint?: string }).constraint === 'distribucio_dates_check') {
    return NextResponse.json(
      { error: "La data de sortida és anterior a l'entrada d'algun animal al seu lot o cort actual." },
      { status: 400 }
    )
  }
  throw err
}
