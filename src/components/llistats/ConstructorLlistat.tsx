'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileSpreadsheet, FileText, Save } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { SelectorOrigen } from '@/components/llistats/SelectorOrigen'
import { SelectorColumnes } from '@/components/llistats/SelectorColumnes'
import { EditorFiltres } from '@/components/llistats/EditorFiltres'
import { PrevisualitzacioLlistat } from '@/components/llistats/PrevisualitzacioLlistat'
import { useCatalegLlistats, useDefinicioLlistat, useDesarLlistat, usePrevisualitzacioLlistat } from '@/hooks/useLlistats'
import { MIDA_EXPORT_MAX } from '@/lib/llistats/catalegCamps'
import { toastError, toastAvis } from '@/lib/toast/toastHelpers'
import type { DefinicioLlistat, FiltreLlistat, OrdreLlistat, OrigenLlistat } from '@/types/llistats'

const MIDA_PAGINA_PREVIA = 20

type ConstructorLlistatProps = {
  /** null = llistat nou; number = editant un llistat desat existent. */
  llistatId: number | null
}

/**
 * Constructor/editor d'un llistat: origen → columnes → filtres →
 * ordenació → previsualització en viu → desar/exportar. Vegeu
 * docs/17_modul_llistats.md per al disseny complet.
 */
export function ConstructorLlistat({ llistatId }: ConstructorLlistatProps) {
  const router = useRouter()
  const { data: catalegs, isLoading: carregantCatalegs } = useCatalegLlistats()
  const { data: llistatDesat } = useDefinicioLlistat(llistatId)
  const desarMutacio = useDesarLlistat(llistatId)

  const [origen, setOrigen] = useState<OrigenLlistat | null>(null)
  const [columnes, setColumnes] = useState<string[]>([])
  const [filtres, setFiltres] = useState<FiltreLlistat[]>([])
  const [ordre, setOrdre] = useState<OrdreLlistat | null>(null)
  const [pagina, setPagina] = useState(1)
  const [modalDesarObert, setModalDesarObert] = useState(false)
  const [exportant, setExportant] = useState<'excel' | 'pdf' | null>(null)

  // Carrega la definició del llistat desat un cop arriba (només un cop, en obrir l'editor).
  useEffect(() => {
    if (llistatDesat) {
      setOrigen(llistatDesat.origen)
      setColumnes(llistatDesat.columnes)
      setFiltres(llistatDesat.filtres)
      setOrdre(llistatDesat.ordre)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llistatDesat?.id])

  const cataleg = origen ? (catalegs?.cataleg[origen] ?? []) : []
  const definicio: DefinicioLlistat = {
    origen: origen ?? 'animals',
    columnes,
    filtres,
    ordre,
  }

  const { data: resultat, isFetching: carregantPrevia } = usePrevisualitzacioLlistat(
    definicio,
    pagina,
    MIDA_PAGINA_PREVIA,
    origen !== null
  )

  function canviarOrigen(nou: OrigenLlistat) {
    if (nou === origen) return
    if (columnes.length > 0 || filtres.length > 0) {
      const confirmat = window.confirm(
        'Canviar l\'origen esborrarà les columnes i filtres seleccionats. Vols continuar?'
      )
      if (!confirmat) return
    }
    setOrigen(nou)
    setColumnes([])
    setFiltres([])
    setOrdre(null)
    setPagina(1)
  }

  function obrirModalDesar() {
    if (columnes.length === 0) {
      toastAvis('Selecciona almenys una columna abans de desar')
      return
    }
    setModalDesarObert(true)
  }

  function confirmarDesar(nom: string, descripcio: string) {
    desarMutacio.mutate(
      { nom, descripcio: descripcio || undefined, origen: definicio.origen, columnes, filtres, ordre },
      {
        onSuccess: (resposta) => {
          setModalDesarObert(false)
          if (!llistatId && resposta.id) {
            router.push(`/llistats/${resposta.id}`)
          }
        },
      }
    )
  }

  // exportarExcel/exportarPdf s'importen dinàmicament (import() dins del
  // handler, no al capçal del fitxer) perquè xlsx i jspdf/jspdf-autotable
  // (~250 kB junts) només es descarreguin en clicar Exportar, no en
  // visitar la pàgina — /llistats ja és una ruta pròpia amb el seu propi
  // chunk, però la previsualització no els necessita per res.
  async function exportar(format: 'excel' | 'pdf') {
    if (columnes.length === 0) {
      toastAvis('Selecciona almenys una columna abans d\'exportar')
      return
    }
    setExportant(format)
    try {
      const res = await fetch('/api/llistats/previsualitzar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...definicio, midaPagina: MIDA_EXPORT_MAX }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en preparar l\'exportació')

      if (json.truncat) {
        toastAvis(`El llistat té més de ${MIDA_EXPORT_MAX} files — s'exporten només les primeres ${MIDA_EXPORT_MAX}.`)
      }

      const capçaleres = columnes.map((clau) => cataleg.find((c) => c.key === clau)?.label ?? clau)
      const files: (string | number | boolean | null)[][] = json.files.map(
        (fila: Record<string, string | number | boolean | null>) => columnes.map((clau) => fila[clau] ?? null)
      )
      const nomFitxer = (llistatDesat?.nom ?? 'llistat').replace(/[^a-zA-Z0-9_-]+/g, '_')

      if (format === 'excel') {
        const { exportarExcel } = await import('@/lib/export/exportarExcel')
        exportarExcel(capçaleres, files, nomFitxer)
      } else {
        const { exportarPdf } = await import('@/lib/export/exportarPdf')
        exportarPdf(llistatDesat?.nom ?? 'Llistat', capçaleres, files, nomFitxer)
      }
    } catch (err) {
      toastError(err, 'Error en exportar el llistat')
    } finally {
      setExportant(null)
    }
  }

  const campsOrdenables = cataleg.filter((c) => c.ordenable !== false)

  return (
    <div className="space-y-8 pb-24">
      <section>
        <h2 className="text-sm font-semibold text-gray-900 mb-1">1. Origen</h2>
        <p className="text-sm text-gray-500 mb-3">Tria l&apos;entitat base: una fila del llistat serà un...</p>
        {carregantCatalegs ? (
          <p className="text-sm text-gray-400">Carregant...</p>
        ) : (
          <SelectorOrigen origens={catalegs?.origens ?? []} seleccionat={origen} onSeleccionar={canviarOrigen} />
        )}
      </section>

      {origen && (
        <>
          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-1">2. Columnes</h2>
            <p className="text-sm text-gray-500 mb-3">Tria quins camps es mostraran, i en quin ordre.</p>
            <SelectorColumnes cataleg={cataleg} seleccionades={columnes} onCanviar={setColumnes} />
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-1">3. Filtres</h2>
            <p className="text-sm text-gray-500 mb-3">Opcional. Tots els filtres es combinen amb &quot;i&quot;.</p>
            <EditorFiltres cataleg={cataleg} filtres={filtres} onCanviar={setFiltres} />
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-1">4. Ordenació</h2>
            <div className="flex items-center gap-2">
              <select
                value={ordre?.camp ?? ''}
                onChange={(e) =>
                  setOrdre(e.target.value ? { camp: e.target.value, direccio: ordre?.direccio ?? 'asc' } : null)
                }
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
              >
                <option value="">Per defecte</option>
                {campsOrdenables.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
              {ordre && (
                <select
                  value={ordre.direccio}
                  onChange={(e) => setOrdre({ ...ordre, direccio: e.target.value as 'asc' | 'desc' })}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="asc">Ascendent</option>
                  <option value="desc">Descendent</option>
                </select>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-1">Previsualització</h2>
            <PrevisualitzacioLlistat
              columnes={columnes}
              cataleg={cataleg}
              resultat={resultat}
              carregant={carregantPrevia}
              pagina={pagina}
              midaPagina={MIDA_PAGINA_PREVIA}
              onCanviarPagina={setPagina}
            />
          </section>
        </>
      )}

      {origen && (
        <div className="fixed bottom-0 left-0 right-0 md:left-64 bg-white border-t border-gray-200 px-4 py-3 flex justify-end gap-2 z-10">
          <button
            onClick={() => exportar('excel')}
            disabled={exportant !== null || columnes.length === 0}
            className="flex items-center gap-1.5 px-4 py-2.5 text-gray-700 hover:bg-gray-100 font-medium rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet size={16} /> {exportant === 'excel' ? 'Exportant...' : 'Exportar Excel'}
          </button>
          <button
            onClick={() => exportar('pdf')}
            disabled={exportant !== null || columnes.length === 0}
            className="flex items-center gap-1.5 px-4 py-2.5 text-gray-700 hover:bg-gray-100 font-medium rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileText size={16} /> {exportant === 'pdf' ? 'Exportant...' : 'Exportar PDF'}
          </button>
          <button
            onClick={obrirModalDesar}
            disabled={columnes.length === 0}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save size={16} /> {llistatId ? 'Desar canvis' : 'Desar llistat'}
          </button>
        </div>
      )}

      {modalDesarObert && (
        <ModalDesarLlistat
          nomInicial={llistatDesat?.nom ?? ''}
          descripcioInicial={llistatDesat?.descripcio ?? ''}
          desant={desarMutacio.isPending}
          onTancar={() => setModalDesarObert(false)}
          onConfirmar={confirmarDesar}
        />
      )}
    </div>
  )
}

function ModalDesarLlistat({
  nomInicial,
  descripcioInicial,
  desant,
  onTancar,
  onConfirmar,
}: {
  nomInicial: string
  descripcioInicial: string
  desant: boolean
  onTancar: () => void
  onConfirmar: (nom: string, descripcio: string) => void
}) {
  const [nom, setNom] = useState(nomInicial)
  const [descripcio, setDescripcio] = useState(descripcioInicial)

  const peu = (
    <>
      <button onClick={onTancar} className="px-4 py-2.5 text-gray-700 hover:bg-gray-100 font-medium rounded-lg min-h-[44px]">
        Cancel·lar
      </button>
      <button
        onClick={() => nom.trim() && onConfirmar(nom.trim(), descripcio.trim())}
        disabled={!nom.trim() || desant}
        className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {desant ? 'Desant...' : 'Desar'}
      </button>
    </>
  )

  return (
    <Modal titol="Desar llistat" onTancar={onTancar} peu={peu}>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nom *</label>
          <input
            type="text"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            autoFocus
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Descripció <span className="font-normal text-gray-400">(opcional)</span>
          </label>
          <textarea
            value={descripcio}
            onChange={(e) => setDescripcio(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>
      </div>
    </Modal>
  )
}
