import { z } from 'zod'

const origenSchema = z.enum(['animals', 'tractaments', 'baixes', 'registre_pes', 'registre_llet', 'estoc'])

const valorFiltreSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.union([z.string(), z.number()])),
])

const filtreSchema = z.object({
  camp: z.string().min(1),
  operador: z.enum([
    'igual',
    'diferent',
    'conte',
    'mes_gran',
    'mes_petit',
    'entre',
    'es_un_de',
    'es_buit',
    'no_es_buit',
  ]),
  valor: valorFiltreSchema.optional(),
})

const ordreSchema = z.object({
  camp: z.string().min(1),
  direccio: z.enum(['asc', 'desc']),
})

const definicioBaseSchema = z.object({
  origen: origenSchema,
  columnes: z.array(z.string().min(1)).min(1, 'Cal seleccionar almenys una columna'),
  filtres: z.array(filtreSchema).default([]),
  ordre: ordreSchema.nullable().default(null),
})

export const desarLlistatSchema = definicioBaseSchema.extend({
  nom: z.string().trim().min(1, 'El nom és obligatori').max(255, 'Nom massa llarg'),
  descripcio: z.string().trim().max(1000).optional().or(z.literal('')),
})

export const previsualitzarLlistatSchema = definicioBaseSchema.extend({
  pagina: z.number().int().positive().optional(),
  midaPagina: z.number().int().positive().max(5000),
})

export type DesarLlistatInput = z.infer<typeof desarLlistatSchema>
export type PrevisualitzarLlistatInput = z.infer<typeof previsualitzarLlistatSchema>
