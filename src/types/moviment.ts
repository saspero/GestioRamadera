/**
 * Destí seleccionat al flux "Moviment Animals" (docs/16_modul_moviment_animals.md):
 * una cort concreta, o la nau sencera sense precisar cort.
 */
export type DestiMoviment = {
  tipus: 'cort' | 'zona'
  /** Id de la cort (tipus 'cort') o de la nau (tipus 'zona'). */
  id: number
  /** Etiqueta a mostrar (codi de la cort, o "Tota la nau"). */
  etiqueta: string
  zonaId: number
  zonaNom: string
}
