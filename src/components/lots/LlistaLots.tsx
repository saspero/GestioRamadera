'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ArrowRightLeft, Pencil, Trash2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { formatDate } from '@/lib/format'
import { queryKeys } from '@/lib/query/queryKeys'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { PaginacioControls } from '@/components/ui/PaginacioControls'
import { usePaginacio } from '@/hooks/usePaginacio'
import type { LotResum, AnimalDelLot } from '@/types/lots'

/** Valors dels filtres d'animals dins del detall expandit d'un lot. */
type FiltresDetallLot = {
  dib: string
  codiCort: string
  nomZona: string
}

const FILTRES_BUITS: FiltresDetallLot = { dib: '', codiCort: '', nomZona: '' }

type ListaLotsProps = {
  lots: LotResum[]
  potEditar: boolean
  onMoureAnimal: (animalId: number, lotOrigenId: number) => void
  onEditarLot: (lot: LotResum) => void
  onEliminarLot: (lot: LotResum) => void
}

/**
 * Fila expandible d'un únic lot, amb el seu propi useQuery pel
 * detall d'animals — extreta com a component separat perquè cada
 * fila necessita el seu propi hook (React no permet useQuery
 * condicional dins d'un bucle .map() del component pare).
 */
function FilaLot({
  lot,
  potEditar,
  onMoureAnimal,
  onEditarLot,
  onEliminarLot,
}: {
  lot: LotResum
  potEditar: boolean
  onMoureAnimal: (animalId: number, lotOrigenId: number) => void
  onEditarLot: (lot: LotResum) => void
  onEliminarLot: (lot: LotResum) => void
}) {
  const [obert, setObert] = useState(false)
  const [filtres, setFiltres] = useState<FiltresDetallLot>(FILTRES_BUITS)

  const { data: animals, isLoading } = useQuery<AnimalDelLot[]>({
    queryKey: queryKeys.lots.animals(lot.id),
    queryFn: () => fetch(`/api/lots/${lot.id}/animals`).then((res) => res.json()).then((j) => j.animals ?? []),
    enabled: obert,
  })

  /** Opcions de Cort/Cobert derivades de les dades ja carregades d'aquest lot — sense cap crida addicional. */
  const corts = useMemo(
    () => Array.from(new Set((animals ?? []).map((a) => a.codiCort).filter((c): c is string => !!c))).sort(),
    [animals]
  )
  const coberts = useMemo(
    () => Array.from(new Set((animals ?? []).map((a) => a.nomZona).filter((z): z is string => !!z))).sort(),
    [animals]
  )

  const animalsFiltrats = useMemo(() => {
    const dib = filtres.dib.trim().toLowerCase()
    return (animals ?? []).filter((a) => {
      if (dib && !a.dib.toLowerCase().includes(dib)) return false
      if (filtres.codiCort && a.codiCort !== filtres.codiCort) return false
      if (filtres.nomZona && a.nomZona !== filtres.nomZona) return false
      return true
    })
  }, [animals, filtres])

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      <div className="flex items-center gap-2 px-3 py-3">
        <button
          onClick={() => setObert((v) => !v)}
          className="flex-1 flex items-center gap-2 text-left"
        >
          {obert ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          <span className="font-semibold text-gray-900 flex-1">
            {lot.nomLot} <span className="font-normal text-gray-400 text-sm">({lot.nombreAnimals})</span>
          </span>
          <span className="text-xs text-gray-400">{formatDate(lot.dataCreacio)}</span>
        </button>
        {potEditar && (
          <>
            <button
              onClick={() => onEditarLot(lot)}
              className="p-2 text-gray-400 hover:text-primary-600 rounded-lg hover:bg-gray-100 min-h-[36px] min-w-[36px]"
              aria-label={`Editar lot ${lot.nomLot}`}
            >
              <Pencil size={16} />
            </button>
            <button
              onClick={() => onEliminarLot(lot)}
              className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-100 min-h-[36px] min-w-[36px]"
              aria-label={`Eliminar lot ${lot.nomLot}`}
            >
              <Trash2 size={16} />
            </button>
          </>
        )}
      </div>

      {obert && (
        <div className="border-t border-gray-100 px-3 py-2">
          {isLoading ? (
            <p className="text-sm text-gray-400 py-2">Carregant...</p>
          ) : !animals || animals.length === 0 ? (
            <p className="text-sm text-gray-400 py-2">Cap animal actiu en aquest lot.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 py-2">
                <div className="flex-1 min-w-[160px]">
                  <CercadorRapid
                    valor={filtres.dib}
                    onChange={(v) => setFiltres((f) => ({ ...f, dib: v }))}
                    placeholder="Cercar per DIB..."
                  />
                </div>
                <select
                  value={filtres.nomZona}
                  onChange={(e) => setFiltres((f) => ({ ...f, nomZona: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="">Tots els coberts</option>
                  {coberts.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
                <select
                  value={filtres.codiCort}
                  onChange={(e) => setFiltres((f) => ({ ...f, codiCort: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="">Totes les corts</option>
                  {corts.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {animalsFiltrats.length === 0 ? (
                <p className="text-sm text-gray-400 py-2">Cap animal coincideix amb el filtre.</p>
              ) : (
              <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1.5 font-medium">DIB</th>
                  <th className="py-1.5 font-medium">Raça</th>
                  <th className="py-1.5 font-medium">Cobert</th>
                  <th className="py-1.5 font-medium">Cort</th>
                  <th className="py-1.5 font-medium">Des de</th>
                  <th className="py-1.5"></th>
                </tr>
              </thead>
              <tbody>
                {animalsFiltrats.map((animal) => (
                  <tr key={animal.id} className="border-t border-gray-50">
                    <td className="py-1.5 text-gray-900">{animal.dib}</td>
                    <td className="py-1.5 text-gray-600">{animal.nomRaca ?? '—'}</td>
                    <td className="py-1.5 text-gray-600">{animal.nomZona ?? '—'}</td>
                    <td className="py-1.5 text-gray-600">{animal.codiCort ?? '—'}</td>
                    <td className="py-1.5 text-gray-600">
                      {animal.dataEntrada ? formatDate(animal.dataEntrada) : '—'}
                    </td>
                    <td className="py-1.5 text-right">
                      {potEditar && (
                        <button
                          onClick={() => onMoureAnimal(animal.id, lot.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs
                                     bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg"
                        >
                          <ArrowRightLeft size={12} aria-hidden="true" />
                          Moure
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Llista de lots amb detall expandible: en clicar un lot, es
 * carreguen i mostren els seus animals actius.
 *
 * @param props.lots - Llistat de lots amb recompte, ja carregat
 * @param props.potEditar - Si false (rol Treballador), s'amaguen
 * les accions de moure animals
 * @param props.onMoureAnimal - Callback per obrir el modal de
 * moviment amb un animal concret preseleccionat
 * @param props.onEliminarLot - Callback per eliminar un lot
 * (bloquejat pel backend si encara té animals actius)
 * @returns Llista expansible amb el detall d'animals per lot, paginada
 *
 * @remarks PAGINACIÓ: usePaginacio() aplicada al nivell superior
 * (la llista de lots), 25 per pàgina, només al client. El detall
 * d'animals de cada lot expandit NO es pagina — un lot individual
 * rarament té prou animals per necessitar-ho, i paginar-ho també
 * complicaria la UX d'expandir/col·lapsar sense aportar gaire valor.
 * @remarks MIGRACIÓ REACT QUERY: el detall d'animals de cada lot es
 * carrega amb useQuery (queryKeys.lots.animals(lotId)), amb
 * `enabled` lligat a l'estat d'expansió.
 * @remarks Control d'accés: aquest component és de només presentació;
 * la protecció real és a l'endpoint de moviment.
 * @remarks Filtre "Cercar lot" (agost 2026, Bloc 4): filtra la llista
 * de lots pel seu nom, íntegrament al client. Els filtres de
 * DIB/Cort/Cobert viuen dins de cada FilaLot expandida, ja que
 * operen sobre els animals d'un lot concret (dades que només es
 * carreguen quan el lot s'expandeix).
 */
export function LlistaLots({ lots, potEditar, onMoureAnimal, onEditarLot, onEliminarLot }: ListaLotsProps) {
  const [cercaLot, setCercaLot] = useState('')

  const lotsFiltrats = useMemo(() => {
    const terme = cercaLot.trim().toLowerCase()
    return terme ? lots.filter((l) => l.nomLot.toLowerCase().includes(terme)) : lots
  }, [lots, cercaLot])

  const { dadesPagina, paginaActual, totalPagines, totalFiles, paginaAnterior, paginaSeguent } =
    usePaginacio(lotsFiltrats, 25)

  if (lots.length === 0) {
    return (
      <div className="text-center py-10 text-gray-500">
        Encara no hi ha cap lot creat.
      </div>
    )
  }

  return (
    <div>
      <div className="mb-2 max-w-xs">
        <CercadorRapid valor={cercaLot} onChange={setCercaLot} placeholder="Cercar lot..." />
      </div>

      {lotsFiltrats.length === 0 ? (
        <p className="text-center py-10 text-gray-500">Cap lot coincideix amb la cerca.</p>
      ) : (
      <div className="space-y-2">
        {dadesPagina.map((lot) => (
          <FilaLot
            key={lot.id}
            lot={lot}
            potEditar={potEditar}
            onMoureAnimal={onMoureAnimal}
            onEditarLot={onEditarLot}
            onEliminarLot={onEliminarLot}
          />
        ))}
      </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 mt-2">
        <PaginacioControls
          paginaActual={paginaActual}
          totalPagines={totalPagines}
          totalFiles={totalFiles}
          onAnterior={paginaAnterior}
          onSeguent={paginaSeguent}
        />
      </div>
    </div>
  )
}
