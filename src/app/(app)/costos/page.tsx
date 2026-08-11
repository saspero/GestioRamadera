'use client'

import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { formatNumber } from '@/lib/format'
import { queryKeys } from '@/lib/query/queryKeys'
import { useSessio } from '@/lib/session/SessioContext'
import type { FiltresAnimals } from '@/types/animals-extra'
import type { AnimalActiu } from '@/types/db'
import type { DimensioCost, ResumCostos, CostComparativaLot, CostComparativaAny } from '@/types/costos'
import { COLOR_ADQUISICIO, COLOR_SANITARI, COLOR_ALIMENTACIO } from '@/lib/costos/colors'
import { BarraApiladaCost } from '@/components/costos/BarraApiladaCost'
import { GraficComparativaCost, type ItemComparativaCost } from '@/components/costos/GraficComparativaCost'

/** Ordre de visualització dels botons de dimensió (agost 2026, decisió confirmada amb l'usuari): granja → lot → cobert → animal. */
const ETIQUETES_DIMENSIO: Record<DimensioCost, string> = {
  granja: 'Granja',
  lot: 'Lot',
  cobert: 'Cobert',
  animal: 'Animal',
}

function faUnAny(): string {
  const d = new Date()
  d.setFullYear(d.getFullYear() - 1)
  return d.toISOString().slice(0, 10)
}
function avui(): string {
  return new Date().toISOString().slice(0, 10)
}

/**
 * Selector d'element per a una dimensió de cost: desplegable per a
 * lot/cobert/granja (a partir de /api/animals/filtres, ja compartit
 * amb la pantalla d'Animals), o cercador per DIB per a animal.
 */
function SelectorElement({
  dimensio,
  elementId,
  onChange,
}: {
  dimensio: DimensioCost
  elementId: number | ''
  onChange: (id: number | '', etiqueta: string) => void
}) {
  const { data: filtres = { ubicacions: [], zones: [], corts: [], lots: [] } } = useQuery<FiltresAnimals>({
    queryKey: queryKeys.animals.filtres,
    queryFn: () => fetch('/api/animals/filtres').then((res) => res.json()),
    enabled: dimensio !== 'animal',
  })

  const [cercaAnimal, setCercaAnimal] = useState('')
  const { data: animalsCercats = [] } = useQuery<AnimalActiu[]>({
    queryKey: queryKeys.animals.llistat(cercaAnimal),
    queryFn: () =>
      fetch(`/api/animals?cerca=${encodeURIComponent(cercaAnimal)}`).then((res) => res.json()).then((j) => j.animals ?? []),
    enabled: dimensio === 'animal' && cercaAnimal.trim().length >= 2,
  })

  if (dimensio === 'animal') {
    return (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Animal (DIB) *</label>
        <input
          type="text"
          value={cercaAnimal}
          onChange={(e) => {
            setCercaAnimal(e.target.value)
            onChange('', '')
          }}
          placeholder="Cerca pel DIB..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
        />
        {cercaAnimal.trim().length >= 2 && (
          <div className="mt-1 border border-gray-200 rounded-lg max-h-40 overflow-y-auto">
            {animalsCercats.length === 0 ? (
              <p className="px-3 py-2 text-sm text-gray-400">Cap animal trobat</p>
            ) : (
              animalsCercats.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setCercaAnimal(a.dib)
                    onChange(a.id, a.dib)
                  }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 ${elementId === a.id ? 'bg-primary-50 text-primary-700' : ''}`}
                >
                  {a.dib}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    )
  }

  const opcions =
    dimensio === 'lot' ? filtres.lots : dimensio === 'cobert' ? filtres.zones : filtres.ubicacions

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{ETIQUETES_DIMENSIO[dimensio]} *</label>
      <select
        value={elementId}
        onChange={(e) => {
          const id = e.target.value ? Number(e.target.value) : ''
          const opcio = opcions.find((o) => o.id === id)
          onChange(id, opcio?.nom ?? '')
        }}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
      >
        <option value="">Selecciona {ETIQUETES_DIMENSIO[dimensio].toLowerCase()}</option>
        {opcions.map((o) => (
          <option key={o.id} value={o.id}>{o.nom}</option>
        ))}
      </select>
    </div>
  )
}

function TargetaCost({
  etiqueta,
  valor,
  nota,
  color,
}: {
  etiqueta: string
  valor: string
  nota?: string
  /** Color de la categoria (agost 2026) — mateix color que el seu segment a BarraApiladaCost, per lligar visualment targeta i gràfic. */
  color?: string
}) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <p className="text-sm text-gray-500 flex items-center gap-1.5">
        {color && (
          <span
            className="inline-block w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
        )}
        {etiqueta}
      </p>
      <p className="text-2xl font-bold text-gray-900 mt-1">{valor}</p>
      {nota && <p className="text-xs text-amber-700 mt-1">{nota}</p>}
    </div>
  )
}

/**
 * Pestanya "Resum": cost sanitari + alimentació per a una
 * dimensió/element/període concrets.
 *
 * @remarks Dimensió per defecte "Granja" (agost 2026, decisió
 * confirmada amb l'usuari) — abans "Lot", obligava a triar-ne un
 * abans de veure cap xifra. Si el tenant només té una granja, se
 * selecciona automàticament perquè el resum de costos totals aparegui
 * ja en entrar a la pantalla, sense cap clic addicional.
 */
function VistaResum() {
  const [dimensio, setDimensio] = useState<DimensioCost>('granja')
  const [elementId, setElementId] = useState<number | ''>('')
  const [etiquetaElement, setEtiquetaElement] = useState('')
  const [dataInici, setDataInici] = useState(faUnAny())
  const [dataFi, setDataFi] = useState(avui())

  const { data: filtres } = useQuery<FiltresAnimals>({
    queryKey: queryKeys.animals.filtres,
    queryFn: () => fetch('/api/animals/filtres').then((res) => res.json()),
  })

  useEffect(() => {
    if (dimensio === 'granja' && elementId === '' && filtres?.ubicacions.length === 1) {
      setElementId(filtres.ubicacions[0].id)
      setEtiquetaElement(filtres.ubicacions[0].nom)
    }
  }, [dimensio, elementId, filtres])

  function canviarDimensio(d: DimensioCost) {
    setDimensio(d)
    setElementId('')
    setEtiquetaElement('')
  }

  const potConsultar = elementId !== '' && dataInici !== '' && dataFi !== '' && dataInici <= dataFi

  const { data: resum, isFetching } = useQuery<ResumCostos>({
    queryKey: queryKeys.costos.resum(dimensio, elementId || 0, dataInici, dataFi),
    queryFn: () =>
      fetch(`/api/costos/resum?dimensio=${dimensio}&id=${elementId}&dataInici=${dataInici}&dataFi=${dataFi}`)
        .then((res) => res.json())
        .then((j) => j.resum),
    enabled: potConsultar,
  })

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Dimensió</label>
          <div className="flex gap-2 flex-wrap">
            {(Object.keys(ETIQUETES_DIMENSIO) as DimensioCost[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => canviarDimensio(d)}
                className={`px-3 py-2 rounded-lg text-sm font-medium ${dimensio === d ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              >
                {ETIQUETES_DIMENSIO[d]}
              </button>
            ))}
          </div>
        </div>

        <SelectorElement dimensio={dimensio} elementId={elementId} onChange={(id, etq) => { setElementId(id); setEtiquetaElement(etq) }} />

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Des de</label>
            <input
              type="date"
              value={dataInici}
              onChange={(e) => setDataInici(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fins a</label>
            <input
              type="date"
              value={dataFi}
              onChange={(e) => setDataFi(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            />
          </div>
        </div>
      </div>

      {isFetching && <p className="text-sm text-gray-500">Calculant...</p>}

      {resum && !isFetching && (
        <div className="space-y-3">
          {etiquetaElement && (
            <p className="text-sm text-gray-600">
              {ETIQUETES_DIMENSIO[dimensio]}: <span className="font-medium text-gray-900">{etiquetaElement}</span>
              {' · '}Cap de bestiar implicat: {resum.capBestiar}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <TargetaCost
              etiqueta="Cost d'adquisició"
              valor={`${formatNumber(resum.costAdquisicio, 2)} €`}
              color={COLOR_ADQUISICIO}
            />
            <TargetaCost
              etiqueta="Cost sanitari"
              valor={`${formatNumber(resum.costSanitari, 2)} €`}
              color={COLOR_SANITARI}
            />
            <TargetaCost
              etiqueta="Cost alimentació"
              valor={`${formatNumber(resum.costAlimentacio, 2)} €`}
              nota={resum.alimentacioEstimada ? 'Estimat — repartit proporcionalment segons dies al cobert' : undefined}
              color={COLOR_ALIMENTACIO}
            />
            <TargetaCost etiqueta="Cost total" valor={`${formatNumber(resum.costTotal, 2)} €`} />
          </div>

          {dimensio === 'lot' && (
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-sm text-gray-500">Cost mitjà per vedell</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">
                {formatNumber(resum.costPerAnimal, 2)} € <span className="text-sm font-normal text-gray-400">/ vedell</span>
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Cost total ÷ {resum.capBestiarActiu} vedell{resum.capBestiarActiu === 1 ? '' : 's'} actiu
                {resum.capBestiarActiu === 1 ? '' : 's'}
              </p>
              {resum.capBestiar > resum.capBestiarActiu && (
                <p className="text-xs text-amber-700 mt-1">
                  {resum.capBestiar - resum.capBestiarActiu} donat{resum.capBestiar - resum.capBestiarActiu === 1 ? '' : 's'} de baixa
                  dins el període — el seu cost s&apos;imputa a la resta.
                </p>
              )}
            </div>
          )}

          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <BarraApiladaCost
              etiquetaGrup={etiquetaElement || ETIQUETES_DIMENSIO[dimensio]}
              costAdquisicio={resum.costAdquisicio}
              costSanitari={resum.costSanitari}
              costAlimentacio={resum.costAlimentacio}
            />
          </div>
        </div>
      )}

      {!potConsultar && (
        <p className="text-sm text-gray-400">Selecciona un element i un període per veure el cost.</p>
      )}
    </div>
  )
}

/** Sub-pestanya "Entre lots" de la Comparativa. */
function ComparativaLots() {
  const { data: filtres = { ubicacions: [], zones: [], corts: [], lots: [] } } = useQuery<FiltresAnimals>({
    queryKey: queryKeys.animals.filtres,
    queryFn: () => fetch('/api/animals/filtres').then((res) => res.json()),
  })

  const [lotIds, setLotIds] = useState<number[]>([])
  const [dataInici, setDataInici] = useState(faUnAny())
  const [dataFi, setDataFi] = useState(avui())

  function toggleLot(id: number) {
    setLotIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const potComparar = lotIds.length >= 2 && dataInici <= dataFi

  const { data: comparativa = [], isFetching } = useQuery<CostComparativaLot[]>({
    queryKey: queryKeys.costos.comparativaLots(lotIds, dataInici, dataFi),
    queryFn: () =>
      fetch(`/api/costos/comparativa?tipus=lots&lotIds=${lotIds.join(',')}&dataInici=${dataInici}&dataFi=${dataFi}`)
        .then((res) => res.json())
        .then((j) => j.comparativa ?? []),
    enabled: potComparar,
  })

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Lots a comparar (mínim 2)
          </label>
          <div className="flex gap-2 flex-wrap">
            {filtres.lots.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => toggleLot(l.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${lotIds.includes(l.id) ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              >
                {l.nom}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Des de</label>
            <input
              type="date"
              value={dataInici}
              onChange={(e) => setDataInici(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fins a</label>
            <input
              type="date"
              value={dataFi}
              onChange={(e) => setDataFi(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
            />
          </div>
        </div>
      </div>

      {isFetching && <p className="text-sm text-gray-500">Calculant...</p>}

      {!isFetching && comparativa.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4 overflow-x-auto">
          <GraficComparativaCost
            items={comparativa.map(
              (c): ItemComparativaCost => ({
                clau: c.lotId,
                etiqueta: c.nomLot,
                costAdquisicio: c.costAdquisicio,
                costSanitari: c.costSanitari,
                costAlimentacio: c.costAlimentacio,
                costTotal: c.costTotal,
              })
            )}
          />
        </div>
      )}

      {!isFetching && comparativa.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-2 font-medium">Lot</th>
                <th className="px-4 py-2 font-medium text-right">Cap de bestiar</th>
                <th className="px-4 py-2 font-medium text-right">Cost adquisició</th>
                <th className="px-4 py-2 font-medium text-right">Cost sanitari</th>
                <th className="px-4 py-2 font-medium text-right">Cost alimentació (estimat)</th>
                <th className="px-4 py-2 font-medium text-right">Cost total</th>
                <th className="px-4 py-2 font-medium text-right">Cost / vedell</th>
              </tr>
            </thead>
            <tbody>
              {comparativa.map((c) => {
                const baixes = c.capBestiar - c.capBestiarActiu
                return (
                  <tr key={c.lotId} className="border-b border-gray-50 last:border-0">
                    <td className="px-4 py-2.5 font-medium text-gray-900">{c.nomLot}</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">
                      {c.capBestiar}
                      {baixes > 0 && (
                        <span className="text-amber-700" title={`${baixes} donat(s) de baixa — cost imputat a la resta del lot`}>
                          {' '}*
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(c.costAdquisicio, 2)} €</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(c.costSanitari, 2)} €</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(c.costAlimentacio, 2)} €</td>
                    <td className="px-4 py-2.5 text-right font-medium text-gray-900">{formatNumber(c.costTotal, 2)} €</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(c.costPerAnimal, 2)} €</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {comparativa.some((c) => c.capBestiar > c.capBestiarActiu) && (
            <p className="px-4 py-2 text-xs text-amber-700">
              * Hi ha hagut baixes dins el període — el seu cost s&apos;imputa a la resta del lot (Cost / vedell = Cost total ÷ Cap de bestiar actiu).
            </p>
          )}
        </div>
      )}

      {!potComparar && (
        <p className="text-sm text-gray-400">Selecciona almenys dos lots i un període vàlid per comparar-los.</p>
      )}
    </div>
  )
}

/** Sub-pestanya "Entre anys" de la Comparativa. */
/**
 * @remarks Dimensió per defecte "Granja" (agost 2026, decisió
 * confirmada amb l'usuari) — abans "Lot", mostrava per defecte la
 * comparativa d'un lot concret en lloc dels totals de l'explotació.
 * Si el tenant només té una granja, se selecciona automàticament
 * perquè els totals apareguin ja en entrar a la pestanya (combinat
 * amb els dos anys ja preseleccionats per defecte).
 */
function ComparativaAnys() {
  const [dimensio, setDimensio] = useState<DimensioCost>('granja')
  const [elementId, setElementId] = useState<number | ''>('')
  const [etiquetaElement, setEtiquetaElement] = useState('')

  const anyActual = new Date().getFullYear()
  const anysDisponibles = [0, 1, 2, 3, 4, 5].map((i) => anyActual - i)
  const [anysSeleccionats, setAnysSeleccionats] = useState<number[]>([anyActual, anyActual - 1])

  const { data: filtres } = useQuery<FiltresAnimals>({
    queryKey: queryKeys.animals.filtres,
    queryFn: () => fetch('/api/animals/filtres').then((res) => res.json()),
  })

  useEffect(() => {
    if (dimensio === 'granja' && elementId === '' && filtres?.ubicacions.length === 1) {
      setElementId(filtres.ubicacions[0].id)
      setEtiquetaElement(filtres.ubicacions[0].nom)
    }
  }, [dimensio, elementId, filtres])

  function canviarDimensio(d: DimensioCost) {
    setDimensio(d)
    setElementId('')
    setEtiquetaElement('')
  }

  function toggleAny(any: number) {
    setAnysSeleccionats((prev) => (prev.includes(any) ? prev.filter((a) => a !== any) : [...prev, any]))
  }

  const potComparar = elementId !== '' && anysSeleccionats.length >= 2

  const { data: comparativa = [], isFetching } = useQuery<CostComparativaAny[]>({
    queryKey: queryKeys.costos.comparativaAnys(dimensio, elementId || 0, anysSeleccionats),
    queryFn: () =>
      fetch(`/api/costos/comparativa?tipus=anys&dimensio=${dimensio}&id=${elementId}&anys=${anysSeleccionats.join(',')}`)
        .then((res) => res.json())
        .then((j) => j.comparativa ?? []),
    enabled: potComparar,
  })

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Dimensió</label>
          <div className="flex gap-2 flex-wrap">
            {(Object.keys(ETIQUETES_DIMENSIO) as DimensioCost[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => canviarDimensio(d)}
                className={`px-3 py-2 rounded-lg text-sm font-medium ${dimensio === d ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              >
                {ETIQUETES_DIMENSIO[d]}
              </button>
            ))}
          </div>
        </div>

        <SelectorElement dimensio={dimensio} elementId={elementId} onChange={(id, etq) => { setElementId(id); setEtiquetaElement(etq) }} />

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Anys a comparar (mínim 2)</label>
          <div className="flex gap-2 flex-wrap">
            {anysDisponibles.map((any) => (
              <button
                key={any}
                type="button"
                onClick={() => toggleAny(any)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${anysSeleccionats.includes(any) ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              >
                {any}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isFetching && <p className="text-sm text-gray-500">Calculant...</p>}

      {!isFetching && comparativa.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4 overflow-x-auto">
          <GraficComparativaCost
            items={[...comparativa]
              .sort((a, b) => a.any - b.any)
              .map(
                (c): ItemComparativaCost => ({
                  clau: c.any,
                  etiqueta: String(c.any),
                  costAdquisicio: c.costAdquisicio,
                  costSanitari: c.costSanitari,
                  costAlimentacio: c.costAlimentacio,
                  costTotal: c.costTotal,
                })
              )}
          />
        </div>
      )}

      {!isFetching && comparativa.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-2 font-medium">Any</th>
                <th className="px-4 py-2 font-medium text-right">Cap de bestiar</th>
                <th className="px-4 py-2 font-medium text-right">Cost adquisició</th>
                <th className="px-4 py-2 font-medium text-right">Cost sanitari</th>
                <th className="px-4 py-2 font-medium text-right">Cost alimentació</th>
                <th className="px-4 py-2 font-medium text-right">Cost total</th>
                <th className="px-4 py-2 font-medium text-right">Cost / vedell</th>
              </tr>
            </thead>
            <tbody>
              {[...comparativa].sort((a, b) => a.any - b.any).map((c) => {
                const baixes = c.capBestiar - c.capBestiarActiu
                return (
                  <tr key={c.any} className="border-b border-gray-50 last:border-0">
                    <td className="px-4 py-2.5 font-medium text-gray-900">{c.any}</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">
                      {c.capBestiar}
                      {baixes > 0 && (
                        <span className="text-amber-700" title={`${baixes} donat(s) de baixa — cost imputat a la resta`}>
                          {' '}†
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(c.costAdquisicio, 2)} €</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(c.costSanitari, 2)} €</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">
                      {formatNumber(c.costAlimentacio, 2)} €{c.alimentacioEstimada ? ' *' : ''}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-gray-900">{formatNumber(c.costTotal, 2)} €</td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(c.costPerAnimal, 2)} €</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {comparativa.some((c) => c.alimentacioEstimada) && (
            <p className="px-4 py-2 text-xs text-amber-700">* Cost d&apos;alimentació estimat, repartit proporcionalment.</p>
          )}
          {comparativa.some((c) => c.capBestiar > c.capBestiarActiu) && (
            <p className="px-4 py-2 text-xs text-amber-700">
              † Hi ha hagut baixes dins l&apos;any — el seu cost s&apos;imputa a la resta (Cost / vedell = Cost total ÷ Cap de bestiar actiu).
            </p>
          )}
        </div>
      )}

      {!potComparar && (
        <p className="text-sm text-gray-400">Selecciona un element i almenys dos anys per comparar-los.</p>
      )}
    </div>
  )
}

/**
 * Pàgina del mòdul de Costos: resum de cost sanitari + alimentació
 * per animal/lot/cobert/granja, i comparativa entre lots o entre anys.
 *
 * @remarks El cost d'alimentació és exacte a nivell de granja i de
 * cobert (els consums es registren directament per zona/cobert), però
 * una estimació a nivell d'animal i de lot (repartida proporcionalment
 * segons els dies que cada animal hi va estar distribuït) — sempre
 * indicat a la UI amb la nota "Estimat".
 * @remarks Control d'accés: Admin i Veterinari (mateix criteri que el
 * mòdul Sanitari — informació econòmica).
 */
export default function CostosPage() {
  const { rol } = useSessio()
  const [vista, setVista] = useState<'resum' | 'comparativa'>('resum')
  const [tipusComparativa, setTipusComparativa] = useState<'lots' | 'anys'>('lots')

  if (rol === 'Treballador') {
    return (
      <div className="text-center py-16 text-gray-500">
        No tens accés a aquest mòdul.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Costos</h1>

      <div className="flex gap-2 border-b border-gray-200">
        <button
          onClick={() => setVista('resum')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${vista === 'resum' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Resum
        </button>
        <button
          onClick={() => setVista('comparativa')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${vista === 'comparativa' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Comparativa
        </button>
      </div>

      {vista === 'resum' && <VistaResum />}

      {vista === 'comparativa' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              onClick={() => setTipusComparativa('lots')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${tipusComparativa === 'lots' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              Entre lots
            </button>
            <button
              onClick={() => setTipusComparativa('anys')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${tipusComparativa === 'anys' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              Entre anys
            </button>
          </div>
          {tipusComparativa === 'lots' ? <ComparativaLots /> : <ComparativaAnys />}
        </div>
      )}
    </div>
  )
}
