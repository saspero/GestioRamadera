import { Loader2 } from 'lucide-react'

/**
 * Estat de càrrega mostrat per Next.js durant la transició a
 * qualsevol ruta dins de `(app)` (navegació client-side entre
 * mòduls, o primera càrrega/refresc de pàgina) mentre es descarrega
 * el codi de la ruta.
 *
 * @remarks NO substitueix els estats de càrrega dels llistats
 * (`isLoading` de React Query dins de cada taula) — aquells cobreixen
 * el fetch de dades un cop la pàgina ja està muntada; aquest cobreix
 * el buit abans que la pàgina arribi a muntar-se, evitant una
 * pantalla en blanc durant la transició.
 */
export default function Loading() {
  return (
    <div className="flex items-center justify-center py-24 text-gray-400">
      <Loader2 size={28} className="animate-spin" aria-hidden="true" />
      <span className="sr-only">Carregant...</span>
    </div>
  )
}
