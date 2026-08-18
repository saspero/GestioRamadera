'use client'

import { useState, useEffect } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { ArrowRightLeft, ArrowUp, ArrowDown, ArrowUpDown, Ban } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { IndicadorSupressio } from '@/components/shared/IndicadorSupressio'
import { ModalMoureAnimals } from '@/components/lots/ModalMoureAnimals'
import { FiltresAnimalsSelector, type ValorsFiltre } from '@/components/animals/FiltresAnimalsSelector'
import { FitxaAnimalModal } from '@/components/animals/FitxaAnimalModal'
import { ModalBaixaMassiva } from '@/components/animals/ModalBaixaMassiva'
import { PaginacioControls } from '@/components/ui/PaginacioControls'
import { queryKeys } from '@/lib/query/queryKeys'
import type { AnimalActiu, EstatSalut } from '@/types/db'

const COLORS_SALUT: Record<EstatSalut, string> = {
  Sa: 'bg-green-100 text-green-700',
  'En tractament': 'bg-amber-100 text-amber-700',
  Observació: 'bg-blue-100 text-blue-700',
  Crític: 'bg-red-100 text-red-700',
}

const MIDA_PAGINA = 25

type ColumnaOrdenable = 'dib' | 'nomRaca' | 'nomZona' | 'nomLot' | 'estatSalut' | 'edatDies'
type DireccioOrdre = 'asc' | 'desc'

type TaulaAnimalsProps = {
  /** Si false (rol Treballador), s'amaguen la selecció múltiple, les accions de moure i baixa massiva, i el botó de baixa a la fitxa. */
  potMoure: boolean
  /** Callback cridat després d'un moviment o una baixa (individual o massiva) amb èxit. No cal per refrescar el llistat (les mutacions ja invaliden queryKeys.animals.all), es manté per si el pare vol reaccionar-hi. */
  onAnimalsMoguts: () => void
  /** Valors de filtre a preseleccionar en muntar (ex. arribant des del Dashboard amb ?filtre=supressio). */
  filtreInicial?: Partial<ValorsFiltre>
}

/**
 * Taula del llistat d'animals actius amb cercador, filtres en
 * cascada (Granja/Cobert/Cort/Lot), ordenació de columnes, paginació,
 * selecció múltiple per moure a un lot o donar de baixa en massa
 * (venda a escorxador), i obertura de la fitxa completa en clicar
 * una fila.
 *
 * @param props.potMoure - Si true, mostra checkboxes, "Moure a lot", "Donar de baixa" i el botó de baixa a la fitxa
 * @param props.onAnimalsMoguts - Callback per si el pare vol reaccionar a un moviment/baixa
 * @returns Taula responsive amb cercador, filtres, ordenació, paginació real i fitxa d'animal
 *
 * @remarks PAGINACIÓ REAL (agost 2026, FIX): abans es carregava TOT
 * el dataset del tenant i es paginava/filtrava/ordenava íntegrament
 * al navegador (usePaginacio). Amb centenars/milers d'animals això
 * penalitzava tant el servidor (query sense LIMIT) com el payload de
 * xarxa cap a mòbils a peu de granja. Ara cerca, filtres, ordre i
 * paginació es resolen tots al backend (GET /api/animals?pagina=...,
 * vegeu src/lib/db/queries/animals.ts:getAnimalsActiusPaginat) —
 * aquest component és autònom, fa la seva pròpia petició i ja no rep
 * `animals`/`carregant` per props.
 * @remarks Selecció múltiple entre pàgines: com que cada pàgina és
 * ara una petició diferent (no un tall en memòria d'un array
 * complet), `seleccionats` guarda un Map id→dib (no només els ids) —
 * així un animal seleccionat a la pàgina 1 segueix disponible per a
 * "Donar de baixa" encara que l'usuari hagi navegat a la pàgina 2 i
 * els seus dades ja no estiguin carregades en memòria.
 * "Seleccionar tots" només afecta els animals de la pàgina actual.
 * @remarks Control d'accés: el llistat és visible per als 3 rols.
 * La selecció múltiple, el moviment de lot, la baixa massiva i el
 * botó de baixa a la fitxa només per a Admin i Veterinari —
 * comprovació només visual, els endpoints corresponents tornen a
 * validar el rol.
 * @remarks Multitenancy: no toca la BD directament; delega a
 * GET /api/animals, aïllat via queryTenant/search_path al backend.
 */
export function TaulaAnimals({ potMoure, onAnimalsMoguts, filtreInicial }: TaulaAnimalsProps) {
  const [seleccionats, setSeleccionats] = useState<Map<number, string>>(new Map())
  const [modalMoureObert, setModalMoureObert] = useState(false)
  const [modalBaixaMassivaObert, setModalBaixaMassivaObert] = useState(false)
  const [cerca, setCerca] = useState('')
  const [cercaDebounced, setCercaDebounced] = useState('')
  const [filtres, setFiltres] = useState<ValorsFiltre>({
    ubicacioId: null,
    zonaId: null,
    cortId: null,
    lotId: null,
    enSupressio: false,
    ...filtreInicial,
  })
  const [ordre, setOrdre] = useState<{ columna: ColumnaOrdenable; direccio: DireccioOrdre } | null>(null)
  const [pagina, setPagina] = useState(1)
  const [animalObertId, setAnimalObertId] = useState<number | null>(null)

  useEffect(() => {
    const timeout = setTimeout(() => setCercaDebounced(cerca), 250)
    return () => clearTimeout(timeout)
  }, [cerca])

  // Torna a la pàgina 1 quan canvia la cerca, els filtres o l'ordre,
  // per evitar quedar-se en una pàgina que ja no existeix o que
  // mostra resultats d'un filtre anterior.
  useEffect(() => {
    setPagina(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cercaDebounced, filtres, ordre])

  const queryParams = {
    cerca: cercaDebounced,
    ubicacioId: filtres.ubicacioId,
    zonaId: filtres.zonaId,
    cortId: filtres.cortId,
    lotId: filtres.lotId,
    enSupressio: filtres.enSupressio,
    ordreCol: ordre?.columna ?? null,
    ordreDir: ordre?.direccio ?? ('asc' as DireccioOrdre),
    pagina,
    midaPagina: MIDA_PAGINA,
  }

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.animals.llistatPaginat(queryParams),
    queryFn: () => {
      const sp = new URLSearchParams()
      sp.set('pagina', String(pagina))
      sp.set('midaPagina', String(MIDA_PAGINA))
      if (cercaDebounced) sp.set('cerca', cercaDebounced)
      if (filtres.ubicacioId !== null) sp.set('ubicacioId', String(filtres.ubicacioId))
      if (filtres.zonaId !== null) sp.set('zonaId', String(filtres.zonaId))
      if (filtres.cortId !== null) sp.set('cortId', String(filtres.cortId))
      if (filtres.lotId !== null) sp.set('lotId', String(filtres.lotId))
      if (filtres.enSupressio) sp.set('enSupressio', 'true')
      if (ordre) {
        sp.set('ordreCol', ordre.columna)
        sp.set('ordreDir', ordre.direccio)
      }
      return fetch(`/api/animals?${sp.toString()}`).then((res) => res.json())
    },
    placeholderData: keepPreviousData,
  })

  const animalsPagina: AnimalActiu[] = data?.animals ?? []
  const totalFiles: number = data?.total ?? 0
  const totalPagines = Math.max(1, Math.ceil(totalFiles / MIDA_PAGINA))

  function handleOrdenar(columna: ColumnaOrdenable) {
    setOrdre((prev) => {
      if (prev?.columna !== columna) return { columna, direccio: 'asc' }
      if (prev.direccio === 'asc') return { columna, direccio: 'desc' }
      return null
    })
  }

  function IconaOrdre({ columna }: { columna: ColumnaOrdenable }) {
    if (ordre?.columna !== columna) return <ArrowUpDown size={12} className="text-gray-300" />
    return ordre.direccio === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
  }

  function toggleSeleccio(animal: AnimalActiu) {
    setSeleccionats((prev) => {
      const nou = new Map(prev)
      nou.has(animal.id) ? nou.delete(animal.id) : nou.set(animal.id, animal.dib)
      return nou
    })
  }

  function toggleSeleccioTots() {
    setSeleccionats((prev) => {
      const totsMarcats = animalsPagina.every((a) => prev.has(a.id))
      const nou = new Map(prev)
      for (const a of animalsPagina) {
        totsMarcats ? nou.delete(a.id) : nou.set(a.id, a.dib)
      }
      return nou
    })
  }

  function handleMogut() {
    setSeleccionats(new Map())
    setModalMoureObert(false)
    onAnimalsMoguts()
  }

  function handleBaixaMassivaConfirmada() {
    setSeleccionats(new Map())
    setModalBaixaMassivaObert(false)
    onAnimalsMoguts()
  }

  const capçaleres: { key: ColumnaOrdenable; label: string; alinea?: 'right' }[] = [
    { key: 'dib', label: 'DIB' },
    { key: 'nomRaca', label: 'Raça' },
    { key: 'nomZona', label: 'Cobert' },
    { key: 'nomLot', label: 'Lot / Cort' },
    { key: 'estatSalut', label: 'Estat de salut' },
    { key: 'edatDies', label: 'Edat (dies)', alinea: 'right' },
  ]

  const totsSeleccionatsPagina =
    animalsPagina.length > 0 && animalsPagina.every((a) => seleccionats.has(a.id))

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      <div className="p-4 border-b border-gray-100 space-y-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex-1 min-w-[200px]">
            <CercadorRapid
              valor={cerca}
              onChange={setCerca}
              placeholder="Cercar per DIB..."
            />
          </div>
          {potMoure && seleccionats.size > 0 && (
            <>
              <button
                onClick={() => setModalMoureObert(true)}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-primary-600 hover:bg-primary-700
                           text-white font-medium rounded-lg min-h-[40px]"
              >
                <ArrowRightLeft size={16} aria-hidden="true" />
                Moure {seleccionats.size === 1 ? '1 animal' : `${seleccionats.size} animals`} a un lot
              </button>
              <button
                onClick={() => setModalBaixaMassivaObert(true)}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-red-600 hover:bg-red-700
                           text-white font-medium rounded-lg min-h-[40px]"
              >
                <Ban size={16} aria-hidden="true" />
                Donar de baixa {seleccionats.size === 1 ? '1 animal' : `${seleccionats.size} animals`}
              </button>
            </>
          )}
        </div>
        <FiltresAnimalsSelector valors={filtres} onChange={setFiltres} />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
              {potMoure && (
                <th className="px-4 py-2 w-8">
                  <input
                    type="checkbox"
                    checked={totsSeleccionatsPagina}
                    onChange={toggleSeleccioTots}
                    aria-label="Seleccionar tots els d'aquesta pàgina"
                  />
                </th>
              )}
              {capçaleres.map((c) => (
                <th key={c.key} className={`px-4 py-2 font-medium ${c.alinea === 'right' ? 'text-right' : ''}`}>
                  <button
                    onClick={() => handleOrdenar(c.key)}
                    className={`inline-flex items-center gap-1 hover:text-gray-900 ${c.alinea === 'right' ? 'flex-row-reverse' : ''}`}
                  >
                    {c.label}
                    <IconaOrdre columna={c.key} />
                  </button>
                </th>
              ))}
              <th className="px-4 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={potMoure ? 8 : 7} className="px-4 py-6 text-center text-gray-500">
                  Carregant...
                </td>
              </tr>
            ) : animalsPagina.length === 0 ? (
              <tr>
                <td colSpan={potMoure ? 8 : 7} className="px-4 py-6 text-center text-gray-500">
                  {cerca ? 'Cap animal coincideix amb la cerca.' : 'No hi ha animals actius.'}
                </td>
              </tr>
            ) : (
              animalsPagina.map((animal) => (
                <tr
                  key={animal.id}
                  className="border-b border-gray-50 last:border-0 hover:bg-gray-50 cursor-pointer"
                  onClick={() => setAnimalObertId(animal.id)}
                >
                  {potMoure && (
                    <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={seleccionats.has(animal.id)}
                        onChange={() => toggleSeleccio(animal)}
                        aria-label={`Seleccionar ${animal.dib}`}
                      />
                    </td>
                  )}
                  <td className="px-4 py-2.5 font-medium text-gray-900">{animal.dib}</td>
                  <td className="px-4 py-2.5 text-gray-700">{animal.nomRaca ?? '—'}</td>
                  <td className="px-4 py-2.5 text-gray-700">{animal.nomZona ?? '—'}</td>
                  <td className="px-4 py-2.5 text-gray-700">
                    {animal.nomLot ?? '—'}
                    {animal.codiCort && (
                      <span className="text-gray-400"> · {animal.codiCort}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${COLORS_SALUT[animal.estatSalut]}`}
                    >
                      {animal.estatSalut}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right text-gray-700">
                    {animal.edatDies !== null ? formatNumber(animal.edatDies) : '—'}
                  </td>
                  <td className="px-4 py-2.5">
                    {animal.enSupressio && <IndicadorSupressio />}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaginacioControls
        paginaActual={pagina}
        totalPagines={totalPagines}
        totalFiles={totalFiles}
        onAnterior={() => setPagina((p) => Math.max(1, p - 1))}
        onSeguent={() => setPagina((p) => Math.min(totalPagines, p + 1))}
      />

      {modalMoureObert && (
        <ModalMoureAnimals
          animalIds={Array.from(seleccionats.keys())}
          onTancar={() => setModalMoureObert(false)}
          onMogut={handleMogut}
        />
      )}

      {modalBaixaMassivaObert && (
        <ModalBaixaMassiva
          animals={Array.from(seleccionats, ([id, dib]) => ({ id, dib }))}
          onTancar={() => setModalBaixaMassivaObert(false)}
          onConfirmada={handleBaixaMassivaConfirmada}
        />
      )}

      {animalObertId !== null && (
        <FitxaAnimalModal
          animalId={animalObertId}
          potDonarBaixa={potMoure}
          onTancar={() => setAnimalObertId(null)}
          onBaixaRegistrada={onAnimalsMoguts}
        />
      )}
    </div>
  )
}
