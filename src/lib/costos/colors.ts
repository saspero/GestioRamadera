/**
 * Colors de les tres categories de cost, per als gràfics del mòdul
 * de Costos (agost 2026).
 *
 * @remarks Slots 1-3 de la paleta categòrica de referència de la
 * skill de dataviz — validats (CVD i contrast) contra la superfície
 * blanca real de l'aplicació amb `validate_palette.js`. S'evita
 * deliberadament el verd (`primary` de `tailwind.config.ts`) i el
 * vermell, ja reservats a l'app per a accions/estat ("Actiu",
 * "Eliminar") — reutilitzar-los aquí confondria una categoria de
 * cost amb un significat d'estat.
 */
export const COLOR_ADQUISICIO = '#2a78d6'
export const COLOR_SANITARI = '#eb6834'
export const COLOR_ALIMENTACIO = '#1baf7a'

export type CategoriaCost = {
  key: 'adquisicio' | 'sanitari' | 'alimentacio'
  label: string
  color: string
}

export const CATEGORIES_COST: readonly CategoriaCost[] = [
  { key: 'adquisicio', label: 'Adquisició', color: COLOR_ADQUISICIO },
  { key: 'sanitari', label: 'Sanitari', color: COLOR_SANITARI },
  { key: 'alimentacio', label: 'Alimentació', color: COLOR_ALIMENTACIO },
]
