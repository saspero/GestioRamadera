'use client'

import { useRef } from 'react'
import { Upload, CircleCheckBig } from 'lucide-react'
import { useImportarMedicaments } from '@/hooks/useImportarMedicaments'
import { Modal } from '@/components/ui/Modal'

type ModalImportarMedicamentsProps = {
  onTancar: () => void
  onImportacioCompletada: () => void
}

const ESTAT_ESTIL: Record<string, string> = {
  valida: 'bg-white',
  duplicat_intern: 'bg-red-50',
  duplicat_bd: 'bg-blue-50',
  error: 'bg-amber-50',
}

const ESTAT_ETIQUETA: Record<string, string> = {
  valida: '',
  duplicat_intern: 'Duplicat al fitxer',
  duplicat_bd: 'S\'actualitzarà l\'estoc',
  error: 'Error de format',
}

/**
 * Modal del flux d'importació massiva de medicaments per CSV.
 *
 * @param props.onTancar - Callback per tancar sense confirmar
 * @param props.onImportacioCompletada - Callback en confirmar amb èxit
 * @returns Modal amb els passos del flux d'importació
 *
 * @remarks MIGRACIÓ REACT QUERY/UI: usa el component <Modal> base
 * per a l'esquelet. La invalidació de queryKeys.sanitari.medicaments
 * ja la fa useImportarMedicaments() internament.
 * @remarks Control d'accés: només es munta des de la pàgina de
 * Sanitari quan rol === 'Admin' || 'Veterinari'.
 */
export function ModalImportarMedicaments({
  onTancar,
  onImportacioCompletada,
}: ModalImportarMedicamentsProps) {
  const { files, estat, errorGeneral, resultat, processarFitxer, confirmarImportacio, reiniciar } =
    useImportarMedicaments()
  const inputFileRef = useRef<HTMLInputElement>(null)

  const teFilesBloquejades = files.some((f) => f.estat === 'duplicat_intern' || f.estat === 'error')
  const filesImportables = files.filter((f) => f.estat === 'valida' || f.estat === 'duplicat_bd')

  function handleFitxerSeleccionat(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) processarFitxer(file)
  }

  const peu = (
    <>
      {estat === 'completat' ? (
        <button
          onClick={onImportacioCompletada}
          className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                     font-medium rounded-lg min-h-[44px]"
        >
          Tancar i actualitzar inventari
        </button>
      ) : (
        <>
          {files.length > 0 && (
            <button
              onClick={reiniciar}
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
              onClick={confirmarImportacio}
              disabled={filesImportables.length === 0 || estat === 'confirmant'}
              className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                         font-medium rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {estat === 'confirmant' ? 'Important...' : 'Confirmar càrrega'}
            </button>
          )}
        </>
      )}
    </>
  )

  return (
    <Modal titol="Carregar CSV de fàrmacs" onTancar={onTancar} mida="xl" peu={peu}>
      {estat === 'completat' && resultat ? (
        <div className="text-center py-8">
          <CircleCheckBig size={48} className="mx-auto text-green-600 mb-3" />
          <p className="text-lg font-semibold text-gray-900">
            {resultat.nombreEntradesCreades} entrades noves
            {resultat.nombreEntradesActualitzades > 0 && `, ${resultat.nombreEntradesActualitzades} amb estoc actualitzat`}
            {resultat.nombreCatalegsCreats > 0 && `, ${resultat.nombreCatalegsCreats} medicaments nous al catàleg`}
          </p>
        </div>
      ) : files.length === 0 ? (
        <div className="text-center py-10">
          <Upload size={40} className="mx-auto text-gray-400 mb-3" />
          <p className="text-gray-600 mb-4">
            Puja un fitxer CSV amb les columnes: nom_medicament, principi_actiu, lot,
            nombre_unitats, unitat_paquet, quantitat_per_unitat, unitat_contingut,
            posologia, preu, dies_supressio
          </p>
          <p className="text-xs text-gray-400 mb-4">
            La columna &quot;preu&quot; és el preu d&apos;una sola unitat (ampolla/sobre), no el total de la fila.
          </p>
          <input
            ref={inputFileRef}
            type="file"
            accept=".csv"
            onChange={handleFitxerSeleccionat}
            className="hidden"
          />
          <button
            onClick={() => inputFileRef.current?.click()}
            className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white
                       font-medium rounded-lg min-h-[44px]"
          >
            Seleccionar fitxer CSV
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
        <div className="space-y-4">
          <h3 className="font-medium text-gray-900">
            Previsualització ({files.length} files)
          </h3>
          <div className="overflow-x-auto border border-gray-200 rounded-lg max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50">
                <tr className="text-left text-gray-500">
                  <th className="px-3 py-2 font-medium">Medicament</th>
                  <th className="px-3 py-2 font-medium">Lot</th>
                  <th className="px-3 py-2 font-medium">Unitats</th>
                  <th className="px-3 py-2 font-medium">Contingut/unitat</th>
                  <th className="px-3 py-2 font-medium">Preu/unitat</th>
                  <th className="px-3 py-2 font-medium">Supressió</th>
                  <th className="px-3 py-2 font-medium">Estat</th>
                </tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.fila} className={`border-t border-gray-100 ${ESTAT_ESTIL[f.estat]}`}>
                    <td className="px-3 py-1.5 text-gray-900">{f.dades.nom_medicament}</td>
                    <td className="px-3 py-1.5 text-gray-600">{f.dades.lot}</td>
                    <td className="px-3 py-1.5 text-gray-600">{f.dades.nombre_unitats} {f.dades.unitat_paquet}</td>
                    <td className="px-3 py-1.5 text-gray-600">{f.dades.quantitat_per_unitat} {f.dades.unitat_contingut}</td>
                    <td className="px-3 py-1.5 text-gray-600">{f.dades.preu}</td>
                    <td className="px-3 py-1.5 text-gray-600">{f.dades.dies_supressio}</td>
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
            <p className="text-sm text-amber-700">
              Hi ha files amb errors o duplicats interns. Corregeix el fitxer i torna&apos;l a pujar.
            </p>
          )}
          {errorGeneral && (
            <p className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">{errorGeneral}</p>
          )}
        </div>
      )}
    </Modal>
  )
}
