/**
 * Formata un número seguint la convenció numèrica del projecte:
 * separador decimal amb coma i separador de milers amb punt
 * (Ex: 1.234,56), tal com estableix docs/README.md.
 *
 * @param valor - Número a formatar
 * @param decimals - Nombre de decimals a mostrar (per defecte 0)
 * @returns Cadena formatada segons la convenció catalana
 *
 * @remarks Utilitza Intl.NumberFormat amb locale 'ca-ES', que ja
 * aplica coma decimal i punt de milers nativament.
 */
export function formatNumber(valor: number, decimals = 0): string {
  return new Intl.NumberFormat('ca-ES', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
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
