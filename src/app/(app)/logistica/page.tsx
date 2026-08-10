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
import { ModalTipusLlet } from '@/components/logistica/ModalTipusLlet'
import { ModalEntradaEstoc } from '@/components/logistica/ModalEntradaEstoc'
import { TaulaSitgesMagatzems } from '@/components/logistica/TaulaSitgesMagatzems'
import { TaulaTipusPinso } from '@/components/logistica/TaulaTipusPinso'
import { TaulaTipusMagatzem } from '@/components/logistica/TaulaTipusMagatzem'
import { TaulaTipusLlet } from '@/components/logistica/TaulaTipusLlet'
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
  TipusLlet,
} from '@/types/logistica'

type Vista = 'estoc' | 'historial' | 'magatzems' | 'tipus-pinso' | 'tipus-magatzem' | 'tipus-llet'

/**
 * Pàgina del mòdul Magatzems (fins juliol 2026, "Logística i
 * Farratges"): Control d'Estoc, gestió de Sitges/Magatzems, catàleg
 * de Tipus de Pinso, catàleg de Tipus de Magatzem, i catàleg de
 * Tipus de Llet.
 *
 * @returns Pàgina amb selector de vista i les taules/modals corresponents
 *
 * @remarks RECONSTRUÏT juliol 2026 arran d'un reinici de l'entorn de
 * treball — verificar contra el repositori abans de pujar.
 * @remarks Model de Magatzems ACTUALITZAT (migració
 * 14_migracio_magatzems_granja_directa.sql, decisió confirmada amb
 * l'usuari): vinculats directament a una granja (`ubicacioId`), no
 * a una zona/cobert. Tipus com a catàleg tancat (`tipusMagatzemId`),
 * no text lliure. Noves pestanyes "Tipus de Magatzem" i "Tipus de
 * Llet" (aquesta última NO vinculada a cap magatzem, pensada per a
 * un futur mòdul de costos de vedells mamons).
 * @remarks Control d'accés: Admin i Treballador. Veterinari sense
 * accés en absolut a tot el mòdul. El toggle d'estat a Control
 * d'Estoc segueix sent exclusiu d'Admin.
 */
export default function MagatzemsPage() {
  const { rol } = useSessio()
  const potGestionar = rol === 'Admin' || rol === 'Treballador'
  const { ubicacions } = useInfraestructura()
  const queryClient = useQueryClient()

  const [vista, setVista] = useState<Vista>('estoc')

  const mutacioCanviarEstat = useMutation({
    mutationFn: async (item: EstocMagatzemComplet) => {
      const nouEstat = item.estat === 'Actiu' ? 'Deshabilitat' : 'Actiu'
      const res = await fetch(`/api/logistica/estoc/${item.tipus}/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estat: nouEstat }),
      })
      if (!res.ok) {
        const json = await res.json()
        throw new Error(json.error ?? 'Error en canviar l\'estat')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.catalegs })
      toastExit('Estat actualitzat')
    },
    onError: (err) => toastError(err, 'Error en canviar l\'estat'),
  })

  const mutacioEliminarSitja = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/logistica/sitges/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const json = await res.json()
        throw new Error(json.error ?? 'Error en eliminar la sitja')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.sitges })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      toastExit('Sitja eliminada')
    },
    onError: (err) => toastError(err, 'Error en eliminar la sitja'),
  })

  const mutacioEliminarMagatzem = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/logistica/magatzems/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const json = await res.json()
        throw new Error(json.error ?? 'Error en eliminar el magatzem')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.magatzems })
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.estoc })
      toastExit('Magatzem eliminat')
    },
    onError: (err) => toastError(err, 'Error en eliminar el magatzem'),
  })

  const mutacioEliminarTipusPinso = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/logistica/tipus-pinso/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const json = await res.json()
        throw new Error(json.error ?? 'Error en eliminar el tipus de pinso')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusPinso })
      toastExit('Tipus de pinso eliminat del catàleg')
    },
    onError: (err) => toastError(err, 'Error en eliminar el tipus de pinso'),
  })

  const mutacioEliminarTipusMagatzem = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/logistica/tipus-magatzem/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const json = await res.json()
        throw new Error(json.error ?? 'Error en eliminar el tipus de magatzem')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusMagatzem })
      toastExit('Tipus de magatzem eliminat del catàleg')
    },
    onError: (err) => toastError(err, 'Error en eliminar el tipus de magatzem'),
  })

  const mutacioEliminarTipusLlet = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/logistica/tipus-llet/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const json = await res.json()
        throw new Error(json.error ?? 'Error en eliminar el tipus de llet')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.logistica.tipusLlet })
      toastExit('Tipus de llet eliminat del catàleg')
    },
    onError: (err) => toastError(err, 'Error en eliminar el tipus de llet'),
  })

  function handleEliminarSitja(s: Sitja) {
    if (confirm(`Segur que vols eliminar la sitja "${s.nom}"?`)) mutacioEliminarSitja.mutate(s.id)
  }
  function handleEliminarMagatzem(m: MagatzemFarratge) {
    if (confirm(`Segur que vols eliminar el magatzem "${m.nom}"?`)) mutacioEliminarMagatzem.mutate(m.id)
  }
  function handleEliminarTipusPinso(t: TipusPinso) {
    if (confirm(`Segur que vols eliminar "${t.nom}" del catàleg de tipus de pinso?`)) mutacioEliminarTipusPinso.mutate(t.id)
  }
  function handleEliminarTipusMagatzem(t: TipusMagatzem) {
    if (confirm(`Segur que vols eliminar "${t.nom}" del catàleg de tipus de magatzem?`)) mutacioEliminarTipusMagatzem.mutate(t.id)
  }
  function handleEliminarTipusLlet(t: TipusLlet) {
    if (confirm(`Segur que vols eliminar "${t.nom}" del catàleg de tipus de llet?`)) mutacioEliminarTipusLlet.mutate(t.id)
  }

  const [modalConsumObert, setModalConsumObert] = useState(false)
  const [modalEntradaObert, setModalEntradaObert] = useState(false)
  const [modalSitja, setModalSitja] = useState<{ existent?: Sitja } | null>(null)
  const [modalMagatzem, setModalMagatzem] = useState<{ existent?: MagatzemFarratge } | null>(null)
  const [modalTipusPinso, setModalTipusPinso] = useState<{ existent?: TipusPinso } | null>(null)
  const [modalTipusMagatzem, setModalTipusMagatzem] = useState<{ existent?: TipusMagatzem } | null>(null)
  const [modalTipusLlet, setModalTipusLlet] = useState<{ existent?: TipusLlet } | null>(null)

  const { data: estoc = [], isLoading: carregantEstoc } = useQuery<EstocMagatzemComplet[]>({
    queryKey: queryKeys.logistica.estoc,
    queryFn: () => fetch('/api/logistica/estoc').then((res) => res.json()).then((j) => j.estoc),
    enabled: vista === 'estoc',
  })

  const { data: sitges = [] } = useQuery<Sitja[]>({
    queryKey: queryKeys.logistica.sitges,
    queryFn: () => fetch('/api/logistica/sitges').then((res) => res.json()).then((j) => j.sitges),
    enabled: vista === 'magatzems',
  })

  const { data: magatzems = [] } = useQuery<MagatzemFarratge[]>({
    queryKey: queryKeys.logistica.magatzems,
    queryFn: () => fetch('/api/logistica/magatzems').then((res) => res.json()).then((j) => j.magatzems),
    enabled: vista === 'magatzems',
  })

  const { data: tipusPinso = [], isLoading: carregantTipusPinso } = useQuery<TipusPinso[]>({
    queryKey: queryKeys.logistica.tipusPinso,
    queryFn: () => fetch('/api/logistica/tipus-pinso').then((res) => res.json()).then((j) => j.tipusPinso),
    enabled: vista === 'tipus-pinso',
  })

  const { data: tipusMagatzem = [], isLoading: carregantTipusMagatzem } = useQuery<TipusMagatzem[]>({
    queryKey: queryKeys.logistica.tipusMagatzem,
    queryFn: () => fetch('/api/logistica/tipus-magatzem').then((res) => res.json()).then((j) => j.tipusMagatzem),
    enabled: vista === 'tipus-magatzem',
  })

  const { data: tipusLlet = [], isLoading: carregantTipusLlet } = useQuery<TipusLlet[]>({
    queryKey: queryKeys.logistica.tipusLlet,
    queryFn: () => fetch('/api/logistica/tipus-llet').then((res) => res.json()).then((j) => j.tipusLlet),
    enabled: vista === 'tipus-llet',
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold text-gray-900">Magatzems</h1>

        {potGestionar && vista === 'estoc' && (
          <button
            onClick={() => setModalConsumObert(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700
                       text-white font-medium rounded-lg min-h-[44px]"
          >
            <Plus size={18} aria-hidden="true" />
            Registrar consum
          </button>
        )}

        {potGestionar && vista === 'magatzems' && (
          <div className="flex gap-2">
            <button
              onClick={() => setModalEntradaObert(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300
                         hover:bg-gray-50 text-gray-700 font-medium rounded-lg min-h-[44px]"
            >
              <Plus size={18} aria-hidden="true" />
              Registrar entrada
            </button>
            <button
              onClick={() => setModalSitja({})}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300
                         hover:bg-gray-50 text-gray-700 font-medium rounded-lg min-h-[44px]"
            >
              <Plus size={18} aria-hidden="true" />
              Nova sitja
            </button>
            <button
              onClick={() => setModalMagatzem({})}
              className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700
                         text-white font-medium rounded-lg min-h-[44px]"
            >
              <Plus size={18} aria-hidden="true" />
              Nou magatzem
            </button>
          </div>
        )}

        {potGestionar && vista === 'tipus-pinso' && (
          <button
            onClick={() => setModalTipusPinso({})}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700
                       text-white font-medium rounded-lg min-h-[44px]"
          >
            <Plus size={18} aria-hidden="true" />
            Nou tipus de pinso
          </button>
        )}

        {potGestionar && vista === 'tipus-magatzem' && (
          <button
            onClick={() => setModalTipusMagatzem({})}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700
                       text-white font-medium rounded-lg min-h-[44px]"
          >
            <Plus size={18} aria-hidden="true" />
            Nou tipus de magatzem
          </button>
        )}

        {potGestionar && vista === 'tipus-llet' && (
          <button
            onClick={() => setModalTipusLlet({})}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700
                       text-white font-medium rounded-lg min-h-[44px]"
          >
            <Plus size={18} aria-hidden="true" />
            Nou tipus de llet
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-gray-200 overflow-x-auto">
        <button
          onClick={() => setVista('estoc')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${vista === 'estoc' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Control d&apos;Estoc
        </button>
        <button
          onClick={() => setVista('magatzems')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${vista === 'magatzems' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Magatzems
        </button>
        <button
          onClick={() => setVista('tipus-pinso')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${vista === 'tipus-pinso' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Tipus de Pinso
        </button>
        <button
          onClick={() => setVista('tipus-magatzem')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${vista === 'tipus-magatzem' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Tipus de Magatzem
        </button>
        <button
          onClick={() => setVista('tipus-llet')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${vista === 'tipus-llet' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Tipus de Llet
        </button>
        <button
          onClick={() => setVista('historial')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${vista === 'historial' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Historial
        </button>
      </div>

      {vista === 'estoc' && (
        <TaulaEstoc
          estoc={estoc}
          carregant={carregantEstoc}
          potGestionar={rol === 'Admin'}
          onCanviarEstat={(item) => mutacioCanviarEstat.mutate(item)}
        />
      )}

      {vista === 'historial' && <TaulaHistorialConsums />}

      {vista === 'magatzems' && (
        <TaulaSitgesMagatzems
          sitges={sitges}
          magatzems={magatzems}
          potGestionar={potGestionar}
          onEditarSitja={(s) => setModalSitja({ existent: s })}
          onEditarMagatzem={(m) => setModalMagatzem({ existent: m })}
          onEliminarSitja={handleEliminarSitja}
          onEliminarMagatzem={handleEliminarMagatzem}
        />
      )}

      {vista === 'tipus-pinso' && (
        <TaulaTipusPinso
          tipusPinso={tipusPinso}
          carregant={carregantTipusPinso}
          potGestionar={potGestionar}
          onEditar={(t) => setModalTipusPinso({ existent: t })}
          onEliminar={handleEliminarTipusPinso}
        />
      )}

      {vista === 'tipus-magatzem' && (
        <TaulaTipusMagatzem
          tipusMagatzem={tipusMagatzem}
          carregant={carregantTipusMagatzem}
          potGestionar={potGestionar}
          onEditar={(t) => setModalTipusMagatzem({ existent: t })}
          onEliminar={handleEliminarTipusMagatzem}
        />
      )}

      {vista === 'tipus-llet' && (
        <TaulaTipusLlet
          tipusLlet={tipusLlet}
          carregant={carregantTipusLlet}
          potGestionar={potGestionar}
          onEditar={(t) => setModalTipusLlet({ existent: t })}
          onEliminar={handleEliminarTipusLlet}
        />
      )}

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

      {modalTipusLlet && (
        <ModalTipusLlet
          tipusExistent={modalTipusLlet.existent}
          onTancar={() => setModalTipusLlet(null)}
          onSalvat={() => setModalTipusLlet(null)}
        />
      )}
    </div>
  )
}
