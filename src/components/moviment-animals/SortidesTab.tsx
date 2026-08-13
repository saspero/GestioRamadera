'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X, ChevronDown, ChevronUp } from 'lucide-react'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { ModalRegistrarSortida } from '@/components/moviment-animals/ModalRegistrarSortida'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { AnimalActiu } from '@/types/db'
import type { FiltresAnimals } from '@/types/animals-extra'

type TipusSortida = 'Baixa' | 'Escorxador' | 'Abarrar'
type ModeSeleccio = 'lot' | 'granja' | 'nau' | 'dib'

type SortidaAbarrarPendent = {
  animalId: number
  dib: string
  lotId: number | null
  nomLot: string | null
  dataBaixa: string
  pesEntradaKg: number | null
  pesSortidaKg: number | null
  preuKgFinsLlindar: number | null
  preuKgMesLlindar: number | null
  llindarKg: number
}

type FilaEscorxador = { pesViuKg: string; pesCanalKg: string }
type FilaAbarrar = { pesEntradaKg: string; pesSortidaKg: string }

/**
 * Pestanya "Sortides" de Moviment Animals: primer es tria el tipus
 * de sortida (Baixa/Escorxador/Abarrar), i per a Escorxador i Abarrar
 * es pot seleccionar tot un lot, una granja o una nau senceres, o bé
 * anar afegint animals un a un pel DIB — totes les opcions es poden
 * combinar (triar un lot i després afegir-hi o treure'n animals
 * individualment). Baixa (mort) es manté individual, DIB a DIB, ja
 * que les morts es registren a mesura que es detecten, no en lot
 * (decisió confirmada amb l'usuari, docs/16_modul_moviment_animals.md).
 *
 * @remarks Visible només per a Admin/Veterinari — gating fet al pare.
 * @remarks Abarrar: el pes d'entrada de cada animal es prellindat amb
 * el darrer pes registrat (AnimalActiu.ultimPesKg) — decisió
 * confirmada amb l'usuari ("el pes entrada ha d'agafar el que ja
 * tenim registrat") — però queda editable per si cal corregir-lo.
 */
export function SortidesTab() {
  const [tipus, setTipus] = useState<TipusSortida>('Escorxador')

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(['Baixa', 'Escorxador', 'Abarrar'] as TipusSortida[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTipus(t)}
            className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${tipus === t ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tipus === 'Baixa' ? <SortidaBaixaIndividual /> : <SortidaMassivaForm tipus={tipus} />}

      <SortidesAbarrarPendents />
    </div>
  )
}

/** Baixa (mort): flux individual, cerca pel DIB i un únic animal a la vegada. */
function SortidaBaixaIndividual() {
  const [cerca, setCerca] = useState('')
  const [animalSeleccionat, setAnimalSeleccionat] = useState<AnimalActiu | null>(null)

  const { data: animals = [] } = useQuery<AnimalActiu[]>({
    queryKey: queryKeys.animals.llistat(''),
    queryFn: () => fetch('/api/animals').then((res) => res.json()).then((j) => j.animals ?? []),
  })

  const cercaNormalitzada = cerca.trim().toLowerCase()
  const resultats =
    cercaNormalitzada.length > 0
      ? animals.filter((a) => a.dib.toLowerCase().includes(cercaNormalitzada)).slice(0, 8)
      : []

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
      <h2 className="text-sm font-semibold text-gray-900">Donar de baixa un animal</h2>
      <CercadorRapid valor={cerca} onChange={setCerca} placeholder="Cerca l'animal pel DIB..." />

      {resultats.length > 0 && (
        <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 overflow-hidden">
          {resultats.map((animal) => (
            <button
              key={animal.id}
              type="button"
              onClick={() => {
                setAnimalSeleccionat(animal)
                setCerca('')
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-gray-50"
            >
              <p className="font-medium text-gray-900">{animal.dib}</p>
              <p className="text-xs text-gray-500">{animal.codiCort ?? animal.nomZona ?? 'Sense assignar'}</p>
            </button>
          ))}
        </div>
      )}

      {cercaNormalitzada.length > 0 && resultats.length === 0 && (
        <p className="text-sm text-gray-400">Cap animal trobat amb aquest DIB.</p>
      )}

      {animalSeleccionat && (
        <ModalRegistrarSortida
          animalId={animalSeleccionat.id}
          animalDib={animalSeleccionat.dib}
          onTancar={() => setAnimalSeleccionat(null)}
          onCompletat={() => setAnimalSeleccionat(null)}
        />
      )}
    </div>
  )
}

/** Escorxador / Abarrar: selecció per lot, granja, nau o DIB, amb formulari massiu inline. */
function SortidaMassivaForm({ tipus }: { tipus: 'Escorxador' | 'Abarrar' }) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<ModeSeleccio>('lot')
  const [grupId, setGrupId] = useState<number | ''>('')
  const [cercaDib, setCercaDib] = useState('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [dataBaixa, setDataBaixa] = useState(new Date().toISOString().slice(0, 10))

  const [filesEscorxador, setFilesEscorxador] = useState<Record<number, FilaEscorxador>>({})
  const [filesAbarrar, setFilesAbarrar] = useState<Record<number, FilaAbarrar>>({})
  const [mostrarSeleccionats, setMostrarSeleccionats] = useState(true)

  const [preuKg, setPreuKg] = useState('')
  const [costTransport, setCostTransport] = useState('')
  const [compradorEscorxador, setCompradorEscorxador] = useState('')
  const [llindarKg, setLlindarKg] = useState('100')
  const [preuKgFinsLlindar, setPreuKgFinsLlindar] = useState('')
  const [preuKgMesLlindar, setPreuKgMesLlindar] = useState('')
  const [pesSortidaMitjaKg, setPesSortidaMitjaKg] = useState('')

  const { data: animals = [] } = useQuery<AnimalActiu[]>({
    queryKey: queryKeys.animals.llistat(''),
    queryFn: () => fetch('/api/animals').then((res) => res.json()).then((j) => j.animals ?? []),
  })
  const { data: filtres = { ubicacions: [], zones: [], corts: [], lots: [] } } = useQuery<FiltresAnimals>({
    queryKey: queryKeys.animals.filtres,
    queryFn: () => fetch('/api/animals/filtres').then((res) => res.json()),
  })

  const animalsPerId = useMemo(() => new Map(animals.map((a) => [a.id, a])), [animals])

  function afegirAnimals(ids: number[]) {
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])))
    if (tipus === 'Abarrar') {
      setFilesAbarrar((prev) => {
        const nou = { ...prev }
        for (const id of ids) {
          if (!nou[id]) {
            const pesRegistrat = animalsPerId.get(id)?.ultimPesKg
            nou[id] = { pesEntradaKg: pesRegistrat != null ? String(pesRegistrat) : '', pesSortidaKg: '' }
          }
        }
        return nou
      })
    } else {
      setFilesEscorxador((prev) => {
        const nou = { ...prev }
        for (const id of ids) {
          if (!nou[id]) nou[id] = { pesViuKg: '', pesCanalKg: '' }
        }
        return nou
      })
    }
  }

  function treureAnimal(id: number) {
    setSelectedIds((prev) => prev.filter((x) => x !== id))
  }

  /** Aplica el pes de sortida mitjà introduït a TOTS els animals seleccionats — les files individuals segueixen editables després. */
  function aplicarPesSortidaMitja() {
    if (!pesSortidaMitjaKg.trim()) return
    setFilesAbarrar((prev) => {
      const nou = { ...prev }
      for (const id of selectedIds) {
        nou[id] = { pesEntradaKg: nou[id]?.pesEntradaKg ?? '', pesSortidaKg: pesSortidaMitjaKg }
      }
      return nou
    })
  }

  function handleGrupChange(camp: 'lotId' | 'ubicacioId' | 'zonaId', value: string) {
    const id = value ? Number(value) : ''
    setGrupId(id)
    if (id === '') return
    const ids = animals.filter((a) => a[camp] === id).map((a) => a.id)
    afegirAnimals(ids)
  }

  const cercaNormalitzada = cercaDib.trim().toLowerCase()
  const resultatsDib =
    cercaNormalitzada.length > 0
      ? animals
          .filter((a) => a.dib.toLowerCase().includes(cercaNormalitzada) && !selectedIds.includes(a.id))
          .slice(0, 8)
      : []

  const animalsSeleccionats = selectedIds
    .map((id) => animalsPerId.get(id))
    .filter((a): a is AnimalActiu => !!a)
    .sort((a, b) => a.dib.localeCompare(b.dib))

  const potConfirmar =
    selectedIds.length > 0 &&
    dataBaixa.trim() !== '' &&
    (tipus === 'Escorxador'
      ? preuKg.trim() !== '' && selectedIds.every((id) => filesEscorxador[id]?.pesViuKg.trim())
      : true)

  const mutacio = useMutation({
    mutationFn: async () => {
      if (tipus === 'Escorxador') {
        const res = await fetch('/api/animals/baixa-massiva', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dataBaixa,
            preuKg: Number(preuKg),
            costTransport: costTransport.trim() ? Number(costTransport) : undefined,
            compradorEscorxador: compradorEscorxador.trim() || undefined,
            animals: selectedIds.map((id) => ({
              animalId: id,
              pesViuKg: Number(filesEscorxador[id]?.pesViuKg),
              pesCanalKg: filesEscorxador[id]?.pesCanalKg.trim()
                ? Number(filesEscorxador[id].pesCanalKg)
                : undefined,
            })),
          }),
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error ?? 'Error en registrar les sortides')
        return json
      }

      const res = await fetch('/api/animals/abarrar-massiva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataBaixa,
          preuKgFinsLlindar: preuKgFinsLlindar.trim() ? Number(preuKgFinsLlindar) : undefined,
          preuKgMesLlindar: preuKgMesLlindar.trim() ? Number(preuKgMesLlindar) : undefined,
          llindarKg: llindarKg.trim() ? Number(llindarKg) : undefined,
          animals: selectedIds.map((id) => ({
            animalId: id,
            pesEntradaKg: filesAbarrar[id]?.pesEntradaKg.trim()
              ? Number(filesAbarrar[id].pesEntradaKg)
              : undefined,
            pesSortidaKg: filesAbarrar[id]?.pesSortidaKg.trim()
              ? Number(filesAbarrar[id].pesSortidaKg)
              : undefined,
          })),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en registrar les sortides')
      return json
    },
    onSuccess: (json: { nombreDonatsBaixa: number }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.sortidesPendents })
      queryClient.invalidateQueries({ queryKey: queryKeys.lots.all })
      toastExit(
        `${json.nombreDonatsBaixa} sortida${json.nombreDonatsBaixa === 1 ? '' : 's'} registrada${json.nombreDonatsBaixa === 1 ? '' : 's'}`
      )
      setSelectedIds([])
      setFilesEscorxador({})
      setFilesAbarrar({})
      setGrupId('')
      setPesSortidaMitjaKg('')
    },
    onError: (err) => toastError(err, 'Error en registrar les sortides'),
  })

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900">Seleccionar animals</h2>
        <div className="flex gap-2 flex-wrap">
          {(
            [
              { id: 'lot', label: 'Per lot' },
              { id: 'granja', label: 'Per granja' },
              { id: 'nau', label: 'Per nau' },
              { id: 'dib', label: 'Per DIB' },
            ] as { id: ModeSeleccio; label: string }[]
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id)
                setGrupId('')
              }}
              className={`px-3 py-2 rounded-lg text-sm font-medium ${mode === m.id ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === 'lot' && (
          <select
            value={grupId}
            onChange={(e) => handleGrupChange('lotId', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          >
            <option value="">Selecciona un lot</option>
            {filtres.lots.map((l) => (
              <option key={l.id} value={l.id}>{l.nom}</option>
            ))}
          </select>
        )}

        {mode === 'granja' && (
          <select
            value={grupId}
            onChange={(e) => handleGrupChange('ubicacioId', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          >
            <option value="">Selecciona una granja</option>
            {filtres.ubicacions.map((u) => (
              <option key={u.id} value={u.id}>{u.nom}</option>
            ))}
          </select>
        )}

        {mode === 'nau' && (
          <select
            value={grupId}
            onChange={(e) => handleGrupChange('zonaId', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          >
            <option value="">Selecciona una nau</option>
            {filtres.zones.map((z) => (
              <option key={z.id} value={z.id}>{z.nom}</option>
            ))}
          </select>
        )}

        {mode === 'dib' && (
          <div className="space-y-2">
            <CercadorRapid valor={cercaDib} onChange={setCercaDib} placeholder="Cerca pel DIB per afegir-lo..." />
            {resultatsDib.length > 0 && (
              <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 overflow-hidden">
                {resultatsDib.map((animal) => (
                  <button
                    key={animal.id}
                    type="button"
                    onClick={() => {
                      afegirAnimals([animal.id])
                      setCercaDib('')
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-gray-50"
                  >
                    <p className="font-medium text-gray-900">{animal.dib}</p>
                    <p className="text-xs text-gray-500">{animal.codiCort ?? animal.nomZona ?? 'Sense assignar'}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {animalsSeleccionats.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
          <button
            type="button"
            onClick={() => setMostrarSeleccionats((prev) => !prev)}
            className="w-full flex items-center justify-between text-sm font-semibold text-gray-900"
          >
            Animals seleccionats ({animalsSeleccionats.length})
            {mostrarSeleccionats ? (
              <ChevronUp size={16} aria-hidden="true" />
            ) : (
              <ChevronDown size={16} aria-hidden="true" />
            )}
          </button>

          {mostrarSeleccionats && (
            <>
              {tipus === 'Abarrar' && (
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Pes de sortida mitjà (kg)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={pesSortidaMitjaKg}
                      onChange={(e) => setPesSortidaMitjaKg(e.target.value)}
                      placeholder="Aplica el mateix pes a tots els vedells"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={aplicarPesSortidaMitja}
                    disabled={!pesSortidaMitjaKg.trim()}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium
                               rounded-lg min-h-[42px] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Aplicar a tots
                  </button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-100">
                      <th className="py-1.5 pr-2">DIB</th>
                      {tipus === 'Escorxador' ? (
                        <>
                          <th className="py-1.5 pr-2">Pes viu (kg) *</th>
                          <th className="py-1.5 pr-2">Pes canal (kg)</th>
                        </>
                      ) : (
                        <>
                          <th className="py-1.5 pr-2">Pes entrada (kg)</th>
                          <th className="py-1.5 pr-2">Pes sortida (kg)</th>
                        </>
                      )}
                      <th className="py-1.5 w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {animalsSeleccionats.map((animal) => (
                      <tr key={animal.id} className="border-t border-gray-50">
                        <td className="py-1.5 pr-2 font-medium text-gray-900">{animal.dib}</td>
                        {tipus === 'Escorxador' ? (
                          <>
                            <td className="py-1.5 pr-2">
                              <input
                                type="number"
                                step="0.01"
                                value={filesEscorxador[animal.id]?.pesViuKg ?? ''}
                                onChange={(e) =>
                                  setFilesEscorxador((prev) => ({
                                    ...prev,
                                    [animal.id]: { ...prev[animal.id], pesViuKg: e.target.value, pesCanalKg: prev[animal.id]?.pesCanalKg ?? '' },
                                  }))
                                }
                                className="w-24 px-2 py-1 border border-gray-300 rounded-md"
                              />
                            </td>
                            <td className="py-1.5 pr-2">
                              <input
                                type="number"
                                step="0.01"
                                value={filesEscorxador[animal.id]?.pesCanalKg ?? ''}
                                onChange={(e) =>
                                  setFilesEscorxador((prev) => ({
                                    ...prev,
                                    [animal.id]: { ...prev[animal.id], pesCanalKg: e.target.value, pesViuKg: prev[animal.id]?.pesViuKg ?? '' },
                                  }))
                                }
                                className="w-24 px-2 py-1 border border-gray-300 rounded-md"
                              />
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-1.5 pr-2">
                              <input
                                type="number"
                                step="0.01"
                                value={filesAbarrar[animal.id]?.pesEntradaKg ?? ''}
                                onChange={(e) =>
                                  setFilesAbarrar((prev) => ({
                                    ...prev,
                                    [animal.id]: { ...prev[animal.id], pesEntradaKg: e.target.value, pesSortidaKg: prev[animal.id]?.pesSortidaKg ?? '' },
                                  }))
                                }
                                className="w-24 px-2 py-1 border border-gray-300 rounded-md"
                              />
                            </td>
                            <td className="py-1.5 pr-2">
                              <input
                                type="number"
                                step="0.01"
                                value={filesAbarrar[animal.id]?.pesSortidaKg ?? ''}
                                onChange={(e) =>
                                  setFilesAbarrar((prev) => ({
                                    ...prev,
                                    [animal.id]: { ...prev[animal.id], pesSortidaKg: e.target.value, pesEntradaKg: prev[animal.id]?.pesEntradaKg ?? '' },
                                  }))
                                }
                                placeholder="Opcional"
                                className="w-24 px-2 py-1 border border-gray-300 rounded-md"
                              />
                            </td>
                          </>
                        )}
                        <td className="py-1.5">
                          <button
                            type="button"
                            onClick={() => treureAnimal(animal.id)}
                            className="text-gray-400 hover:text-red-600"
                            aria-label={`Treure ${animal.dib}`}
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {tipus === 'Abarrar' && (
                <p className="text-xs text-gray-400">
                  El pes d&apos;entrada es prellindat amb el darrer pes registrat de cada animal — es pot corregir. Tots els camps de pes i preu són opcionals, es poden completar més tard.
                </p>
              )}
            </>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900">Dades de la sortida</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Data de sortida *</label>
          <input
            type="date"
            value={dataBaixa}
            onChange={(e) => setDataBaixa(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          />
        </div>

        {tipus === 'Escorxador' ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preu per kg (€) *</label>
              <input
                type="number"
                step="0.01"
                value={preuKg}
                onChange={(e) => setPreuKg(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cost de transport (€)</label>
              <input
                type="number"
                step="0.01"
                value={costTransport}
                onChange={(e) => setCostTransport(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Comprador / Escorxador</label>
              <input
                type="text"
                value={compradorEscorxador}
                onChange={(e) => setCompradorEscorxador(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Llindar (kg)</label>
              <input
                type="number"
                step="0.01"
                value={llindarKg}
                onChange={(e) => setLlindarKg(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg fins llindar (€)</label>
              <input
                type="number"
                step="0.01"
                value={preuKgFinsLlindar}
                onChange={(e) => setPreuKgFinsLlindar(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg per sobre (€)</label>
              <input
                type="number"
                step="0.01"
                value={preuKgMesLlindar}
                onChange={(e) => setPreuKgMesLlindar(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
          </div>
        )}

        {mutacio.isError && (
          <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
            {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
          </p>
        )}

        <button
          type="button"
          onClick={() => mutacio.mutate()}
          disabled={!potConfirmar || mutacio.isPending}
          className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium
                     rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {mutacio.isPending
            ? 'Registrant...'
            : `Registrar sortida${selectedIds.length === 1 ? '' : 's'} (${selectedIds.length})`}
        </button>
      </div>
    </div>
  )
}

/**
 * Sortides d'Abarrar pendents de completar, agrupades per lot — cada
 * grup es pot completar d'un cop amb un preu mitjà per a tot el lot
 * (Preu/kg fins i per sobre del llindar), en lloc de fer-ho animal
 * per animal. El pes de sortida segueix sent propi de cada animal,
 * però es pot editar directament a la mateixa taula.
 */
function SortidesAbarrarPendents() {
  const { data: sortidesPendents = [] } = useQuery<SortidaAbarrarPendent[]>({
    queryKey: queryKeys.animals.sortidesPendents,
    queryFn: () => fetch('/api/animals/sortides-pendents').then((res) => res.json()).then((j) => j.sortides ?? []),
  })

  if (sortidesPendents.length === 0) return null

  const grups = new Map<string, SortidaAbarrarPendent[]>()
  for (const s of sortidesPendents) {
    const clau = s.lotId !== null ? String(s.lotId) : 'sense-lot'
    grups.set(clau, [...(grups.get(clau) ?? []), s])
  }

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-gray-900">
        Sortides d&apos;Abarrar pendents de completar ({sortidesPendents.length})
      </h2>
      {Array.from(grups.entries()).map(([clau, sortides]) => (
        <GrupLotPendent key={clau} nomLot={sortides[0].nomLot ?? 'Sense lot'} sortides={sortides} />
      ))}
    </div>
  )
}

/** Un lot amb sortides d'Abarrar pendents, amb el seu propi formulari de completar-lo d'un cop. */
function GrupLotPendent({ nomLot, sortides }: { nomLot: string; sortides: SortidaAbarrarPendent[] }) {
  const queryClient = useQueryClient()
  const [desplegat, setDesplegat] = useState(true)
  const [inclosos, setInclosos] = useState<Set<number>>(new Set(sortides.map((s) => s.animalId)))
  const [pesSortida, setPesSortida] = useState<Record<number, string>>(
    Object.fromEntries(sortides.map((s) => [s.animalId, s.pesSortidaKg != null ? String(s.pesSortidaKg) : '']))
  )
  const [llindarKg, setLlindarKg] = useState('100')
  const [preuKgFinsLlindar, setPreuKgFinsLlindar] = useState('')
  const [preuKgMesLlindar, setPreuKgMesLlindar] = useState('')

  function toggleInclos(animalId: number) {
    setInclosos((prev) => {
      const nou = new Set(prev)
      nou.has(animalId) ? nou.delete(animalId) : nou.add(animalId)
      return nou
    })
  }

  const mutacio = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/animals/abarrar-completar-massiu', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preuKgFinsLlindar: preuKgFinsLlindar.trim() ? Number(preuKgFinsLlindar) : undefined,
          preuKgMesLlindar: preuKgMesLlindar.trim() ? Number(preuKgMesLlindar) : undefined,
          llindarKg: llindarKg.trim() ? Number(llindarKg) : undefined,
          animals: sortides
            .filter((s) => inclosos.has(s.animalId))
            .map((s) => ({
              animalId: s.animalId,
              pesSortidaKg: pesSortida[s.animalId]?.trim() ? Number(pesSortida[s.animalId]) : undefined,
            })),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en completar les dades')
      return json
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.sortidesPendents })
      toastExit(`Dades completades per a ${nomLot}`)
      setPreuKgFinsLlindar('')
      setPreuKgMesLlindar('')
    },
    onError: (err) => toastError(err, 'Error en completar les dades'),
  })

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
      <button
        type="button"
        onClick={() => setDesplegat((prev) => !prev)}
        className="w-full flex items-center justify-between text-sm font-semibold text-gray-900"
      >
        {nomLot} ({sortides.length})
        {desplegat ? (
          <ChevronUp size={16} aria-hidden="true" />
        ) : (
          <ChevronDown size={16} aria-hidden="true" />
        )}
      </button>

      {desplegat && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="py-1.5 pr-2 w-8" />
                  <th className="py-1.5 pr-2">DIB</th>
                  <th className="py-1.5 pr-2">Sortida</th>
                  <th className="py-1.5 pr-2">Pes sortida (kg)</th>
                </tr>
              </thead>
              <tbody>
                {sortides.map((s) => (
                  <tr key={s.animalId} className="border-t border-gray-50">
                    <td className="py-1.5 pr-2">
                      <input
                        type="checkbox"
                        checked={inclosos.has(s.animalId)}
                        onChange={() => toggleInclos(s.animalId)}
                      />
                    </td>
                    <td className="py-1.5 pr-2 font-medium text-gray-900">{s.dib}</td>
                    <td className="py-1.5 pr-2 text-gray-500">{s.dataBaixa}</td>
                    <td className="py-1.5 pr-2">
                      <input
                        type="number"
                        step="0.01"
                        value={pesSortida[s.animalId] ?? ''}
                        onChange={(e) =>
                          setPesSortida((prev) => ({ ...prev, [s.animalId]: e.target.value }))
                        }
                        placeholder="Opcional"
                        className="w-28 px-2 py-1 border border-gray-300 rounded-md"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-gray-400">
            El preu mitjà s&apos;aplica a tots els animals marcats d&apos;aquest lot.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Llindar (kg)</label>
              <input
                type="number"
                step="0.01"
                value={llindarKg}
                onChange={(e) => setLlindarKg(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg fins llindar (€)</label>
              <input
                type="number"
                step="0.01"
                value={preuKgFinsLlindar}
                onChange={(e) => setPreuKgFinsLlindar(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preu/kg per sobre (€)</label>
              <input
                type="number"
                step="0.01"
                value={preuKgMesLlindar}
                onChange={(e) => setPreuKgMesLlindar(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              />
            </div>
          </div>

          {mutacio.isError && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
              {mutacio.error instanceof Error ? mutacio.error.message : 'Error desconegut'}
            </p>
          )}

          <button
            type="button"
            onClick={() => mutacio.mutate()}
            disabled={inclosos.size === 0 || mutacio.isPending}
            className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium
                       rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {mutacio.isPending ? 'Desant...' : `Completar lot (${inclosos.size})`}
          </button>
        </>
      )}
    </div>
  )
}
