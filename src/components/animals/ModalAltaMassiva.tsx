'use client'

import { useState, useEffect, useRef } from 'react'
import { Upload, Download, CircleCheckBig } from 'lucide-react'
import { useAltaMassiva } from '@/hooks/useAltaMassiva'
import { Modal } from '@/components/ui/Modal'

type Catalegs = {
  races: { id: number; nomRaca: string }[]
  lots: { id: number; nomLot: string }[]
  zones: { id: number; nom: string }[]
  corts: { id: number; codiCort: string; nomZona: string; zonaId: number }[]
}

type ModalAltaMassivaProps = {
  onTancar: () => void
  onImportacioCompletada: () => void
}

const ESTAT_ESTIL: Record<string, string> = {
  valida: 'bg-white',
  duplicat_intern: 'bg-red-50',
  duplicat_bd: 'bg-amber-50',
  error: 'bg-amber-50',
}

const ESTAT_ETIQUETA: Record<string, string> = {
  valida: '',
  duplicat_intern: 'Duplicat al fitxer',
  duplicat_bd: 'Ja existeix a la BD',
  error: 'Error de format',
}

/**
 * Modal del flux complet d'alta massiva d'animals per fitxer Excel o CSV.
 *
 * Flux (docs/08_modul_llistat_actius.md, secció 4.3):
 *   1. Pujar fitxer .xlsx o .csv (mateixa validació per tots dos)
 *   2. Previsualització amb validació i detecció de duplicats
 *   3. Assignació base (raça, lot, cort) + confirmació
 *
 * @param props.onTancar - Callback per tancar el modal sense confirmar
 * @param props.onImportacioCompletada - Callback en confirmar amb èxit
 * @returns Modal amb els tres passos del flux
 *
 * @remarks MIGRACIÓ REACT QUERY/UI: usa el component <Modal> base
 * (src/components/ui/Modal.tsx) per a l'esquelet (overlay, capçalera,
 * tecla Escape). El peu es manté personalitzat amb <div> propi
 * perquè té més estats (idle/completat/reiniciar) del que
 * <ModalAccions> (pensat per a Cancel·lar/Confirmar simple) cobreix.
 * La invalidació de la query d'animals ja la fa useAltaMassiva()
 * internament — aquest component ja no necessita saber-ho.
 * @remarks Control d'accés: es munta des de la pàgina d'animals quan
 * rol === 'Admin'. Els endpoints tornen a validar el rol igualment.
 */
export function ModalAltaMassiva({ onTancar, onImportacioCompletada }: ModalAltaMassivaProps) {
  const {
    files,
    estat,
    errorGeneral,
    resultat,
    processarFitxer,
    alternarOmesa,
    confirmarImportacio,
    descarregarPlantilla,
    reiniciar,
  } = useAltaMassiva()

  const [catalegs, setCatalegs] = useState<Catalegs | null>(null)
  const [racaId, setRacaId] = useState<number | ''>('')
  const [lotMode, setLotMode] = useState<'existent' | 'nou'>('existent')
  const [lotId, setLotId] = useState<number | ''>('')
  const [lotNouNom, setLotNouNom] = useState('')
  const [zonaId, setZonaId] = useState<number | ''>('')
  const [cortId, setCortId] = useState<number | ''>('')
  const [pesMigKg, setPesMigKg] = useState('')
  const [modePreu, setModePreu] = useState<'per_animal' | 'total_lot'>('per_animal')
  const [preu, setPreu] = useState('')
  const [dataEntrada, setDataEntrada] = useState(() => new Date().toISOString().slice(0, 10))
  const inputFileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/animals/catalegs')
      .then((res) => res.json())
      .then(setCatalegs)
      .catch(() => setCatalegs({ races: [], lots: [], zones: [], corts: [] }))
  }, [])

  const cortsDeLaNau = zonaId === '' ? [] : (catalegs?.corts.filter((c) => c.zonaId === zonaId) ?? [])

  // Proposa com a "lot per defecte" el primer lot_nom trobat al fitxer
  // (si n'hi ha més d'un al document, es proposa el primer que es troba).
  // Si el nom no coincideix amb cap lot existent, es proposa crear-ne un
  // de nou amb aquell nom. Només actua si l'usuari encara no ha triat
  // res manualment (lotId i lotNouNom en blanc).
  useEffect(() => {
    if (!catalegs || files.length === 0) return
    if (lotId !== '' || lotNouNom.trim() !== '') return

    const primerLotFitxer = files
      .map((f) => f.dades.lot_nom?.trim())
      .find((nom): nom is string => !!nom)

    if (!primerLotFitxer) return

    const lotExistent = catalegs.lots.find(
      (l) => l.nomLot.trim().toLowerCase() === primerLotFitxer.toLowerCase()
    )

    if (lotExistent) {
      setLotMode('existent')
      setLotId(lotExistent.id)
    } else {
      setLotMode('nou')
      setLotNouNom(primerLotFitxer)
    }
  }, [files, catalegs, lotId, lotNouNom])

  const filesValides = files.filter((f) => f.estat === 'valida' && !f.omesa)
  const teFilesBloquejades = files.some((f) => f.estat === 'duplicat_intern' || f.estat === 'error')

  function handleFitxerSeleccionat(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) processarFitxer(file)
  }

  function handleReiniciar() {
    setLotMode('existent')
    setLotId('')
    setLotNouNom('')
    setZonaId('')
    setCortId('')
    setPesMigKg('')
    setModePreu('per_animal')
    setPreu('')
    setDataEntrada(new Date().toISOString().slice(0, 10))
    reiniciar()
  }

  function handleCanviZona(valor: number | '') {
    setZonaId(valor)
    setCortId('')
  }

  function handleConfirmar() {
    if (zonaId === '') return
    confirmarImportacio({
      racaId: racaId !== '' ? Number(racaId) : undefined,
      lotId: lotMode === 'existent' && lotId !== '' ? Number(lotId) : null,
      lotNouNom: lotMode === 'nou' && lotNouNom.trim() ? lotNouNom.trim() : null,
      cortId: cortId !== '' ? Number(cortId) : undefined,
      zonaId: cortId === '' ? Number(zonaId) : undefined,
      pesMigKg: pesMigKg.trim() ? Number(pesMigKg) : undefined,
      preuPerAnimal: modePreu === 'per_animal' && preu.trim() ? Number(preu) : undefined,
      preuTotalLot: modePreu === 'total_lot' && preu.trim() ? Number(preu) : undefined,
      dataEntrada: dataEntrada || undefined,
    })
  }

  const potConfirmar =
    filesValides.length > 0 &&
    !teFilesBloquejades &&
    zonaId !== '' &&
    dataEntrada !== '' &&
    (lotMode === 'existent' ? lotId !== '' : lotNouNom.trim().length > 0)

  const peu = (
    <>
      {estat === 'completat' ? (
        <button
          onClick={onImportacioCompletada}
          className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                     font-medium rounded-lg min-h-[44px]"
        >
          Tancar i actualitzar llistat
        </button>
      ) : (
        <>
          {files.length > 0 && (
            <button
              onClick={handleReiniciar}
              className="px-4 py-2.5 text-gray-700 hover:bg-gray-100 font-medium rounded-lg min-h-[44px]"
            >
              Tornar a començar
            </button>
          )}
          <button
            onClick={onTancar}
            className="px-4 py-2.5 text-gray-700 hover:bg-gray-100 font-medium rounded-lg min-h-[44px]"
          >
            Cancel·lar
          </button>
          {files.length > 0 && !teFilesBloquejades && (
            <button
              onClick={handleConfirmar}
              disabled={!potConfirmar || estat === 'confirmant'}
              className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                         font-medium rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {estat === 'confirmant' ? 'Important...' : 'Confirmar alta'}
            </button>
          )}
        </>
      )}
    </>
  )

  return (
    <Modal titol="Alta massiva d'animals" onTancar={onTancar} mida="xl" peu={peu}>
      {estat === 'completat' && resultat ? (
        <div className="text-center py-8">
          <CircleCheckBig size={48} className="mx-auto text-green-600 mb-3" />
          <p className="text-lg font-semibold text-gray-900">
            {resultat.nombreCreats} animals importats correctament
          </p>
        </div>
      ) : files.length === 0 ? (
        <div className="text-center py-10">
          <Upload size={40} className="mx-auto text-gray-400 mb-3" />
          <p className="text-gray-600 mb-2">
            Puja un fitxer Excel (.xlsx) o CSV amb les columnes: dib, data_naixement, sexe, lot_nom
          </p>

          <div className="max-w-sm mx-auto text-left bg-gray-50 rounded-lg px-4 py-3 mb-4 text-sm">
            <table className="w-full">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="pb-1 font-medium">Camp</th>
                  <th className="pb-1 font-medium">Obligatori</th>
                </tr>
              </thead>
              <tbody className="text-gray-700">
                <tr><td className="py-0.5">dib</td><td className="py-0.5">Sí</td></tr>
                <tr><td className="py-0.5">data_naixement</td><td className="py-0.5">No (AAAA-MM-DD o DD/MM/AAAA)</td></tr>
                <tr><td className="py-0.5">sexe</td><td className="py-0.5">No (Mascle/Femella)</td></tr>
                <tr><td className="py-0.5">lot_nom</td><td className="py-0.5">No</td></tr>
              </tbody>
            </table>
          </div>

          <button
            onClick={descarregarPlantilla}
            className="flex items-center gap-2 mx-auto mb-4 px-3 py-2 text-sm text-primary-600
                       hover:text-primary-700 font-medium"
          >
            <Download size={16} aria-hidden="true" />
            Descarregar plantilla Excel
          </button>

          <input
            ref={inputFileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFitxerSeleccionat}
            className="hidden"
          />
          <button
            onClick={() => inputFileRef.current?.click()}
            className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                       font-medium rounded-lg min-h-[44px]"
          >
            Seleccionar fitxer
          </button>
          {(estat === 'parsejant' || estat === 'comprovant') && (
            <p className="text-sm text-gray-500 mt-3">Processant...</p>
          )}
          {errorGeneral && (
            <p className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2 mt-4 inline-block">
              {errorGeneral}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <h3 className="font-medium text-gray-900 mb-2">
              Previsualització ({files.length} files)
            </h3>
            <div className="overflow-x-auto border border-gray-200 rounded-lg max-h-64 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-gray-50">
                  <tr className="text-left text-gray-500">
                    <th className="px-3 py-2 font-medium"></th>
                    <th className="px-3 py-2 font-medium">DIB</th>
                    <th className="px-3 py-2 font-medium">Naixement</th>
                    <th className="px-3 py-2 font-medium">Sexe</th>
                    <th className="px-3 py-2 font-medium">Lot</th>
                    <th className="px-3 py-2 font-medium">Estat</th>
                  </tr>
                </thead>
                <tbody>
                  {files.map((f) => (
                    <tr key={f.fila} className={`border-t border-gray-100 ${ESTAT_ESTIL[f.estat]}`}>
                      <td className="px-3 py-1.5">
                        {f.estat === 'duplicat_bd' && (
                          <input
                            type="checkbox"
                            checked={!f.omesa}
                            onChange={() => alternarOmesa(f.fila)}
                            aria-label={`Incloure fila ${f.fila}`}
                          />
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-gray-900">{f.dades.dib}</td>
                      <td className="px-3 py-1.5 text-gray-600">{f.dades.data_naixement || '—'}</td>
                      <td className="px-3 py-1.5 text-gray-600">{f.dades.sexe || '—'}</td>
                      <td className="px-3 py-1.5 text-gray-600">{f.dades.lot_nom || '—'}</td>
                      <td className="px-3 py-1.5 text-xs text-gray-600">
                        {ESTAT_ETIQUETA[f.estat]}
                        {f.errors.length > 0 && f.estat === 'error' && (
                          <span className="block text-red-600">{f.errors[0]}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {teFilesBloquejades && (
              <p className="text-sm text-amber-700 mt-2">
                Hi ha files amb errors o duplicats interns. Corregeix el fitxer i torna&apos;l a pujar.
              </p>
            )}
          </div>

          {!teFilesBloquejades && (
            <div className="border-t border-gray-100 pt-4 space-y-3">
              <h3 className="font-medium text-gray-900">
                Assignació base ({filesValides.length} animals)
              </h3>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Raça
                  <span className="font-normal text-gray-400"> (opcional)</span>
                </label>
                <select
                  value={racaId}
                  onChange={(e) => setRacaId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                >
                  <option value="">Sense raça assignada</option>
                  {catalegs?.races.map((r) => (
                    <option key={r.id} value={r.id}>{r.nomRaca}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lot per defecte
                  <span className="font-normal text-gray-400"> (les files amb lot propi l&apos;ignoren)</span>
                </label>
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setLotMode('existent')}
                    className={`px-3 py-1.5 rounded-lg text-sm ${lotMode === 'existent' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                  >
                    Lot existent
                  </button>
                  <button
                    type="button"
                    onClick={() => setLotMode('nou')}
                    className={`px-3 py-1.5 rounded-lg text-sm ${lotMode === 'nou' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                  >
                    Lot nou
                  </button>
                </div>
                {lotMode === 'existent' ? (
                  <select
                    value={lotId}
                    onChange={(e) => setLotId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                  >
                    <option value="">Selecciona un lot</option>
                    {catalegs?.lots.map((l) => (
                      <option key={l.id} value={l.id}>{l.nomLot}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={lotNouNom}
                    onChange={(e) => setLotNouNom(e.target.value)}
                    placeholder="Nom del lot nou"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                  />
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Data d&apos;entrada *</label>
                <input
                  type="date"
                  value={dataEntrada}
                  onChange={(e) => setDataEntrada(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Per defecte, avui — canvia-la si els animals ja eren a la granja abans de donar-los d&apos;alta al sistema.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nau de destí *</label>
                <select
                  value={zonaId}
                  onChange={(e) => handleCanviZona(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                >
                  <option value="">Selecciona una nau</option>
                  {catalegs?.zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.nom}</option>
                  ))}
                </select>
              </div>

              {zonaId !== '' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Cort
                    <span className="font-normal text-gray-400"> (opcional)</span>
                  </label>
                  <select
                    value={cortId}
                    onChange={(e) => setCortId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                  >
                    <option value="">Sense cort concreta (tota la nau)</option>
                    {cortsDeLaNau.map((c) => (
                      <option key={c.id} value={c.id}>{c.codiCort}</option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-400 mt-1">
                    Si no en selecciones cap, els animals queden assignats a la nau i podràs repartir-los per corts més endavant.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Pes mitjà (kg)
                  <span className="font-normal text-gray-400"> (opcional — es desa com a pesatge inicial de cada animal)</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={pesMigKg}
                  onChange={(e) => setPesMigKg(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Preu de compra
                  <span className="font-normal text-gray-400"> (opcional — es té en compte al mòdul de Costos)</span>
                </label>
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setModePreu('per_animal')}
                    className={`px-3 py-1.5 rounded-lg text-sm ${modePreu === 'per_animal' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                  >
                    Preu per animal
                  </button>
                  <button
                    type="button"
                    onClick={() => setModePreu('total_lot')}
                    className={`px-3 py-1.5 rounded-lg text-sm ${modePreu === 'total_lot' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                  >
                    Import total del lot
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={preu}
                  onChange={(e) => setPreu(e.target.value)}
                  placeholder={modePreu === 'per_animal' ? '€ per animal' : '€ total, es reparteix a parts iguals'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
                />
                {modePreu === 'total_lot' && preu.trim() && filesValides.length > 0 && (
                  <p className="text-xs text-gray-400 mt-1">
                    Equival a {(Number(preu) / filesValides.length).toFixed(2)} € per animal ({filesValides.length} animals).
                  </p>
                )}
              </div>

              {errorGeneral && (
                <p className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
                  {errorGeneral}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
