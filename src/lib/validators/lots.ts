import { z } from 'zod'

export const crearLotSchema = z.object({
  nomLot: z.string().trim().min(1, 'El nom és obligatori').max(100, 'Nom massa llarg'),
})

/**
 * Edició d'un lot (agost 2026): nom + pes mitjà i cost per animal
 * opcionals, aplicats als animals actius del lot.
 * @remarks Mateixos límits que `pesMigKg`/`preuPerAnimal` a
 * `assignacioBaseSchema` (alta massiva) — vegeu src/lib/validators/animals.ts.
 * @remarks `dataEntrada` (agost 2026): permet corregir la data
 * d'entrada dels animals actius del lot (`distribucio_animals.data_entrada`
 * de la seva distribució vigent) — mateix camp que s'informa a l'alta
 * massiva, editable a posteriori si es va equivocar o es coneix més
 * endavant.
 */
export const actualitzarLotSchema = z.object({
  nomLot: z.string().trim().min(1, 'El nom és obligatori').max(100, 'Nom massa llarg'),
  pesMigKg: z.number().positive().max(2000).optional(),
  preuPerAnimal: z.number().nonnegative().optional(),
  dataEntrada: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD').optional(),
})

/**
 * @remarks `lotDestiId` és opcional (agost 2026, decisió confirmada
 * amb l'usuari): abans era obligatori, fent impossible moure un
 * animal a una altra cort sense canviar-lo també de lot. Si s'omet,
 * cada animal manté el seu lot actual (mateix patró que ja tenia
 * `cortDestiId`). El `.refine` exigeix que com a mínim un dels tres
 * canviï — un moviment que no canvia ni lot, ni cort ni nau no té
 * sentit.
 * @remarks `cortDestiId`/`zonaDestiId` excloents (agost 2026): mai
 * els dos alhora — moure a una nau concreta esborra la cort de
 * l'animal (i viceversa).
 */
export const moureAnimalsSchema = z.object({
  animalIds: z.array(z.number().int().positive()).min(1, 'Cal seleccionar almenys un animal'),
  lotDestiId: z.number().int().positive().optional(),
  cortDestiId: z.number().int().positive().optional(),
  zonaDestiId: z.number().int().positive().optional(),
}).refine(
  (data) => data.lotDestiId !== undefined || data.cortDestiId !== undefined || data.zonaDestiId !== undefined,
  { message: 'Cal canviar el lot, la cort o la nau de destí' }
).refine(
  (data) => !(data.cortDestiId !== undefined && data.zonaDestiId !== undefined),
  { message: 'Selecciona una cort o una nau, no els dos alhora', path: ['zonaDestiId'] }
)

export type CrearLotInput = z.infer<typeof crearLotSchema>
export type ActualitzarLotInput = z.infer<typeof actualitzarLotSchema>
export type MoureAnimalsInput = z.infer<typeof moureAnimalsSchema>
