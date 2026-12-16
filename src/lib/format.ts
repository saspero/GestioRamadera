/**
 * Formata un número seguint la convenció numèrica del projecte:
 * separador decimal amb coma i separador de milers amb punt
 * (Ex: 1.234,56), tal com estableix docs/README.md.
 *
 * @param valor - Número a formatar
 * @param decimals - Nombre fix de decimals. Si s'omet, es mostren els
 * que tingui el valor, fins a 3 (la precisió de dosis i tones a la BD)
 * @returns Cadena formatada segons la convenció catalana
 *
 * @remarks Utilitza Intl.NumberFormat amb locale 'ca-ES', que ja
 * aplica coma decimal i punt de milers nativament. `useGrouping:
 * 'always'` és necessari perquè, per defecte, 'ca-ES' no posa el punt
 * als números de quatre xifres (1234 en lloc de 1.234).
 * @remarks FIX (desembre 2026): abans, sense `decimals` s'arrodonia a
 * enters — una dosi d'1,5 ml es mostrava com "2" i 3,20 €/kg com "3".
 */
export function formatNumber(valor: number, decimals?: number): string {
  return new Intl.NumberFormat('ca-ES', {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: decimals ?? 3,
    useGrouping: 'always',
  }).format(valor)
}

/**
 * Formata una data ISO (AAAA-MM-DD, o un timestamp ISO complet) o un
 * objecte Date al format de visualització DD/MM/AAAA.
 *
 * @param data - Data en format ISO (Ex: '2026-07-09' o '2026-07-09T00:00:00.000Z') o objecte Date
 * @returns Data formatada (Ex: '09/07/2026')
 *
 * @remarks FIX (agost 2026): les columnes `date`/`timestamptz` de
 * Postgres arriben com a objecte `Date` dins de `queryTenant` (`pg`
 * les parseja automàticament), però un cop travessen `NextResponse.json()`
 * es serialitzen a un ISO complet (`AAAA-MM-DDTHH:mm:ss.sssZ`) — al
 * client ja no són `instanceof Date`, són strings. Abans només es
 * tallava als 10 primers caràcters quan `data` ja era un `Date` al
 * servidor; una string amb la part horària es dividia tal qual per
 * `-`, deixant `THH:mm:ss.sssZ` dins del "dia" (Ex: '09T00:00:00.000Z').
 * Ara sempre es talla als 10 primers caràcters abans de dividir,
 * tant si `data` ja era un `Date` com si és qualsevol de les dues
 * variants de string.
 */
export function formatDate(data: string | Date): string {
  const dataIso = data instanceof Date ? data.toISOString() : data
  const [any, mes, dia] = dataIso.slice(0, 10).split('-')
  return `${dia}/${mes}/${any}`
}
