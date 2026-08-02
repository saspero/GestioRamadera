import { z } from 'zod'

export const crearLotSchema = z.object({
  nomLot: z.string().trim().min(1, 'El nom és obligatori').max(100, 'Nom massa llarg'),
})

/**
 * @remarks `lotDestiId` és opcional (agost 2026, decisió confirmada
 * amb l'usuari): abans era obligatori, fent impossible moure un
 * animal a una altra cort sense canviar-lo també de lot. Si s'omet,
 * cada animal manté el seu lot actual (mateix patró que ja tenia
 * `cortDestiId`). El `.refine` exigeix que com a mínim un dels dos
 * canviï — un moviment que no canvia ni lot ni cort no té sentit.
 */
export const moureAnimalsSchema = z.object({
  animalIds: z.array(z.number().int().positive()).min(1, 'Cal seleccionar almenys un animal'),
  lotDestiId: z.number().int().positive().optional(),
  cortDestiId: z.number().int().positive().optional(),
}).refine(
  (data) => data.lotDestiId !== undefined || data.cortDestiId !== undefined,
  { message: 'Cal canviar el lot o la cort de destí' }
)

export type CrearLotInput = z.infer<typeof crearLotSchema>
export type MoureAnimalsInput = z.infer<typeof moureAnimalsSchema>
