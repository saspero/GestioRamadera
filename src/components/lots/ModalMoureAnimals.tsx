'use client'

import { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import { useMoureAnimals } from '@/hooks/useMoureAnimals'

type LotOpcio = { id: number; nomLot: string }
type ZonaOpcio = { id: number; nom: string }
type CortOpcio = { id: number; codiCort: string; nomZona: string; zonaId: number }

type ModalMoureAnimalsProps = {
  /** Ids dels animals a moure. */
  animalIds: number[]
  /** Lot d'origen, exclòs del desplegable de destí (no té sentit moure al mateix lot). */
  lotOrigenId?: number
  onTancar: () => void
  onMogut: () => void
}

/**
 * Modal per moure un o més animals de lot i/o cort. Tant el lot de
 * destí com la cort de destí són opcionals de manera independent:
 * es pot canviar només la cort mantenint el mateix lot, només el
 * lot mantenint la mateixa cort, o tots dos alhora.
 *
 * @param props.animalIds - Animals seleccionats a moure
 * @param props.lotOrigenId - Lot actual, s'exclou del desplegable
 * (triar-lo com a "destí" seria un no-op — per mantenir-lo,
 * simplement no se selecciona cap lot)
 * @param props.onTancar - Callback per tancar el modal sense confirmar
 * @param props.onMogut - Callback en confirmar amb èxit
 * @returns Modal amb desplegable de lot destí opcional i cort destí opcional
 *
 * @remarks FIX (agost 2026, decisió confirmada amb l'usuari): abans
 * calia triar sempre un lot nou, fent impossible moure un animal
 * només de cort. Ara "Lot de destí" és opcional — si es deixa en
 * blanc, l'animal manté el seu lot actual — i cal com a mínim
 * triar un lot o marcar "Canviar també la nau/cort de destí".
 * @remarks Nau obligatòria / Cort opcional (agost 2026, decisió
 * confirmada amb l'usuari): ja no cal triar una cort concreta per
 * moure animals — n'hi ha prou amb la nau. Sense cort, els animals
 * queden assignats directament a la nau (distribucio_animals.zona_id)
 * i se'ls pot repartir per corts més endavant.
 * @remarks Component compartit: es munta tant des de
 * src/app/(app)/lots/page.tsx (moure des del detall d'un lot) com
 * des de src/components/animals/TaulaAnimals.tsx (selecció múltiple).
 * @remarks Control d'accés: només es munta des de components ja
 * protegits per a Admin/Veterinari. L'endpoint torna a validar el rol.
 */
export function ModalMoureAnimals({
  animalIds,
  lotOrigenId,
  onTancar,
  onMogut,
}: ModalMoureAnimalsProps) {
  const { estat, errorMsg, moureAnimals } = useMoureAnimals()
  const [lots, setLots] = useState<LotOpcio[]>([])
  const [zones, setZones] = useState<ZonaOpcio[]>([])
  const [corts, setCorts] = useState<CortOpcio[]>([])
  const [lotDestiId, setLotDestiId] = useState<number | ''>('')
  const [canviarUbicacio, setCanviarUbicacio] = useState(false)
  const [zonaDestiId, setZonaDestiId] = useState<number | ''>('')
  const [cortDestiId, setCortDestiId] = useState<number | ''>('')

  useEffect(() => {
    fetch('/api/lots')
      .then((res) => res.json())
      .then((json) => setLots(json.lots ?? []))
      .catch(() => setLots([]))

    fetch('/api/animals/catalegs')
      .then((res) => res.json())
      .then((json) => {
        setZones(json.zones ?? [])
        setCorts(json.corts ?? [])
      })
      .catch(() => {
        setZones([])
        setCorts([])
      })
  }, [])

  const lotsDisponibles = lots.filter((l) => l.id !== lotOrigenId)
  const cortsDeLaNau = zonaDestiId === '' ? [] : corts.filter((c) => c.zonaId === zonaDestiId)
  const canviaUbicacio = canviarUbicacio && zonaDestiId !== ''
  const potConfirmar = (lotDestiId !== '' || canviaUbicacio) && (!canviarUbicacio || zonaDestiId !== '')

  function handleCanviZona(valor: number | '') {
    setZonaDestiId(valor)
    setCortDestiId('')
  }

  async function handleConfirmar() {
    if (lotDestiId === '' && !canviaUbicacio) return
    try {
      await moureAnimals({
        animalIds,
        lotDestiId: lotDestiId !== '' ? Number(lotDestiId) : undefined,
        cortDestiId: canviaUbicacio && cortDestiId !== '' ? Number(cortDestiId) : undefined,
        zonaDestiId: canviaUbicacio && cortDestiId === '' ? Number(zonaDestiId) : undefined,
      })
      onMogut()
    } catch {
      // L'error ja queda reflectit a errorMsg del hook
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">
            Moure {animalIds.length === 1 ? '1 animal' : `${animalIds.length} animals`}
          </h2>
          <button
            onClick={onTancar}
            className="p-2 -mr-2 rounded-lg hover:bg-gray-100 min-h-[44px] min-w-[44px]"
            aria-label="Tancar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lot de destí</label>
            <select
              value={lotDestiId}
              onChange={(e) => setLotDestiId(e.target.value ? Number(e.target.value) : '')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
              disabled={estat === 'enviant'}
            >
              <option value="">Mantenir el lot actual</option>
              {lotsDisponibles.map((l) => (
                <option key={l.id} value={l.id}>{l.nomLot}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">
              Si no en selecciones cap, es manté el lot actual — útil per canviar només de cort.
            </p>
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={canviarUbicacio}
              onChange={(e) => {
                setCanviarUbicacio(e.target.checked)
                if (!e.target.checked) {
                  setZonaDestiId('')
                  setCortDestiId('')
                }
              }}
              disabled={estat === 'enviant'}
            />
            Canviar també la nau/cort de destí
          </label>

          {canviarUbicacio && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nau de destí *</label>
                <select
                  value={zonaDestiId}
                  onChange={(e) => handleCanviZona(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                  disabled={estat === 'enviant'}
                >
                  <option value="">Selecciona una nau</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.nom}</option>
                  ))}
                </select>
              </div>

              {zonaDestiId !== '' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Cort
                    <span className="font-normal text-gray-400"> (opcional)</span>
                  </label>
                  <select
                    value={cortDestiId}
                    onChange={(e) => setCortDestiId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                    disabled={estat === 'enviant'}
                  >
                    <option value="">Sense cort concreta (tota la nau)</option>
                    {cortsDeLaNau.map((c) => (
                      <option key={c.id} value={c.id}>{c.codiCort}</option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-400 mt-1">
                    Si no en selecciones cap, els animals queden assignats a la nau, sense cort concreta.
                  </p>
                </div>
              )}
            </>
          )}

          {errorMsg && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100">
          <button
            onClick={onTancar}
            className="px-4 py-2.5 text-gray-700 hover:bg-gray-100 font-medium rounded-lg min-h-[44px]"
          >
            Cancel·lar
          </button>
          <button
            onClick={handleConfirmar}
            disabled={!potConfirmar || estat === 'enviant'}
            className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                       font-medium rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {estat === 'enviant' ? 'Movent...' : 'Confirmar moviment'}
          </button>
        </div>
      </div>
    </div>
  )
}
