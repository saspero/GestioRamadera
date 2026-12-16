'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidarAnimals } from '@/lib/query/invalidarAnimals'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'

/**
 * Envia una sortida (Venda, Mort o Abarrar) i refresca tot el que en
 * depèn. Compartit pels tres formularis de la pestanya Sortides.
 *
 * @param url - Endpoint del tipus de sortida
 * @param onRegistrada - Callback en registrar-la amb èxit (netejar el formulari)
 * @returns Mutació de React Query; el cos de la petició es passa a `mutate`
 *
 * @remarks Control d'accés: no comprova cap rol; ho fa cada endpoint.
 */
export function useRegistrarSortida(url: string, onRegistrada: () => void) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (body: unknown) => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en registrar la sortida')
      return json as { nombreDonatsBaixa?: number }
    },
    onSuccess: (json) => {
      invalidarAnimals(queryClient)
      const n = json.nombreDonatsBaixa ?? 1
      toastExit(n === 1 ? '1 sortida registrada' : `${n} sortides registrades`)
      onRegistrada()
    },
    onError: (err) => toastError(err, 'Error en registrar la sortida'),
  })
}
