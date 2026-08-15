import Link from 'next/link'
import { formatNumber } from '@/lib/format'
import type { LotActiuBlock } from '@/types/dashboard'

/**
 * Taula de resum dels lots actius (només els 5 amb l'entrada més
 * recent — veure getLotsActius): nombre d'animals, dies transcorreguts
 * des de l'entrada a la granja dels seus animals i consum mitjà de
 * pinso (repartiment proporcional per animal actiu a la zona, veure
 * documentació de getLotsActius a src/lib/db/queries/dashboard.ts).
 *
 * @param props.dades - Array de blocs de lots actius
 * @returns Taula responsive amb els lots, o missatge si no n'hi ha cap
 *
 * @remarks Control d'accés: visible per als 3 rols (Admin, Veterinari,
 * Treballador), filtrat prèviament al backend.
 * @remarks Títol-enllaç (agost 2026): el títol porta sempre al mòdul
 * Lots, per veure'ls tots (aquí només es mostren els 5 més recents).
 */
export function LotsActiusTable({ dades }: { dades: LotActiuBlock[] }) {
  if (dades.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <Link href="/lots" className="font-semibold text-gray-900 mb-2 block w-fit hover:text-primary-700 hover:underline">
          Lots actius
        </Link>
        <p className="text-sm text-gray-500">No hi ha lots actius actualment.</p>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <Link href="/lots" className="font-semibold text-gray-900 mb-3 block w-fit hover:text-primary-700 hover:underline">
        Lots actius
      </Link>
      <div className="overflow-x-auto -mx-4 px-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="pb-2 pr-4 font-medium">Lot</th>
              <th className="pb-2 pr-4 font-medium text-right">Animals</th>
              <th className="pb-2 pr-4 font-medium text-right">Dies</th>
              <th className="pb-2 font-medium text-right">Consum (kg/dia)</th>
            </tr>
          </thead>
          <tbody>
            {dades.map((lot) => (
              <tr key={lot.lotId} className="border-b border-gray-50 last:border-0">
                <td className="py-2 pr-4 text-gray-900 font-medium">{lot.nomLot}</td>
                <td className="py-2 pr-4 text-right text-gray-700">
                  {formatNumber(lot.nombreAnimals)}
                </td>
                <td className="py-2 pr-4 text-right text-gray-700">
                  {formatNumber(lot.diesDesDeEntrada)}
                </td>
                <td className="py-2 text-right text-gray-700">
                  {lot.consumMitjaKgDia !== null
                    ? `${formatNumber(lot.consumMitjaKgDia, 2)} kg`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
