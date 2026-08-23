'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ConstructorLlistat } from '@/components/llistats/ConstructorLlistat'

/**
 * Constructor d'un llistat nou (docs/17_modul_llistats.md).
 */
export default function NouLlistatPage() {
  return (
    <div>
      <Link href="/llistats" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 mb-3">
        <ArrowLeft size={14} /> Llistats
      </Link>
      <h1 className="text-xl font-semibold text-gray-900 mb-4">Nou llistat</h1>
      <ConstructorLlistat llistatId={null} />
    </div>
  )
}
