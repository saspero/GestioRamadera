'use client'

import { use } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ConstructorLlistat } from '@/components/llistats/ConstructorLlistat'
import { useDefinicioLlistat } from '@/hooks/useLlistats'

/**
 * Editor d'un llistat desat (docs/17_modul_llistats.md).
 *
 * @remarks Next.js 15: `params` és una Promise fins i tot en un
 * Component Client — es desempaqueta amb `use()` (no es pot fer
 * `await` directament al cos d'un component client).
 */
export default function EditarLlistatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const llistatId = Number(id)
  const { data: llistat } = useDefinicioLlistat(llistatId)

  return (
    <div>
      <Link href="/llistats" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 mb-3">
        <ArrowLeft size={14} /> Llistats
      </Link>
      <h1 className="text-xl font-semibold text-gray-900 mb-4">{llistat?.nom ?? 'Editar llistat'}</h1>
      <ConstructorLlistat llistatId={llistatId} />
    </div>
  )
}
