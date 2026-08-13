import { z } from 'zod'

/**
 * Camps de baixa per venda, segons docs/07_modul_arxiu_historic.md,
 * secció 3.1.
 */
export const baixaVendaSchema = z.object({
  motiu: z.literal('Venda'),
  dataBaixa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
  pesViuKg: z.number().positive({ message: 'El pes en viu és obligatori' }),
  pesCanalKg: z.number().positive().optional(),
  preuKg: z.number().positive({ message: 'El preu per kg és obligatori' }),
  costTransport: z.number().nonnegative().optional(),
  compradorEscorxador: z.string().trim().max(255).optional().or(z.literal('')),
})

/**
 * Camps de baixa per mort, segons docs/07_modul_arxiu_historic.md,
 * secció 4.1. `causaMort` i `codiRecollidaCadavers` són obligatoris
 * (aquest últim necessari per a tràmits d'assegurança i DARP).
 */
export const baixaMortSchema = z.object({
  motiu: z.literal('Mort'),
  dataBaixa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
  causaMort: z.string().trim().min(1, 'La causa de la mort és obligatòria').max(255),
  codiRecollidaCadavers: z
    .string()
    .trim()
    .min(1, 'El codi de recollida de cadàvers és obligatori')
    .max(100),
})

/**
 * Camps de sortida per "Abarrar" (contracte de pes guanyat, agost
 * 2026): tots els camps de pes/preu són opcionals — es poden
 * completar més tard amb `actualitzarSortidaAbarrarSchema` un cop
 * es coneix el pes de sortida i el preu pactat.
 */
export const baixaAbarrarSchema = z.object({
  motiu: z.literal('Abarrar'),
  dataBaixa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
  pesEntradaKg: z.number().positive().optional(),
  pesSortidaKg: z.number().positive().optional(),
  preuKgFinsLlindar: z.number().positive().optional(),
  preuKgMesLlindar: z.number().positive().optional(),
  llindarKg: z.number().positive().optional(),
})

export const registrarBaixaSchema = z.discriminatedUnion('motiu', [
  baixaVendaSchema,
  baixaMortSchema,
  baixaAbarrarSchema,
])

/** Completar més tard el pes de sortida i els preus d'una sortida "Abarrar" ja registrada. */
export const actualitzarSortidaAbarrarSchema = z.object({
  pesEntradaKg: z.number().positive().optional(),
  pesSortidaKg: z.number().positive().optional(),
  preuKgFinsLlindar: z.number().positive().optional(),
  preuKgMesLlindar: z.number().positive().optional(),
  llindarKg: z.number().positive().optional(),
})

export type BaixaVendaInput = z.infer<typeof baixaVendaSchema>
export type BaixaMortInput = z.infer<typeof baixaMortSchema>
export type BaixaAbarrarInput = z.infer<typeof baixaAbarrarSchema>
export type RegistrarBaixaInput = z.infer<typeof registrarBaixaSchema>
export type ActualitzarSortidaAbarrarInput = z.infer<typeof actualitzarSortidaAbarrarSchema>

/**
 * Fila d'un animal dins d'una baixa massiva: només els camps que
 * varien per animal (pes en viu i en canal — cada animal pesa
 * diferent). La resta de camps de la venda són compartits per a tot
 * el lot venut (veure registrarBaixaMassivaSchema).
 */
export const filaBaixaMassivaSchema = z.object({
  animalId: z.number().int().positive(),
  pesViuKg: z.number().positive({ message: 'El pes en viu és obligatori' }),
  pesCanalKg: z.number().positive().optional(),
})

/**
 * Baixa massiva d'animals (agost 2026): només per a venda a
 * escorxador — les morts es registren individualment a mesura que
 * es detecten, no en lot. Reutilitza els mateixos camps compartits
 * que baixaVendaSchema (dataBaixa, preuKg, costTransport,
 * compradorEscorxador), aplicats a tots els animals seleccionats,
 * amb pesViuKg/pesCanalKg propis per a cadascun.
 */
export const registrarBaixaMassivaSchema = z.object({
  animals: z.array(filaBaixaMassivaSchema).min(1, 'Cal seleccionar almenys un animal'),
  dataBaixa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
  preuKg: z.number().positive({ message: 'El preu per kg és obligatori' }),
  costTransport: z.number().nonnegative().optional(),
  compradorEscorxador: z.string().trim().max(255).optional().or(z.literal('')),
})

export type FilaBaixaMassiva = z.infer<typeof filaBaixaMassivaSchema>
export type RegistrarBaixaMassivaInput = z.infer<typeof registrarBaixaMassivaSchema>

/**
 * Fila d'un animal dins d'una sortida Abarrar massiva: pes d'entrada
 * (prellindat al client amb el darrer pes registrat de l'animal,
 * però editable) i pes de sortida, ambdós opcionals — "es pot
 * completar més tard" (docs/16_modul_moviment_animals.md).
 */
export const filaAbarrarMassivaSchema = z.object({
  animalId: z.number().int().positive(),
  pesEntradaKg: z.number().positive().optional(),
  pesSortidaKg: z.number().positive().optional(),
})

/**
 * Sortida Abarrar massiva (agost 2026): selecció per lot, granja,
 * nau o DIB des de Moviment Animals. Llindar i preus per kg
 * compartits per a tot el grup seleccionat, tots opcionals.
 */
export const registrarAbarrarMassivaSchema = z.object({
  animals: z.array(filaAbarrarMassivaSchema).min(1, 'Cal seleccionar almenys un animal'),
  dataBaixa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
  preuKgFinsLlindar: z.number().positive().optional(),
  preuKgMesLlindar: z.number().positive().optional(),
  llindarKg: z.number().positive().optional(),
})

export type FilaAbarrarMassiva = z.infer<typeof filaAbarrarMassivaSchema>
export type RegistrarAbarrarMassivaInput = z.infer<typeof registrarAbarrarMassivaSchema>

/** Fila d'un animal dins de "completar sortides Abarrar" massiu: només el pes de sortida propi (opcional). */
export const filaCompletarAbarrarSchema = z.object({
  animalId: z.number().int().positive(),
  pesSortidaKg: z.number().positive().optional(),
})

/**
 * Completar més tard, de cop per a tot un grup de sortides "Abarrar"
 * pendents (típicament un lot sencer), un preu mitjà per kg i el
 * llindar — en lloc d'haver-ho d'introduir animal per animal. El pes
 * de sortida segueix sent propi de cada animal.
 */
export const actualitzarSortidaAbarrarMassivaSchema = z.object({
  animals: z.array(filaCompletarAbarrarSchema).min(1, 'Cal seleccionar almenys un animal'),
  preuKgFinsLlindar: z.number().positive().optional(),
  preuKgMesLlindar: z.number().positive().optional(),
  llindarKg: z.number().positive().optional(),
})

export type FilaCompletarAbarrar = z.infer<typeof filaCompletarAbarrarSchema>
export type ActualitzarSortidaAbarrarMassivaInput = z.infer<typeof actualitzarSortidaAbarrarMassivaSchema>
