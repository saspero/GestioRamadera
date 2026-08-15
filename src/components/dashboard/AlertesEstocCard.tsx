import Link from 'next/link'
import { TriangleAlert } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import type { AlertaEstocBlock } from '@/types/dashboard'

/**
 * Bloc d'alertes crítiques d'estoc (baix o esgotat). Es renderitza
 * buit (null) si no hi ha cap alerta activa, per no ocupar espai
 * innecessari al Dashboard.
 *
 * @param props.dades - Array d'alertes d'estoc (ja filtrades a BAIX/ESGOTAT)
 * @returns Bloc d'alerta visual, o null si no hi ha alertes
 *
 * @remarks Control d'accés: visible per Admin i Treballador, filtrat
 * prèviament al backend.
 * @remarks Títol-enllaç (agost 2026): el títol porta al mòdul Magatzems.
 */
export function AlertesEstocCard({ dades }: { dades: AlertaEstocBlock[] }) {
  if (dades.length === 0) return null

  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
      <Link href="/logistica" className="font-semibold text-red-900 mb-2 flex items-center gap-2 w-fit hover:underline">
        <TriangleAlert size={18} aria-hidden="true" />
        Alertes d&apos;estoc
      </Link>
      <ul className="space-y-1">
        {dades.map((m) => (
          <li key={`${m.tipus}-${m.id}`} className="text-sm text-red-800">
            <strong>{m.nom}</strong>
            {m.estatAlerta === 'Esgotat'
              ? ' — estoc esgotat'
              : ` — estoc baix (${formatNumber(m.estocActual, m.unitat === 'tones' ? 2 : 0)} ${m.unitat})`}
          </li>
        ))}
      </ul>
    </div>
  )
}
