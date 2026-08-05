import { z } from 'zod'

const dataSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD')
const dimensioSchema = z.enum(['animal', 'lot', 'cobert', 'granja'])

/** Query params de GET /api/costos/resum. */
export const resumCostosQuerySchema = z
  .object({
    dimensio: dimensioSchema,
    id: z.coerce.number().int().positive({ message: 'Cal indicar un id vàlid' }),
    dataInici: dataSchema,
    dataFi: dataSchema,
  })
  .refine((d) => d.dataInici <= d.dataFi, {
    message: 'La data d\'inici ha de ser anterior o igual a la data de fi',
    path: ['dataFi'],
  })

const llistaIdsSchema = z
  .string()
  .min(1, 'Cal indicar almenys un id')
  .transform((s) => s.split(',').map(Number))
  .pipe(z.array(z.number().int().positive()).min(1))

/** Query params de GET /api/costos/comparativa?tipus=lots. */
export const comparativaLotsQuerySchema = z
  .object({
    tipus: z.literal('lots'),
    lotIds: llistaIdsSchema,
    dataInici: dataSchema,
    dataFi: dataSchema,
  })
  .refine((d) => d.dataInici <= d.dataFi, {
    message: 'La data d\'inici ha de ser anterior o igual a la data de fi',
    path: ['dataFi'],
  })

const llistaAnysSchema = z
  .string()
  .min(1, 'Cal indicar almenys un any')
  .transform((s) => s.split(',').map(Number))
  .pipe(z.array(z.number().int().min(2000).max(2100)).min(1))

/** Query params de GET /api/costos/comparativa?tipus=anys. */
export const comparativaAnysQuerySchema = z.object({
  tipus: z.literal('anys'),
  dimensio: dimensioSchema,
  id: z.coerce.number().int().positive({ message: 'Cal indicar un id vàlid' }),
  anys: llistaAnysSchema,
})

export type ResumCostosQuery = z.infer<typeof resumCostosQuerySchema>
export type ComparativaLotsQuery = z.infer<typeof comparativaLotsQuerySchema>
export type ComparativaAnysQuery = z.infer<typeof comparativaAnysQuerySchema>
