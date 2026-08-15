import { z } from 'zod'

export const registrarConsumSchema = z.object({
  origenTipus: z.enum(['sitja', 'magatzem']),
  origenId: z.number().int().positive(),
  zonaDestiId: z.number().int().positive(),
  quantitat: z.number().positive({ message: 'La quantitat ha de ser superior a 0' }),
  unitat: z.enum(['kg', 'Tones', 'Unitats']),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
})

export const canviarEstatMagatzemSchema = z.object({
  tipus: z.enum(['sitja', 'magatzem']),
  estat: z.enum(['Actiu', 'Deshabilitat']),
})

const componentSchema = z.object({
  nomComponent: z.string().trim().min(1, 'El nom del component és obligatori').max(255),
  percentatge: z.number().positive().max(100, { message: 'El percentatge no pot superar 100' }),
})

export const crearTipusPinsoSchema = z.object({
  codi: z.string().trim().min(1, 'El codi és obligatori').max(50),
  nom: z.string().trim().min(1, 'El nom és obligatori').max(255),
  components: z.array(componentSchema).min(1, 'Cal almenys un component'),
})

export const actualitzarTipusPinsoSchema = crearTipusPinsoSchema

/**
 * Catàleg tancat de Tipus de Magatzem (Palla, Alfals, Llet en
 * pols...). Nou juliol 2026 — substitueix el camp de text lliure
 * "tipus_farratge".
 * @remarks `categoriaCost` (agost 2026): 'Farratge' (per defecte) o
 * 'Llet' imputen el cost a Cost alimentació (a Costos); 'Cap' l'exclou.
 */
export const crearTipusMagatzemSchema = z.object({
  nom: z.string().trim().min(1, 'El nom és obligatori').max(100),
  categoriaCost: z.enum(['Farratge', 'Llet', 'Cap']),
})

export const actualitzarTipusMagatzemSchema = crearTipusMagatzemSchema

/**
 * Catàleg de Tipus de Llet (fórmules de llet en pols amb
 * composició). Nou juliol 2026, mateix patró que Tipus de Pinso.
 */
export const crearTipusLletSchema = z.object({
  codi: z.string().trim().min(1, 'El codi és obligatori').max(50),
  nom: z.string().trim().min(1, 'El nom és obligatori').max(255),
  components: z.array(componentSchema).min(1, 'Cal almenys un component'),
})

export const actualitzarTipusLletSchema = crearTipusLletSchema

export const crearSitjaSchema = z.object({
  nom: z.string().trim().min(1, 'El nom és obligatori').max(255),
  ubicacioId: z.number().int().positive({ message: 'Cal seleccionar una granja' }),
  tipusPinsoId: z.number().int().positive().optional(),
  capacitatKg: z.number().positive().optional(),
  estocActualKg: z.number().nonnegative({ message: 'L\'estoc no pot ser negatiu' }),
  estocMinimKg: z.number().nonnegative().optional(),
  zonaVinculadaId: z.number().int().positive().optional(),
})

/**
 * Edició d'una sitja existent.
 * @remarks `preuMitjaKg` (agost 2026) permet informar/corregir el
 * preu mitjà a posteriori quan l'estoc es va donar d'alta sense
 * preu (Ex: alta inicial directa a `ModalSitja`, no via Entrada
 * d'Estoc) — opcional, si no s'envia es manté el valor existent.
 */
export const actualitzarSitjaSchema = crearSitjaSchema.omit({ ubicacioId: true }).extend({
  preuMitjaKg: z.number().nonnegative({ message: 'El preu no pot ser negatiu' }).optional(),
})

/**
 * Alta d'un magatzem nou.
 * @remarks Model ACTUALITZAT juliol 2026: `nom` ara és obligatori
 * (abans es mostrava el de la zona); `ubicacioId` substitueix
 * `zonaId` (vinculació directa a la granja); `tipusMagatzemId`
 * substitueix `tipusFarratge` (catàleg tancat, ja no text lliure).
 */
export const crearMagatzemSchema = z.object({
  nom: z.string().trim().min(1, 'El nom és obligatori').max(255),
  ubicacioId: z.number().int().positive({ message: 'Cal seleccionar una granja' }),
  tipusMagatzemId: z.number().int().positive({ message: 'Cal seleccionar un tipus' }),
  capacitatMaximaTones: z.number().positive().optional(),
  estocActualTones: z.number().nonnegative({ message: 'L\'estoc no pot ser negatiu' }),
  estocMinimTones: z.number().nonnegative().optional(),
  pesMitjaBalaKg: z.number().positive().optional(),
  zonaVinculadaId: z.number().int().positive().optional(),
})

/**
 * Edició d'un magatzem existent.
 * @remarks `ubicacioId` NO és editable (mateix criteri que abans
 * amb zonaId) — la granja on viu un magatzem es fixa en crear-lo.
 */
/**
 * Edició d'un magatzem existent.
 * @remarks `preuMitjaTona` (agost 2026) permet informar/corregir el
 * preu mitjà a posteriori — mateix criteri que `preuMitjaKg` a
 * `actualitzarSitjaSchema`.
 */
export const actualitzarMagatzemSchema = crearMagatzemSchema.omit({ ubicacioId: true }).extend({
  preuMitjaTona: z.number().nonnegative({ message: 'El preu no pot ser negatiu' }).optional(),
})

export const registrarEntradaEstocSchema = z.object({
  tipus: z.enum(['sitja', 'magatzem']),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
  repartiment: z
    .array(
      z.object({
        id: z.number().int().positive(),
        quantitat: z.number().positive({ message: 'La quantitat ha de ser superior a 0' }),
        /** Cost total pagat per aquesta quantitat (agost 2026). Si no s'informa, queda pendent (NO es tracta com 0). */
        preuTotal: z.number().nonnegative({ message: 'El preu no pot ser negatiu' }).optional(),
        /** Nombre de bales d'aquesta entrada (agost 2026), opcional — típicament per a magatzems de tipus "Palla". */
        nombreBales: z.number().positive({ message: 'El nombre de bales ha de ser superior a 0' }).optional(),
      })
    )
    .min(1, 'Cal repartir la quantitat en almenys un magatzem'),
  tipusPinsoId: z.number().int().positive().optional(),
})

/** Completar el preu d'una entrada d'estoc registrada sense preu ("pendent"). */
export const completarPreuEntradaSchema = z.object({
  preuTotal: z.number().positive({ message: 'El preu ha de ser superior a 0' }),
})

/**
 * Editar un consum ja registrat (pinso o farratge), en cas d'error.
 * @remarks NOMÉS data/quantitat/unitat — canviar l'origen o el destí
 * equival a eliminar-lo i tornar-lo a crear (decisió de disseny).
 */
export const actualitzarConsumSchema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format AAAA-MM-DD'),
  quantitat: z.number().positive({ message: 'La quantitat ha de ser superior a 0' }),
  unitat: z.enum(['kg', 'Tones', 'Unitats']).optional(),
})

export type RegistrarConsumInput = z.infer<typeof registrarConsumSchema>
export type CrearTipusPinsoInput = z.infer<typeof crearTipusPinsoSchema>
export type CrearTipusMagatzemInput = z.infer<typeof crearTipusMagatzemSchema>
export type CrearTipusLletInput = z.infer<typeof crearTipusLletSchema>
export type CrearSitjaInput = z.infer<typeof crearSitjaSchema>
export type ActualitzarSitjaInput = z.infer<typeof actualitzarSitjaSchema>
export type CrearMagatzemInput = z.infer<typeof crearMagatzemSchema>
export type ActualitzarMagatzemInput = z.infer<typeof actualitzarMagatzemSchema>
export type RegistrarEntradaEstocInput = z.infer<typeof registrarEntradaEstocSchema>
export type CompletarPreuEntradaInput = z.infer<typeof completarPreuEntradaSchema>
export type ActualitzarConsumInput = z.infer<typeof actualitzarConsumSchema>
