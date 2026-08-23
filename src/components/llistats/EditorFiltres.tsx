'use client'

import { Plus, X } from 'lucide-react'
import type { DefinicioCampLlistat, FiltreLlistat, OperadorFiltreLlistat, TipusCampLlistat } from '@/types/llistats'

type EditorFiltresProps = {
  cataleg: DefinicioCampLlistat[]
  filtres: FiltreLlistat[]
  onCanviar: (filtres: FiltreLlistat[]) => void
}

const OPERADORS_PER_TIPUS: Record<TipusCampLlistat, { value: OperadorFiltreLlistat; label: string }[]> = {
  text: [
    { value: 'igual', label: 'és igual a' },
    { value: 'diferent', label: 'és diferent de' },
    { value: 'conte', label: 'conté' },
    { value: 'es_buit', label: 'és buit' },
    { value: 'no_es_buit', label: 'no és buit' },
  ],
  numero: [
    { value: 'igual', label: 'és igual a' },
    { value: 'diferent', label: 'és diferent de' },
    { value: 'mes_gran', label: 'més gran que' },
    { value: 'mes_petit', label: 'més petit que' },
    { value: 'entre', label: 'entre' },
    { value: 'es_buit', label: 'és buit' },
    { value: 'no_es_buit', label: 'no és buit' },
  ],
  data: [
    { value: 'igual', label: 'és el' },
    { value: 'mes_gran', label: 'després del' },
    { value: 'mes_petit', label: 'abans del' },
    { value: 'entre', label: 'entre' },
    { value: 'es_buit', label: 'és buit' },
    { value: 'no_es_buit', label: 'no és buit' },
  ],
  booleà: [{ value: 'igual', label: 'és' }],
  enum: [
    { value: 'igual', label: 'és igual a' },
    { value: 'diferent', label: 'és diferent de' },
    { value: 'es_un_de', label: 'és un de' },
    { value: 'es_buit', label: 'és buit' },
    { value: 'no_es_buit', label: 'no és buit' },
  ],
}

/**
 * Pas 3 del constructor: filtres com a llista de files "camp +
 * operador + valor", sempre combinats amb AND (v1, sense grups OR —
 * decisió explícita per mantenir-ho llegible). L'operador i el tipus
 * d'input del valor depenen del tipus del camp triat, definit al
 * catàleg (src/lib/llistats/catalegCamps.ts).
 */
export function EditorFiltres({ cataleg, filtres, onCanviar }: EditorFiltresProps) {
  const campsFiltrable = cataleg.filter((c) => c.filtrable !== false)
  const campPerClau = new Map(campsFiltrable.map((c) => [c.key, c]))

  function afegir() {
    const primer = campsFiltrable[0]
    if (!primer) return
    onCanviar([...filtres, { camp: primer.key, operador: OPERADORS_PER_TIPUS[primer.tipus][0].value }])
  }

  function actualitzar(index: number, canvi: Partial<FiltreLlistat>) {
    onCanviar(filtres.map((f, i) => (i === index ? { ...f, ...canvi } : f)))
  }

  function eliminar(index: number) {
    onCanviar(filtres.filter((_, i) => i !== index))
  }

  function canviarCamp(index: number, novaClau: string) {
    const camp = campPerClau.get(novaClau)
    if (!camp) return
    actualitzar(index, { camp: novaClau, operador: OPERADORS_PER_TIPUS[camp.tipus][0].value, valor: undefined })
  }

  return (
    <div className="space-y-2">
      {filtres.map((filtre, index) => {
        const camp = campPerClau.get(filtre.camp)
        if (!camp) return null
        return (
          <div key={index} className="flex flex-wrap items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
            <select
              value={filtre.camp}
              onChange={(e) => canviarCamp(index, e.target.value)}
              className="px-2 py-1.5 border border-gray-300 rounded-md text-sm bg-white"
            >
              {campsFiltrable.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>

            <select
              value={filtre.operador}
              onChange={(e) => actualitzar(index, { operador: e.target.value as OperadorFiltreLlistat, valor: undefined })}
              className="px-2 py-1.5 border border-gray-300 rounded-md text-sm bg-white"
            >
              {OPERADORS_PER_TIPUS[camp.tipus].map((op) => (
                <option key={op.value} value={op.value}>{op.label}</option>
              ))}
            </select>

            <InputValorFiltre camp={camp} filtre={filtre} onCanviar={(valor) => actualitzar(index, { valor })} />

            <button
              type="button"
              onClick={() => eliminar(index)}
              className="ml-auto p-1.5 rounded hover:bg-gray-200 text-gray-400 hover:text-red-600"
              aria-label="Eliminar filtre"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}

      <button
        type="button"
        onClick={afegir}
        disabled={campsFiltrable.length === 0}
        className="flex items-center gap-1.5 text-sm text-primary-600 hover:text-primary-700 font-medium disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Plus size={14} /> Afegir filtre
      </button>
    </div>
  )
}

function InputValorFiltre({
  camp,
  filtre,
  onCanviar,
}: {
  camp: DefinicioCampLlistat
  filtre: FiltreLlistat
  onCanviar: (valor: FiltreLlistat['valor']) => void
}) {
  if (filtre.operador === 'es_buit' || filtre.operador === 'no_es_buit') return null

  const inputTipus = camp.tipus === 'numero' ? 'number' : camp.tipus === 'data' ? 'date' : 'text'

  if (filtre.operador === 'entre') {
    const [v1, v2] = (Array.isArray(filtre.valor) ? filtre.valor : ['', '']) as (string | number)[]
    return (
      <div className="flex items-center gap-1.5">
        <input
          type={inputTipus}
          value={v1 ?? ''}
          onChange={(e) => onCanviar([e.target.value, v2 ?? ''])}
          className="w-32 px-2 py-1.5 border border-gray-300 rounded-md text-sm"
        />
        <span className="text-gray-400 text-sm">i</span>
        <input
          type={inputTipus}
          value={v2 ?? ''}
          onChange={(e) => onCanviar([v1 ?? '', e.target.value])}
          className="w-32 px-2 py-1.5 border border-gray-300 rounded-md text-sm"
        />
      </div>
    )
  }

  if (filtre.operador === 'es_un_de' && camp.valorsEnum) {
    const seleccionats = (Array.isArray(filtre.valor) ? filtre.valor : []) as string[]
    return (
      <div className="flex flex-wrap gap-2">
        {camp.valorsEnum.map((v) => (
          <label key={v} className="flex items-center gap-1 text-sm text-gray-700 bg-white border border-gray-200 rounded px-2 py-1">
            <input
              type="checkbox"
              checked={seleccionats.includes(v)}
              onChange={() =>
                onCanviar(
                  seleccionats.includes(v) ? seleccionats.filter((s) => s !== v) : [...seleccionats, v]
                )
              }
            />
            {v}
          </label>
        ))}
      </div>
    )
  }

  if (camp.tipus === 'enum' && camp.valorsEnum) {
    return (
      <select
        value={(filtre.valor as string) ?? ''}
        onChange={(e) => onCanviar(e.target.value)}
        className="px-2 py-1.5 border border-gray-300 rounded-md text-sm bg-white"
      >
        <option value="">Selecciona...</option>
        {camp.valorsEnum.map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </select>
    )
  }

  if (camp.tipus === 'booleà') {
    return (
      <select
        value={filtre.valor === undefined ? '' : String(filtre.valor)}
        onChange={(e) => onCanviar(e.target.value === 'true')}
        className="px-2 py-1.5 border border-gray-300 rounded-md text-sm bg-white"
      >
        <option value="">Selecciona...</option>
        <option value="true">Sí</option>
        <option value="false">No</option>
      </select>
    )
  }

  return (
    <input
      type={inputTipus}
      value={(filtre.valor as string | number) ?? ''}
      onChange={(e) => onCanviar(camp.tipus === 'numero' ? Number(e.target.value) : e.target.value)}
      className="px-2 py-1.5 border border-gray-300 rounded-md text-sm"
    />
  )
}
