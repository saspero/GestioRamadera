'use client'

import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { formatNumber, formatDate } from '@/lib/format'
import { queryKeys } from '@/lib/query/queryKeys'
import { useSessio } from '@/lib/session/SessioContext'
import type { FiltresAnimals } from '@/types/animals-extra'
import type { AnimalActiu } from '@/types/db'
import type {
  DimensioCost,
  ResumCostos,
  CostComparativaLot,
  CostComparativaAny,
  DesglossAlimentacioZona,
  RendibilitatLot,
} from '@/types/costos'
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
 * Targeta "Cost alimentació", com `TargetaCost` però amb un chevron
 * per desplegar/amagar el desglossament (panell separat, a sota de
 * la graella de targetes — `DesglossAlimentacioPanel`).
 */
function TargetaCostAlimentacio({
  valor,
  nota,
  desplegat,
  onToggle,
}: {
  valor: string
  nota?: string
  desplegat: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="bg-white rounded-lg border border-gray-200 p-4 text-left w-full flex items-start justify-between gap-2"
    >
      <span>
        <span className="text-sm text-gray-500 flex items-center gap-1.5">
          <span
            className="inline-block w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: COLOR_ALIMENTACIO }}
            aria-hidden="true"
          />
          Cost alimentació
        </span>
        <span className="block text-2xl font-bold text-gray-900 mt-1">{valor}</span>
        {nota && <span className="block text-xs text-amber-700 mt-1">{nota}</span>}
      </span>
      {desplegat ? (
        <ChevronUp size={16} className="text-gray-400 shrink-0 mt-1" aria-hidden="true" />
      ) : (
        <ChevronDown size={16} className="text-gray-400 shrink-0 mt-1" aria-hidden="true" />
      )}
    </button>
  )
}

/**
 * Panell amb el desglossament del cost d'alimentació per cobert i
 * font (Pinso/Farratge) — `GET /api/costos/desglossament-alimentacio`,
 * carregat només mentre `visible` és true (no a cada consulta del Resum).
 *
 * @remarks A lot/animal el desglossament és un repartiment
 * proporcional (mateix criteri que el número agregat de la targeta);
 * `percentatgeDies` de cada fila explica per què s'ha repartit així.
 */
function DesglossAlimentacioPanel({
  dimensio,
  elementId,
  dataInici,
  dataFi,
  visible,
}: {
  dimensio: DimensioCost
  elementId: number
  dataInici: string
  dataFi: string
  visible: boolean
}) {
  const { data: desglossament = [], isFetching: carregant } = useQuery<DesglossAlimentacioZona[]>({
    queryKey: queryKeys.costos.desglossAlimentacio(dimensio, elementId, dataInici, dataFi),
    queryFn: () =>
      fetch(
        `/api/costos/desglossament-alimentacio?dimensio=${dimensio}&id=${elementId}&dataInici=${dataInici}&dataFi=${dataFi}`
      )
        .then((res) => res.json())
        .then((j) => j.desglossament ?? []),
    enabled: visible,
  })

  if (!visible) return null

  const ambPercentatge = desglossament.some((z) => z.percentatgeDies !== null)

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 overflow-x-auto">
      <h2 className="text-sm font-semibold text-gray-900 mb-2">Desglossament del cost d&apos;alimentació</h2>
      {carregant ? (
        <p className="text-sm text-gray-500">Carregant...</p>
      ) : desglossament.length === 0 ? (
        <p className="text-sm text-gray-400">Cap consum d&apos;alimentació registrat en aquest període.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-1 pr-3 font-medium">Cobert</th>
              <th className="py-1 pr-3 font-medium text-right">Pinso</th>
              <th className="py-1 pr-3 font-medium text-right">Farratge</th>
              <th className="py-1 pr-3 font-medium text-right">Llet</th>
              <th className="py-1 pr-3 font-medium text-right">Total</th>
              {ambPercentatge && <th className="py-1 font-medium text-right">% dies</th>}
            </tr>
          </thead>
          <tbody>
            {desglossament.map((z) => (
              <tr key={z.zonaId} className="border-t border-gray-50">
                <td className="py-1 pr-3 text-gray-900">
                  {z.nomZona} <span className="text-gray-400">· {z.nomUbicacio}</span>
                </td>
                <td className="py-1 pr-3 text-right text-gray-700">{formatNumber(z.costPinso, 2)} €</td>
                <td className="py-1 pr-3 text-right text-gray-700">{formatNumber(z.costFarratge, 2)} €</td>
                <td className="py-1 pr-3 text-right text-gray-700">{formatNumber(z.costLlet, 2)} €</td>
                <td className="py-1 pr-3 text-right font-medium text-gray-900">{formatNumber(z.costTotal, 2)} €</td>
                {ambPercentatge && (
                  <td className="py-1 text-right text-gray-500">
                    {z.percentatgeDies !== null ? `${formatNumber(z.percentatgeDies, 1)}%` : '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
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
  const [mostrarDesglossAlimentacio, setMostrarDesglossAlimentacio] = useState(false)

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
    setMostrarDesglossAlimentacio(false)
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
            <TargetaCostAlimentacio
              valor={`${formatNumber(resum.costAlimentacio, 2)} €`}
              nota={resum.alimentacioEstimada ? 'Estimat — repartit proporcionalment segons dies al cobert' : undefined}
              desplegat={mostrarDesglossAlimentacio}
              onToggle={() => setMostrarDesglossAlimentacio((prev) => !prev)}
            />
            <TargetaCost etiqueta="Cost total" valor={`${formatNumber(resum.costTotal, 2)} €`} />
          </div>

          <DesglossAlimentacioPanel
            dimensio={resum.dimensio}
            elementId={resum.id}
            dataInici={resum.dataInici}
            dataFi={resum.dataFi}
            visible={mostrarDesglossAlimentacio}
          />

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
 * Fila d'un lot a la pestanya Rendibilitat, desplegable per veure el
 * desglossament de costos i la llista de sortides amb el seu ingrés.
 */
function FilaRendibilitatLot({
  lot,
  desplegat,
  onToggle,
}: {
  lot: RendibilitatLot
  desplegat: boolean
  onToggle: () => void
}) {
  const colorBenefici = lot.benefici >= 0 ? 'text-green-700' : 'text-red-700'

  return (
    <>
      <tr className="border-t border-gray-50 hover:bg-gray-50 cursor-pointer" onClick={onToggle}>
        <td className="px-4 py-2.5">
          {desplegat ? (
            <ChevronUp size={16} className="text-gray-400" aria-hidden="true" />
          ) : (
            <ChevronDown size={16} className="text-gray-400" aria-hidden="true" />
          )}
        </td>
        <td className="px-4 py-2.5 font-medium text-gray-900">{lot.nomLot}</td>
        <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(lot.costTotal, 2)} €</td>
        <td className="px-4 py-2.5 text-right text-gray-700">{formatNumber(lot.ingressos, 2)} €</td>
        <td className={`px-4 py-2.5 text-right font-semibold ${colorBenefici}`}>
          {formatNumber(lot.benefici, 2)} €
        </td>
      </tr>
      {desplegat && (
        <tr className="border-t border-gray-50 bg-gray-50/50">
          <td colSpan={5} className="px-4 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <TargetaCost
                etiqueta="Cost d'adquisició"
                valor={`${formatNumber(lot.costAdquisicio, 2)} €`}
                color={COLOR_ADQUISICIO}
              />
              <TargetaCost
                etiqueta="Cost sanitari"
                valor={`${formatNumber(lot.costSanitari, 2)} €`}
                color={COLOR_SANITARI}
              />
              <TargetaCost
                etiqueta="Cost alimentació"
                valor={`${formatNumber(lot.costAlimentacio, 2)} €`}
                nota="Estimat — repartit proporcionalment segons dies al cobert"
                color={COLOR_ALIMENTACIO}
              />
              <TargetaCost etiqueta="Cost total" valor={`${formatNumber(lot.costTotal, 2)} €`} />
            </div>

            <p className="text-sm text-gray-600 mt-3">
              {lot.capBestiarSortit} sortit{lot.capBestiarSortit === 1 ? '' : 's'} de {lot.capBestiar}
              {' · '}
              {lot.capBestiarActiu} encara actiu{lot.capBestiarActiu === 1 ? '' : 's'}
              {lot.capBestiarAbarrarPendent > 0 && (
                <span className="text-amber-700">
                  {' · '}
                  {lot.capBestiarAbarrarPendent} pendent{lot.capBestiarAbarrarPendent === 1 ? '' : 's'} de completar dades
                </span>
              )}
            </p>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-100">
                    <th className="py-1 pr-3 font-medium">DIB</th>
                    <th className="py-1 pr-3 font-medium">Motiu</th>
                    <th className="py-1 pr-3 font-medium">Data</th>
                    <th className="py-1 font-medium text-right">Ingressos</th>
                  </tr>
                </thead>
                <tbody>
                  {lot.baixes.map((b) => (
                    <tr key={b.animalId} className={`border-t border-gray-50 ${b.pendent ? 'bg-amber-50' : ''}`}>
                      <td className="py-1 pr-3 text-gray-900">{b.dib}</td>
                      <td className="py-1 pr-3 text-gray-700">{b.motiu}</td>
                      <td className="py-1 pr-3 text-gray-700">{formatDate(b.dataBaixa)}</td>
                      <td className="py-1 text-right text-gray-700">
                        {b.pendent ? 'Pendent' : `${formatNumber(b.ingressos, 2)} €`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

/**
 * Pestanya "Rendibilitat": taula de tots els lots amb almenys una
 * sortida registrada (Venda/Abarrar/Mort), amb Cost total / Ingressos
 * / Benefici d'un cop d'ull, ordenats per benefici descendent — files
 * desplegables amb el desglossament de costos i les sortides.
 *
 * @remarks Sense finestra de dates (a diferència de Resum/Comparativa)
 * — l'objectiu és el resultat complet del lot, tota la seva vida
 * (decisió confirmada amb l'usuari).
 */
function VistaRendibilitat() {
  const [lotObertId, setLotObertId] = useState<number | null>(null)

  const { data: lots = [], isLoading } = useQuery<RendibilitatLot[]>({
    queryKey: queryKeys.costos.rendibilitat,
    queryFn: () => fetch('/api/costos/rendibilitat').then((res) => res.json()).then((j) => j.lots ?? []),
  })

  if (isLoading) return <p className="text-sm text-gray-500">Carregant...</p>
  if (lots.length === 0) {
    return <p className="text-sm text-gray-400">Cap lot amb sortides registrades encara.</p>
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50">
            <th className="px-4 py-2 font-medium w-8" />
            <th className="px-4 py-2 font-medium">Lot</th>
            <th className="px-4 py-2 font-medium text-right">Cost total</th>
            <th className="px-4 py-2 font-medium text-right">Ingressos</th>
            <th className="px-4 py-2 font-medium text-right">Benefici</th>
          </tr>
        </thead>
        <tbody>
          {lots.map((lot) => (
            <FilaRendibilitatLot
              key={lot.lotId}
              lot={lot}
              desplegat={lotObertId === lot.lotId}
              onToggle={() => setLotObertId((prev) => (prev === lot.lotId ? null : lot.lotId))}
            />
          ))}
        </tbody>
      </table>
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
  const [vista, setVista] = useState<'resum' | 'comparativa' | 'rendibilitat'>('resum')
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
        <button
          onClick={() => setVista('rendibilitat')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${vista === 'rendibilitat' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          Rendibilitat
        </button>
      </div>

      {vista === 'resum' && <VistaResum />}

      {vista === 'rendibilitat' && <VistaRendibilitat />}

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
