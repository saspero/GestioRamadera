import * as XLSX from 'xlsx'

/**
 * Genera i descarrega un fitxer Excel (.xlsx) a partir d'una taula de
 * dades (capçaleres + files). Mateix patró que `descarregarPlantilla`
 * a src/hooks/useAltaMassiva.ts (aoa_to_sheet + XLSX.write + Blob),
 * generalitzat per a taules de mida variable.
 *
 * @param capçaleres - Etiquetes de columna, en l'ordre de sortida
 * @param files - Files de dades, cada una amb el mateix nombre de valors que `capçaleres`
 * @param nomFitxer - Nom del fitxer descarregat, sense extensió
 * @param nomFulla - Nom de la fulla dins el llibre (per defecte 'Llistat')
 */
export function exportarExcel(
  capçaleres: string[],
  files: (string | number | boolean | null)[][],
  nomFitxer: string,
  nomFulla = 'Llistat'
): void {
  const dades = [capçaleres, ...files.map((f) => f.map((v) => v ?? ''))]
  const fulla = XLSX.utils.aoa_to_sheet(dades)
  fulla['!cols'] = capçeraAmples(capçaleres)

  const llibre = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(llibre, fulla, nomFulla)

  const buffer = XLSX.write(llibre, { bookType: 'xlsx', type: 'array' })
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const enllac = document.createElement('a')
  enllac.href = url
  enllac.download = `${nomFitxer}.xlsx`
  enllac.click()
  URL.revokeObjectURL(url)
}

/** Amplada de columna proporcional a la llargada de l'etiqueta, amb un mínim raonable. */
function capçeraAmples(capçaleres: string[]) {
  return capçaleres.map((c) => ({ wch: Math.max(c.length + 2, 12) }))
}
