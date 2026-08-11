'use client'

import { useState, useMemo, useEffect } from 'react'
import { ArrowRightLeft, ArrowUp, ArrowDown, ArrowUpDown, Ban } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { IndicadorSupressio } from '@/components/shared/IndicadorSupressio'
import { ModalMoureAnimals } from '@/components/lots/ModalMoureAnimals'
import { FiltresAnimalsSelector, type ValorsFiltre } from '@/components/animals/FiltresAnimalsSelector'
import { FitxaAnimalModal } from '@/components/animals/FitxaAnimalModal'
import { ModalBaixaMassiva } from '@/components/animals/ModalBaixaMassiva'
import { PaginacioControls } from '@/components/ui/PaginacioControls'
import { usePaginacio } from '@/hooks/usePaginacio'
import type { AnimalActiu, EstatSalut } from '@/types/db'

const COLORS_SALUT: Record<EstatSalut, string> = {
  Sa: 'bg-green-100 text-green-700',
  'En tractament': 'bg-amber-100 text-amber-700',
  Observació: 'bg-blue-100 text-blue-700',
  Crític: 'bg-red-100 text-red-700',
}

type ColumnaOrdenable = 'dib' | 'nomRaca' | 'nomZona' | 'nomLot' | 'estatSalut' | 'edatDies'
type DireccioOrdre = 'asc' | 'desc'

type TaulaAnimalsProps = {
  animals: AnimalActiu[]
  cerca: string
  onCercaChange: (valor: string) => void
  carregant: boolean
  /** Si false (rol Treballador), s'amaguen la selecció múltiple, les accions de moure i baixa massiva, i el botó de baixa a la fitxa. */
  potMoure: boolean
  /** Callback cridat després d'un moviment o una baixa (individual o massiva) amb èxit, per recarregar el llistat. */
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
 * @param props.animals - Animals a mostrar (ja filtrats pel backend si hi ha cerca de text)
 * @param props.cerca - Valor actual del cercador de DIB
 * @param props.onCercaChange - Callback en canviar el text de cerca
 * @param props.carregant - Indica si s'està carregant una nova cerca
 * @param props.potMoure - Si true, mostra checkboxes, "Moure a lot", "Donar de baixa" i el botó de baixa a la fitxa
 * @param props.onAnimalsMoguts - Callback per recarregar després d'un moviment o una baixa
 * @returns Taula responsive amb filtres, ordenació, paginació i fitxa d'animal
 *
 * @remarks PAGINACIÓ: aplicada amb usePaginacio()
 * (src/hooks/usePaginacio.ts), 25 files per pàgina, NOMÉS al client
 * — el backend ja retorna tot el dataset filtrat per cerca de text;
 * el tall en pàgines es fa sobre `animalsOrdenats` (després de
 * filtres i ordenació). "Seleccionar tots" només selecciona els
 * animals de la pàgina actual, no de tot el dataset filtrat — evita
 * confusió sobre quants animals s'han seleccionat realment quan
 * n'hi ha més d'una pàgina.
 * @remarks Baixa massiva (agost 2026): reutilitza la mateixa selecció
 * (`seleccionats`) que "Moure a un lot" — un cop confirmada, es neteja
 * la selecció igual que fa handleMogut().
 * @remarks Control d'accés: el llistat és visible per als 3 rols.
 * La selecció múltiple, el moviment de lot, la baixa massiva i el
 * botó de baixa a la fitxa només per a Admin i Veterinari —
 * comprovació només visual, els endpoints corresponents tornen a
 * validar el rol.
 * @remarks Filtres Granja/Zona/Lot i ordenació de columnes: es fan
 * ÍNTEGRAMENT AL CLIENT sobre les dades ja carregades — no generen
 * cap petició addicional al backend (docs/08_modul_llistat_actius.md).
 * @remarks Multitenancy: no toca la BD directament; rep les dades
 * ja carregades des de la pàgina pare via GET /api/animals.
 */
export function TaulaAnimals({
  animals,
  cerca,
  onCercaChange,
  carregant,
  potMoure,
  onAnimalsMoguts,
  filtreInicial,
}: TaulaAnimalsProps) {
  const [seleccionats, setSeleccionats] = useState<Set<number>>(new Set())
  const [modalMoureObert, setModalMoureObert] = useState(false)
  const [modalBaixaMassivaObert, setModalBaixaMassivaObert] = useState(false)
  const [filtres, setFiltres] = useState<ValorsFiltre>({
    ubicacioId: null,
    zonaId: null,
    cortId: null,
    lotId: null,
    enSupressio: false,
    ...filtreInicial,
  })
  const [ordre, setOrdre] = useState<{ columna: ColumnaOrdenable; direccio: DireccioOrdre } | null>(null)
  const [animalObertId, setAnimalObertId] = useState<number | null>(null)

  const animalsFiltrats = useMemo(() => {
    return animals.filter((a) => {
      if (filtres.ubicacioId !== null && a.ubicacioId !== filtres.ubicacioId) return false
      if (filtres.zonaId !== null && a.zonaId !== filtres.zonaId) return false
      if (filtres.cortId !== null && a.cortId !== filtres.cortId) return false
      if (filtres.lotId !== null && a.lotId !== filtres.lotId) return false
      if (filtres.enSupressio && !a.enSupressio) return false
      return true
    })
  }, [animals, filtres])

  const animalsOrdenats = useMemo(() => {
    if (!ordre) return animalsFiltrats
    const factor = ordre.direccio === 'asc' ? 1 : -1
    return [...animalsFiltrats].sort((a, b) => {
      const va = a[ordre.columna]
      const vb = b[ordre.columna]
      if (va === null) return 1
      if (vb === null) return -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor
      return String(va).localeCompare(String(vb)) * factor
    })
  }, [animalsFiltrats, ordre])

  const {
    dadesPagina: animalsPagina,
    paginaActual,
    totalPagines,
    totalFiles,
    anarAPagina,
    paginaSeguent,
    paginaAnterior,
  } = usePaginacio(animalsOrdenats, 25)

  // Torna a la pàgina 1 quan canvia la cerca, els filtres o l'ordre,
  // per evitar quedar-se en una pàgina que ja no existeix o que
  // mostra resultats d'un filtre anterior.
  useEffect(() => {
    anarAPagina(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cerca, filtres, ordre])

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

  function toggleSeleccio(animalId: number) {
    setSeleccionats((prev) => {
      const nou = new Set(prev)
      nou.has(animalId) ? nou.delete(animalId) : nou.add(animalId)
      return nou
    })
  }

  function toggleSeleccioTots() {
    setSeleccionats((prev) =>
      animalsPagina.every((a) => prev.has(a.id))
        ? new Set([...prev].filter((id) => !animalsPagina.some((a) => a.id === id)))
        : new Set([...prev, ...animalsPagina.map((a) => a.id)])
    )
  }

  function handleMogut() {
    setSeleccionats(new Set())
    setModalMoureObert(false)
    onAnimalsMoguts()
  }

  function handleBaixaMassivaConfirmada() {
    setSeleccionats(new Set())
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
              onChange={onCercaChange}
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
            {carregant ? (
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
                        onChange={() => toggleSeleccio(animal.id)}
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
        paginaActual={paginaActual}
        totalPagines={totalPagines}
        totalFiles={totalFiles}
        onAnterior={paginaAnterior}
        onSeguent={paginaSeguent}
      />

      {modalMoureObert && (
        <ModalMoureAnimals
          animalIds={Array.from(seleccionats)}
          onTancar={() => setModalMoureObert(false)}
          onMogut={handleMogut}
        />
      )}

      {modalBaixaMassivaObert && (
        <ModalBaixaMassiva
          animals={animals.filter((a) => seleccionats.has(a.id)).map((a) => ({ id: a.id, dib: a.dib }))}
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
