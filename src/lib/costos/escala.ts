/**
 * Genera un màxim "arrodonit" i una llista de marques (ticks) per a
 * l'eix Y d'un gràfic de barres, a partir del valor màxim real de les
 * dades — algorisme estàndard de "nice numbers" (mateix criteri que
 * D3/Vega): les marques cauen sempre en xifres netes (0 / 1.000 /
 * 2.000...), mai en valors com 1.847.
 *
 * @param maxValor - Valor màxim real present a les dades
 * @param nombreMarques - Nombre de trams desitjats (per defecte 4, és a dir 5 marques incloent el 0)
 * @returns El màxim arrodonit de l'eix, i l'array de marques de 0 a aquest màxim
 */
export function calcularMarquesEix(
  maxValor: number,
  nombreMarques = 4
): { maxEix: number; marques: number[] } {
  if (maxValor <= 0) {
    return { maxEix: 1, marques: [0, 1] }
  }

  const pasBrut = maxValor / nombreMarques
  const magnitud = Math.pow(10, Math.floor(Math.log10(pasBrut)))
  const residu = pasBrut / magnitud

  let pasNet: number
  if (residu > 5) pasNet = 10 * magnitud
  else if (residu > 2) pasNet = 5 * magnitud
  else if (residu > 1) pasNet = 2 * magnitud
  else pasNet = magnitud

  const maxEix = Math.ceil(maxValor / pasNet) * pasNet
  const marques: number[] = []
  for (let t = 0; t <= maxEix + 1e-9; t += pasNet) {
    marques.push(Math.round(t * 100) / 100)
  }

  return { maxEix, marques }
}
