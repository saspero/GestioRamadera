import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'

/**
 * Genera i descarrega un PDF tabular a partir d'una taula de dades.
 * 100% client-side (com l'exportació Excel) — no calen crides de
 * xarxa ni tocar el CSP.
 *
 * @param titol - Títol mostrat a la capçalera del document
 * @param capçaleres - Etiquetes de columna, en l'ordre de sortida
 * @param files - Files de dades, cada una amb el mateix nombre de valors que `capçaleres`
 * @param nomFitxer - Nom del fitxer descarregat, sense extensió
 *
 * @remarks Orientació apaïsada automàtica a partir de 6 columnes —
 * evita que un llistat ample quedi retallat en vertical.
 * @remarks La font per defecte (Helvetica/WinAnsi) cobreix Latin-1,
 * suficient per als accents catalans (à, é, í, ó, ú, ï, ü, ç, ·)
 * sense necessitat d'incrustar cap font pròpia.
 */
export function exportarPdf(
  titol: string,
  capçaleres: string[],
  files: (string | number | boolean | null)[][],
  nomFitxer: string
): void {
  const orientation = capçaleres.length > 6 ? 'landscape' : 'portrait'
  const doc = new jsPDF({ orientation, unit: 'pt' })

  doc.setFontSize(14)
  doc.text(titol, 40, 36)
  doc.setFontSize(9)
  doc.setTextColor(120)
  doc.text(`Generat el ${new Date().toLocaleDateString('ca-ES')} · ${files.length} registres`, 40, 52)
  doc.setTextColor(0)

  autoTable(doc, {
    startY: 64,
    head: [capçaleres],
    body: files.map((f) => f.map((v) => (v === null || v === undefined ? '' : String(v)))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [47, 93, 79] },
    margin: { left: 40, right: 40 },
  })

  doc.save(`${nomFitxer}.pdf`)
}
