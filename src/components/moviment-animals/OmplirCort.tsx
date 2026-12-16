'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ArrowRight, Undo2, AlertTriangle } from 'lucide-react'
import { CercadorRapid } from '@/components/shared/CercadorRapid'
import { invalidarAnimals } from '@/lib/query/invalidarAnimals'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError, toastAvis } from '@/lib/toast/toastHelpers'
import type { AnimalActiu } from '@/types/db'
import type { DestiMoviment } from '@/types/moviment'

type EntradaSessio = {
  animalId: number
  dib: string
  origenCortId: number | null
  origenZonaId: number | null
  origenEtiqueta: string
}

type OmplirCortProps = {
  desti: DestiMoviment
  onCortSeguent: () => void
  onCanviarNau: () => void
}

/**
 * Pas 3 del flux "Moviment Animals": cerca ràpida per DIB i afegit
 * immediat a la cort/nau de destí, un animal a la vegada.
 *
 * @remarks Sense debounce ni petició de xarxa per cada tecla: es
 * filtra al client sobre la llista d'animals actius ja carregada
 * (mateixa font que la pantalla Animals) — més àgil per a l'ús a peu
 * de granja que el patró habitual de cerca amb debounce contra el
 * servidor.
 * @remarks Avís de duplicat (decisió confirmada amb l'usuari): si
 * l'animal cercat JA és a la cort/nau de destí, es mostra un avís i
 * NO es torna a moure — evita moviments en fals mentre es va
 * escanejant DIB ràpidament.
 * @remarks "Desfer": cada animal afegit en aquesta sessió es pot
 * desfer, tornant-lo a la seva cort/nau d'origen (capturada just
 * abans de moure'l) — no hi ha cap endpoint especial, és la mateixa
 * crida de moviment amb el destí invertit.
 */
export function OmplirCort({ desti, onCortSeguent, onCanviarNau }: OmplirCortProps) {
  const queryClient = useQueryClient()
  const [cerca, setCerca] = useState('')
  const [sessio, setSessio] = useState<EntradaSessio[]>([])

  const { data: animals = [] } = useQuery<AnimalActiu[]>({
    queryKey: queryKeys.animals.llistat(''),
    queryFn: () => fetch('/api/animals').then((res) => res.json()).then((j) => j.animals ?? []),
  })

  const mutacio = useMutation({
    mutationFn: async (params: { animalId: number; cortDestiId?: number; zonaDestiId?: number }) => {
      const res = await fetch('/api/animals/moviment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en moure l\'animal')
      return json
    },
    onSuccess: () => {
      invalidarAnimals(queryClient)
    },
    onError: (err) => toastError(err, 'Error en moure l\'animal'),
  })

  function jaHiEs(animal: AnimalActiu): boolean {
    return desti.tipus === 'cort'
      ? animal.cortId === desti.id
      : animal.zonaId === desti.id && animal.cortId === null
  }

  async function afegirAnimal(animal: AnimalActiu) {
    if (jaHiEs(animal)) {
      toastAvis(`${animal.dib} ja és en aquesta ${desti.tipus === 'cort' ? 'cort' : 'nau'}`)
      return
    }
    const origenCortId = animal.cortId
    const origenZonaId = animal.zonaId
    const origenEtiqueta = animal.codiCort ?? animal.nomZona ?? 'Sense assignar'

    try {
      await mutacio.mutateAsync({
        animalId: animal.id,
        cortDestiId: desti.tipus === 'cort' ? desti.id : undefined,
        zonaDestiId: desti.tipus === 'zona' ? desti.id : undefined,
      })
      setSessio((prev) => [
        { animalId: animal.id, dib: animal.dib, origenCortId, origenZonaId, origenEtiqueta },
        ...prev,
      ])
      toastExit(`${animal.dib} mogut a ${desti.etiqueta}`)
      setCerca('')
    } catch {
      // ja notificat pel onError de la mutació
    }
  }

  async function desferAnimal(entrada: EntradaSessio) {
    if (entrada.origenCortId === null && entrada.origenZonaId === null) return
    try {
      await mutacio.mutateAsync({
        animalId: entrada.animalId,
        cortDestiId: entrada.origenCortId ?? undefined,
        zonaDestiId: entrada.origenCortId === null ? (entrada.origenZonaId ?? undefined) : undefined,
      })
      setSessio((prev) => prev.filter((e) => e.animalId !== entrada.animalId))
      toastExit(`${entrada.dib} tornat a ${entrada.origenEtiqueta}`)
    } catch {
      // ja notificat
    }
  }

  const cercaNormalitzada = cerca.trim().toLowerCase()
  const resultats =
    cercaNormalitzada.length > 0
      ? animals.filter((a) => a.dib.toLowerCase().includes(cercaNormalitzada)).slice(0, 8)
      : []

  const animalsAqui = animals.filter((a) =>
    desti.tipus === 'cort' ? a.cortId === desti.id : a.zonaId === desti.id && a.cortId === null
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            onClick={onCanviarNau}
            className="text-gray-500 hover:text-gray-700 flex items-center gap-1"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {desti.zonaNom}
          </button>
          <span className="text-gray-300">/</span>
          <span className="font-semibold text-gray-900">{desti.etiqueta}</span>
        </div>
        <button
          type="button"
          onClick={onCortSeguent}
          className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1"
        >
          Cort següent
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <CercadorRapid valor={cerca} onChange={setCerca} placeholder="Cerca pel DIB per afegir-lo..." />

        {resultats.length > 0 && (
          <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 overflow-hidden">
            {resultats.map((animal) => {
              const ocupat = jaHiEs(animal)
              return (
                <button
                  key={animal.id}
                  type="button"
                  disabled={ocupat || mutacio.isPending}
                  onClick={() => afegirAnimal(animal)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-left disabled:opacity-70 ${
                    ocupat ? 'bg-amber-50 cursor-default' : 'hover:bg-gray-50'
                  }`}
                >
                  <div>
                    <p className="font-medium text-gray-900">{animal.dib}</p>
                    <p className="text-xs text-gray-500">{animal.codiCort ?? animal.nomZona ?? 'Sense assignar'}</p>
                  </div>
                  {ocupat && (
                    <span className="flex items-center gap-1 text-xs text-amber-700 font-medium shrink-0">
                      <AlertTriangle size={14} aria-hidden="true" />
                      Ja hi és
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {cercaNormalitzada.length > 0 && resultats.length === 0 && (
          <p className="text-sm text-gray-400">Cap animal trobat amb aquest DIB.</p>
        )}
      </div>

      {sessio.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-900 mb-2">Afegits en aquesta sessió</h2>
          <ul className="space-y-1.5">
            {sessio.map((entrada) => (
              <li key={entrada.animalId} className="flex items-center justify-between text-sm">
                <span className="text-gray-700">
                  {entrada.dib} <span className="text-gray-400">— venia de {entrada.origenEtiqueta}</span>
                </span>
                <button
                  type="button"
                  onClick={() => desferAnimal(entrada)}
                  disabled={mutacio.isPending}
                  className="flex items-center gap-1 text-xs text-gray-500 hover:text-red-600 disabled:opacity-50"
                >
                  <Undo2 size={14} aria-hidden="true" />
                  Desfer
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <h2 className="text-sm font-semibold text-gray-900 mb-2">
          Animals a {desti.etiqueta} ({animalsAqui.length})
        </h2>
        {animalsAqui.length === 0 ? (
          <p className="text-sm text-gray-400">Encara no hi ha cap animal.</p>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-sm text-gray-700">
            {animalsAqui.map((a) => (
              <li key={a.id} className="flex items-center gap-1.5">
                {a.dib}
                {sessio.some((e) => e.animalId === a.id) && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-primary-50 text-primary-700 rounded-full font-medium">
                    nou
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
