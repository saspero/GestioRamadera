'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/queryKeys'
import { toastExit, toastError } from '@/lib/toast/toastHelpers'
import type { RegistrarBaixaMassivaInput } from '@/lib/validators/baixes'

/**
 * Hook que gestiona l'enviament d'una baixa massiva (venda a
 * escorxador) des de la selecció múltiple a la taula d'Animals.
 *
 * @returns Estat de la mutació i la funció per confirmar la baixa
 *
 * @remarks Invalida queryKeys.animals.all (els animals donats de
 * baixa deixen de sortir al llistat actiu) i queryKeys.lots.all
 * (canvia el recompte dels lots implicats) en tenir èxit — mateix
 * patró que useMoureAnimals.
 * @remarks Control d'accés: aquest hook no fa cap comprovació de rol.
 * L'endpoint POST /api/animals/baixa-massiva torna a validar el rol
 * i el bloqueig comercial igualment.
 */
export function useBaixaMassiva() {
  const queryClient = useQueryClient()

  const mutacio = useMutation({
    mutationFn: async (params: RegistrarBaixaMassivaInput) => {
      const res = await fetch('/api/animals/baixa-massiva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error en registrar la baixa massiva')
      return json as { nombreDonatsBaixa: number }
    },
    onSuccess: (resultat) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.animals.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.lots.all })
      toastExit(
        resultat.nombreDonatsBaixa === 1
          ? '1 animal donat de baixa correctament'
          : `${resultat.nombreDonatsBaixa} animals donats de baixa correctament`
      )
    },
    onError: (err) => toastError(err, 'Error en registrar la baixa massiva'),
  })

  return {
    estat: mutacio.isPending ? 'enviant' : mutacio.isSuccess ? 'completat' : mutacio.isError ? 'error' : 'idle',
    errorMsg: mutacio.error instanceof Error ? mutacio.error.message : null,
    confirmarBaixaMassiva: mutacio.mutateAsync,
    reiniciar: mutacio.reset,
  }
}
