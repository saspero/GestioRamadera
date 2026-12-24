'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { TaulaEstoc } from '@/components/logistica/TaulaEstoc'
import { TaulaHistorialConsums } from '@/components/logistica/TaulaHistorialConsums'
import { ModalConsumMassiu } from '@/components/logistica/ModalConsumMassiu'
import { ModalSitja } from '@/components/logistica/ModalSitja'
import { ModalMagatzem } from '@/components/logistica/ModalMagatzem'
import { ModalTipusPinso } from '@/components/logistica/ModalTipusPinso'
import { ModalTipusMagatzem } from '@/components/logistica/ModalTipusMagatzem'
import { ModalEntradaEstoc } from '@/components/logistica/ModalEntradaEstoc'
import { TaulaTipusPinso } from '@/components/logistica/TaulaTipusPinso'
import { TaulaTipusMagatzem } from '@/components/logistica/TaulaTipusMagatzem'
import { useInfraestructura } from '@/hooks/useInfraestructura'
import { useSessio } from '@/lib/session/SessioContext'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type {
  EstocMagatzemComplet,
  Sitja,
  MagatzemFarratge,
  TipusPinso,
  TipusMagatzem,
} from '@/types/logistica'

type Vista = 'estoc' | 'catalegs' | 'historial'

const PESTANYES: { vista: Vista; etiqueta: string }[] = [
  { vista: 'estoc', etiqueta: 'Estoc' },
  { vista: 'catalegs', etiqueta: 'Catàlegs' },
  { vista: 'historial', etiqueta: 'Historial' },
]

const BOTO_PRINCIPAL =
  'flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg min-h-[44px]'
const BOTO_SECUNDARI =
  'flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium rounded-lg min-h-[44px]'

/** DELETE genèric amb el missatge d'error que torna l'API (p. ex. 409 si encara hi ha consums). */
async function eliminar(url: string, errorPerDefecte: string) {
  const res = await fetch(url, { method: 'DELETE' })
  if (!res.ok) {
    const json = await res.json().catch(() => ({}))
    throw new Error(json.error ?? errorPerDefecte)
  }
}

/**
 * Pàgina del mòdul Magatzems: pinso a les sitges, i farratge, palla i
 * llet en pols als magatzems.
 *
 * @remarks Fase 6 del replantejament (desembre 2026): de sis pestanyes
 * a tres.
 * - **Estoc:** una sola taula amb totes les sitges i magatzems
 *   (abans "Control d'Estoc" i "Magatzems" les mostraven per separat),
 *   amb els botons per registrar consums i entrades i crear-ne de nous.
 * - **Catàlegs:** tipus de pinso i tipus de magatzem a la mateixa
 *   pestanya. S'elimina el catàleg de "Tipus de Llet", que no estava
 *   vinculat a res: la llet en pols és un tipus de magatzem, i el
 *   consum per nau es registra com qualsevol altre consum.
 * - **Historial:** sense canvis.
 * @remarks Control d'accés: Admin i Treballador. Veterinari no hi té
 * accés. Deshabilitar o activar un espai és exclusiu d'Admin.
 */
export default function MagatzemsPage() {
  const { rol } = useSessio()
  const potGestionar = rol === 'Admin' || rol === 'Treballador'
  const { ubicacions } = useInfraestructura()
  const queryClient = useQueryClient()

  const [vista, setVista] = useState<Vista>('estoc')
  const [modalConsumObert, setModalConsumObert] = useState(false)
  const [modalEntradaObert, setModalEntradaObert] = useState(false)
  const [modalSitja, setModalSitja] = useState<{ existent?: Sitja } | null>(null)
  const [modalMagatzem, setModalMagatzem] = useState<{ existent?: MagatzemFarratge } | null>(null)
  const [modalTipusPinso, setModalTipusPinso] = useState<{ existent?: TipusPinso } | null>(null)
  const [modalTipusMagatzem, setModalTipusMagatzem] = useState<{ existent?: TipusMagatzem } | null>(null)

  const { data: estoc = [], isLoading: carregantEstoc } = useQuery<EstocMagatzemComplet[]>({
    queryKey: queryKeys.logistica.estoc,
    queryFn: () => fetch('/api/logistica/estoc').then((res) => res.json()).then((j) => j.estoc),
    enabled: vista === 'estoc',
  })

  // Fitxes completes, per obrir el modal d'edició des de la taula d'estoc.
  const { data: sitges = [] } = useQuery<Sitja[]>({
    queryKey: queryKeys.logistica.sitges,
    queryFn: () => fetch('/api/logistica/sitges').then((res) => res.json()).then((j) => j.sitges),
    enabled: vista === 'estoc' && potGestionar,
  })

  const { data: magatzems = [] } = useQuery<MagatzemFarratge[]>({
    queryKey: queryKeys.logistica.magatzems,
    queryFn: () => fetch('/api/logistica/magatzems').then((res) => res.json()).then((j) => j.magatzems),
    enabled: vista === 'estoc' && potGestionar,
  })

  const { data: tipusPinso = [], isLoading: carregantTipusPinso } = useQuery<TipusPinso[]>({
    queryKey: queryKeys.logistica.tipusPinso,
    queryFn: () => fetch('/api/logistica/tipus-pinso').then((res) => res.json()).then((j) => j.tipusPinso),
    enabled: vista === 'catalegs',
  })

  const { data: tipusMagatzem = [], isLoading: carregantTipusMagatzem } = useQuery<TipusMagatzem[]>({
    queryKey: queryKeys.logistica.tipusMagatzem,
    queryFn: () => fetch('/api/logistica/tipus-magatzem').then((res) => res.json()).then((j) => j.tipusMagatzem),
    enabled: vista === 'catalegs',
  })

  const mutacioCanviarEstat = useMutation({
    mutationFn: async (item: EstocMagatzemComplet) => {
      const nouEstat = item.estat === 'Actiu' ? 'Deshabilitat' : 'Actiu'
      const res = await fetch(`/api/logistica/estoc/${item.tipus}/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estat: nouEstat }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error(json.error ?? 'Error en canviar l\'estat')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.sitges })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.catalegs })
      toastExit('Estat actualitzat')
    },
    onError: (err) => toastError(err, 'Error en canviar l\'estat'),
  })

  const mutacioEliminarEspai = useMutation({
    mutationFn: (item: EstocMagatzemComplet) =>
      eliminar(
        `/api/logistica/${item.tipus === 'sitja' ? 'sitges' : 'magatzems'}/${item.id}`,
        item.tipus === 'sitja' ? 'Error en eliminar la sitja' : 'Error en eliminar el magatzem'
      ),
    onSuccess: (_res, item) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.sitges })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.catalegs })
      toastExit(item.tipus === 'sitja' ? 'Sitja eliminada' : 'Magatzem eliminat')
    },
    onError: (err) => toastError(err, 'Error en eliminar'),
  })

  const mutacioEliminarTipusPinso = useMutation({
    mutationFn: (id: number) => eliminar(`/api/logistica/tipus-pinso/${id}`, 'Error en eliminar el tipus de pinso'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusPinso })
      toastExit('Tipus de pinso eliminat del catàleg')
    },
    onError: (err) => toastError(err, 'Error en eliminar el tipus de pinso'),
  })

  const mutacioEliminarTipusMagatzem = useMutation({
    mutationFn: (id: number) =>
      eliminar(`/api/logistica/tipus-magatzem/${id}`, 'Error en eliminar el tipus de magatzem'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusMagatzem })
      toastExit('Tipus de magatzem eliminat del catàleg')
    },
    onError: (err) => toastError(err, 'Error en eliminar el tipus de magatzem'),
  })

  function handleEditarEspai(item: EstocMagatzemComplet) {
    if (item.tipus === 'sitja') {
      const sitja = sitges.find((s) => s.id === item.id)
      if (sitja) setModalSitja({ existent: sitja })
    } else {
      const magatzem = magatzems.find((m) => m.id === item.id)
      if (magatzem) setModalMagatzem({ existent: magatzem })
    }
  }

  function handleEliminarEspai(item: EstocMagatzemComplet) {
    const que = item.tipus === 'sitja' ? 'la sitja' : 'el magatzem'
    if (confirm(`Segur que vols eliminar ${que} "${item.nom}"?`)) mutacioEliminarEspai.mutate(item)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold text-gray-900">Magatzems</h1>

        {potGestionar && vista === 'estoc' && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setModalConsumObert(true)} className={`${BOTO_PRINCIPAL} sm:order-last`}>
              <Plus size={18} aria-hidden="true" />
              Registrar consum
            </button>
            <button onClick={() => setModalSitja({})} className={BOTO_SECUNDARI}>
              <Plus size={18} aria-hidden="true" />
              Nova sitja
            </button>
            <button onClick={() => setModalMagatzem({})} className={BOTO_SECUNDARI}>
              <Plus size={18} aria-hidden="true" />
              Nou magatzem
            </button>
            <button onClick={() => setModalEntradaObert(true)} className={BOTO_SECUNDARI}>
              <Plus size={18} aria-hidden="true" />
              Registrar entrada
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-2 border-b border-gray-200 overflow-x-auto" role="tablist">
        {PESTANYES.map((p) => (
          <button
            key={p.vista}
            role="tab"
            aria-selected={vista === p.vista}
            onClick={() => setVista(p.vista)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
              vista === p.vista
                ? 'border-primary-600 text-primary-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {p.etiqueta}
          </button>
        ))}
      </div>

      {vista === 'estoc' && (
        <TaulaEstoc
          estoc={estoc}
          carregant={carregantEstoc}
          potEditar={potGestionar}
          potCanviarEstat={rol === 'Admin'}
          onEditar={handleEditarEspai}
          onEliminar={handleEliminarEspai}
          onCanviarEstat={(item) => mutacioCanviarEstat.mutate(item)}
        />
      )}

      {vista === 'catalegs' && (
        <div className="space-y-6">
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Tipus de pinso</h2>
                <p className="text-sm text-gray-500">El pinso que es pot posar a les sitges.</p>
              </div>
              {potGestionar && (
                <button onClick={() => setModalTipusPinso({})} className={BOTO_SECUNDARI}>
                  <Plus size={18} aria-hidden="true" />
                  Nou tipus de pinso
                </button>
              )}
            </div>
            <TaulaTipusPinso
              tipusPinso={tipusPinso}
              carregant={carregantTipusPinso}
              potGestionar={potGestionar}
              onEditar={(t) => setModalTipusPinso({ existent: t })}
              onEliminar={(t) => {
                if (confirm(`Segur que vols eliminar "${t.nom}" del catàleg de tipus de pinso?`))
                  mutacioEliminarTipusPinso.mutate(t.id)
              }}
            />
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Tipus de magatzem</h2>
                <p className="text-sm text-gray-500">Què es guarda a cada magatzem: palla, farratge, llet en pols…</p>
              </div>
              {potGestionar && (
                <button onClick={() => setModalTipusMagatzem({})} className={BOTO_SECUNDARI}>
                  <Plus size={18} aria-hidden="true" />
                  Nou tipus de magatzem
                </button>
              )}
            </div>
            <TaulaTipusMagatzem
              tipusMagatzem={tipusMagatzem}
              carregant={carregantTipusMagatzem}
              potGestionar={potGestionar}
              onEditar={(t) => setModalTipusMagatzem({ existent: t })}
              onEliminar={(t) => {
                if (confirm(`Segur que vols eliminar "${t.nom}" del catàleg de tipus de magatzem?`))
                  mutacioEliminarTipusMagatzem.mutate(t.id)
              }}
            />
          </section>
        </div>
      )}

      {vista === 'historial' && <TaulaHistorialConsums />}

      {modalConsumObert && (
        <ModalConsumMassiu
          onTancar={() => setModalConsumObert(false)}
          onRegistrat={() => setModalConsumObert(false)}
        />
      )}

      {modalEntradaObert && (
        <ModalEntradaEstoc
          onTancar={() => setModalEntradaObert(false)}
          onRegistrat={() => setModalEntradaObert(false)}
        />
      )}

      {modalSitja && (
        <ModalSitja
          sitjaExistent={modalSitja.existent}
          onTancar={() => setModalSitja(null)}
          onSalvat={() => setModalSitja(null)}
        />
      )}

      {modalMagatzem && (
        <ModalMagatzem
          magatzemExistent={modalMagatzem.existent}
          ubicacions={ubicacions}
          onTancar={() => setModalMagatzem(null)}
          onSalvat={() => setModalMagatzem(null)}
        />
      )}

      {modalTipusPinso && (
        <ModalTipusPinso
          tipusExistent={modalTipusPinso.existent}
          onTancar={() => setModalTipusPinso(null)}
          onSalvat={() => setModalTipusPinso(null)}
        />
      )}

      {modalTipusMagatzem && (
        <ModalTipusMagatzem
          tipusExistent={modalTipusMagatzem.existent}
          onTancar={() => setModalTipusMagatzem(null)}
          onSalvat={() => setModalTipusMagatzem(null)}
        />
      )}
    </div>
  )
}
