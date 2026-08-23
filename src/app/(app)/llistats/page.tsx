'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { TaulaLlistatsDesats } from '@/components/llistats/TaulaLlistatsDesats'
import { Modal } from '@/components/ui/Modal'
import { ModalAccions } from '@/components/ui/ModalAccions'
import { useLlistatsDesats, useEliminarLlistat } from '@/hooks/useLlistats'
import { MIDA_EXPORT_MAX } from '@/lib/llistats/catalegCamps'
import { toastError, toastAvis } from '@/lib/toast/toastHelpers'
import type { LlistatResum } from '@/types/llistats'

/**
 * Pàgina principal del mòdul Llistats: taula de llistats desats, amb
 * exportació directa i accés a l'editor (docs/17_modul_llistats.md).
 *
 * @remarks Control d'accés: Admin i Veterinari. Aquesta comprovació és
 * només visual (menuItems.ts) — el control real és a cada endpoint
 * d'/api/llistats/**.
 */
export default function LlistatsPage() {
  const { data: llistats = [], isLoading } = useLlistatsDesats()
  const eliminarMutacio = useEliminarLlistat()
  const [aEliminar, setAEliminar] = useState<LlistatResum | null>(null)

  async function exportar(llistat: LlistatResum, format: 'excel' | 'pdf') {
    try {
      const res = await fetch(`/api/llistats/${llistat.id}`)
      const definicio = await res.json()
      if (!res.ok) throw new Error('Error en carregar el llistat')

      const previa = await fetch('/api/llistats/previsualitzar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origen: definicio.origen,
          columnes: definicio.columnes,
          filtres: definicio.filtres,
          ordre: definicio.ordre,
          midaPagina: MIDA_EXPORT_MAX,
        }),
      })
      const json = await previa.json()
      if (!previa.ok) throw new Error(json.error ?? 'Error en preparar l\'exportació')

      if (json.truncat) {
        toastAvis(`El llistat té més de ${MIDA_EXPORT_MAX} files — s'exporten només les primeres ${MIDA_EXPORT_MAX}.`)
      }

      const catalegRes = await fetch('/api/llistats/catalegs')
      const catalegJson = await catalegRes.json()
      const cataleg = catalegJson.cataleg[definicio.origen] ?? []
      const capçaleres = definicio.columnes.map(
        (clau: string) => cataleg.find((c: { key: string }) => c.key === clau)?.label ?? clau
      )
      const files = json.files.map((fila: Record<string, string | number | boolean | null>) =>
        definicio.columnes.map((clau: string) => fila[clau] ?? null)
      )
      const nomFitxer = llistat.nom.replace(/[^a-zA-Z0-9_-]+/g, '_')

      if (format === 'excel') {
        const { exportarExcel } = await import('@/lib/export/exportarExcel')
        exportarExcel(capçaleres, files, nomFitxer)
      } else {
        const { exportarPdf } = await import('@/lib/export/exportarPdf')
        exportarPdf(llistat.nom, capçaleres, files, nomFitxer)
      }
    } catch (err) {
      toastError(err, 'Error en exportar el llistat')
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Llistats</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Informes personalitzables amb dades d&apos;animals, sanitari i estoc, exportables a Excel i PDF.
          </p>
        </div>
        <Link
          href="/llistats/nou"
          className="flex items-center gap-1.5 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg min-h-[44px]"
        >
          <Plus size={16} /> Nou llistat
        </Link>
      </div>

      <TaulaLlistatsDesats
        llistats={llistats}
        carregant={isLoading}
        onEliminar={setAEliminar}
        onExportar={exportar}
      />

      {aEliminar && (
        <Modal
          titol="Eliminar llistat"
          onTancar={() => setAEliminar(null)}
          peu={
            <ModalAccions
              onCancelar={() => setAEliminar(null)}
              onConfirmar={() => {
                eliminarMutacio.mutate(aEliminar.id)
                setAEliminar(null)
              }}
              textConfirmar="Eliminar"
              textEnviant="Eliminant..."
              enviant={eliminarMutacio.isPending}
              variant="perill"
            />
          }
        >
          <p className="text-sm text-gray-600">
            Segur que vols eliminar &quot;{aEliminar.nom}&quot;? Aquesta acció no es pot desfer.
          </p>
        </Modal>
      )}
    </div>
  )
}
