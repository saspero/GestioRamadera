import type { DefinicioCampLlistat, DefinicioOrigenLlistat, OrigenLlistat } from '@/types/llistats'

/**
 * Mida màxima de pàgina per a previsualització (mateix criteri que
 * `MIDA_PAGINA_MAX` a src/app/api/animals/route.ts). Definida aquí
 * (no a src/lib/db/queries/llistats.ts) perquè aquest fitxer és
 * segur d'importar des de components client — el fitxer de queries
 * arrossega `pg`, que no es pot carregar al navegador.
 */
export const MIDA_PAGINA_MAX_LLISTATS = 100

/**
 * Límit dur de files per a una exportació (Excel/PDF) — evita que un
 * llistat sense filtres bloquegi el navegador generant un fitxer
 * gegant.
 */
export const MIDA_EXPORT_MAX = 5000

/**
 * Catàleg de camps disponibles per a llistats, per origen.
 *
 * @remarks Aquest fitxer és SEGUR d'importar des del client — només
 * conté metadada descriptiva (clau, etiqueta, tipus), mai fragments
 * SQL. La traducció clau→SQL viu exclusivament a
 * `src/lib/db/queries/llistats.ts` (servidor), que valida cada clau
 * rebuda del client contra aquest mateix conjunt de claus abans de
 * construir cap consulta — és la whitelist que fa segur el "llistat
 * totalment personalitzable" sense obrir la porta a SQL arbitrari.
 * @remarks Si afegeixes o treus una clau aquí, fes el mateix canvi a
 * `CATALEG_SQL` a `src/lib/db/queries/llistats.ts` — han d'estar
 * sempre sincronitzats (mateix conjunt exacte de claus per origen).
 */
export const ORIGENS: DefinicioOrigenLlistat[] = [
  {
    key: 'animals',
    label: 'Animals',
    descripcio: 'Una fila per animal, amb la seva ubicació, raça i darreres dades sanitàries/de producció.',
    rolsPermesos: ['Admin', 'Veterinari'],
  },
  {
    key: 'tractaments',
    label: 'Tractaments',
    descripcio: 'Una fila per tractament aplicat, amb l\'animal i el medicament.',
    rolsPermesos: ['Admin', 'Veterinari'],
  },
  {
    key: 'baixes',
    label: 'Baixes',
    descripcio: 'Una fila per baixa (venda, mort o abarrar).',
    rolsPermesos: ['Admin', 'Veterinari'],
  },
  {
    key: 'registre_pes',
    label: 'Pesades',
    descripcio: 'Una fila per pesada registrada.',
    rolsPermesos: ['Admin', 'Veterinari'],
  },
  {
    key: 'registre_llet',
    label: 'Producció de llet',
    descripcio: 'Una fila per registre de producció de llet.',
    rolsPermesos: ['Admin', 'Veterinari'],
  },
  {
    key: 'estoc',
    label: 'Estoc',
    descripcio: 'Una fila per sitja o magatzem, amb l\'estoc actual i l\'estat d\'alerta.',
    rolsPermesos: ['Admin'],
  },
]

export const CATALEG_PER_ORIGEN: Record<OrigenLlistat, DefinicioCampLlistat[]> = {
  animals: [
    { key: 'dib', label: 'DIB', grup: 'Dades bàsiques', tipus: 'text' },
    { key: 'data_naixement', label: 'Data de naixement', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'edat_dies', label: 'Edat (dies)', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'sexe', label: 'Sexe', grup: 'Dades bàsiques', tipus: 'enum', valorsEnum: ['Mascle', 'Femella'] },
    { key: 'estat_salut', label: 'Estat de salut', grup: 'Dades bàsiques', tipus: 'enum', valorsEnum: ['Sa', 'En tractament', 'Observació', 'Crític'] },
    { key: 'estat_actiu', label: 'Actiu', grup: 'Dades bàsiques', tipus: 'booleà' },
    { key: 'preu_compra', label: 'Preu de compra', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'creat_el', label: 'Data d\'alta al sistema', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'raca_nom', label: 'Raça', grup: 'Raça', tipus: 'text' },
    { key: 'ubicacio_nom', label: 'Granja', grup: 'Ubicació actual', tipus: 'text' },
    { key: 'zona_nom', label: 'Nau/Pastura', grup: 'Ubicació actual', tipus: 'text' },
    { key: 'cort_codi', label: 'Cort', grup: 'Ubicació actual', tipus: 'text' },
    { key: 'lot_nom', label: 'Lot', grup: 'Ubicació actual', tipus: 'text' },
    { key: 'data_entrada_lot', label: 'Data d\'entrada al lot', grup: 'Ubicació actual', tipus: 'data' },
    { key: 'darrer_tractament_medicament', label: 'Darrer medicament aplicat', grup: 'Sanitari', tipus: 'text', filtrable: false },
    { key: 'darrer_tractament_data', label: 'Data del darrer tractament', grup: 'Sanitari', tipus: 'data', filtrable: false },
    { key: 'en_supressio', label: 'En període de supressió', grup: 'Sanitari', tipus: 'booleà' },
    { key: 'ultim_pes_kg', label: 'Últim pes (kg)', grup: 'Producció', tipus: 'numero', filtrable: false },
    { key: 'ultim_pes_data', label: 'Data de l\'últim pes', grup: 'Producció', tipus: 'data', filtrable: false },
    { key: 'ultima_llet_litres', label: 'Última producció de llet (l)', grup: 'Producció', tipus: 'numero', filtrable: false },
    { key: 'ultima_llet_data', label: 'Data de l\'última producció de llet', grup: 'Producció', tipus: 'data', filtrable: false },
    { key: 'baixa_motiu', label: 'Motiu de baixa', grup: 'Baixa', tipus: 'enum', valorsEnum: ['Venda', 'Mort', 'Abarrar'] },
    { key: 'baixa_data', label: 'Data de baixa', grup: 'Baixa', tipus: 'data' },
  ],
  tractaments: [
    { key: 'data_inici', label: 'Data d\'inici', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'data_fi_prevista', label: 'Data fi prevista', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'data_fi_real', label: 'Data fi real', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'dosi_aplicada', label: 'Dosi aplicada', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'unitat_dosi', label: 'Unitat de dosi', grup: 'Dades bàsiques', tipus: 'text' },
    { key: 'data_alliberament', label: 'Data d\'alliberament comercial', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'bloqueig_moviment_dies', label: 'Dies de bloqueig de moviment', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'data_fi_bloqueig_moviment', label: 'Data fi de bloqueig de moviment', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'cost_calculat', label: 'Cost', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'notes', label: 'Notes', grup: 'Dades bàsiques', tipus: 'text', filtrable: false },
    { key: 'animal_dib', label: 'DIB de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'animal_raca', label: 'Raça de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'animal_lot', label: 'Lot de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'medicament_nom', label: 'Medicament', grup: 'Medicament', tipus: 'text' },
    { key: 'medicament_principi_actiu', label: 'Principi actiu', grup: 'Medicament', tipus: 'text' },
    { key: 'medicament_lot', label: 'Lot del medicament', grup: 'Medicament', tipus: 'text' },
    { key: 'aplicat_per_nom', label: 'Aplicat per', grup: 'Auditoria', tipus: 'text' },
  ],
  baixes: [
    { key: 'motiu', label: 'Motiu', grup: 'Dades bàsiques', tipus: 'enum', valorsEnum: ['Venda', 'Mort', 'Abarrar'] },
    { key: 'data_baixa', label: 'Data de baixa', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'pes_viu_kg', label: 'Pes viu (kg)', grup: 'Venda', tipus: 'numero' },
    { key: 'pes_canal_kg', label: 'Pes en canal (kg)', grup: 'Venda', tipus: 'numero' },
    { key: 'preu_kg', label: 'Preu per kg', grup: 'Venda', tipus: 'numero' },
    { key: 'cost_transport', label: 'Cost de transport', grup: 'Venda', tipus: 'numero' },
    { key: 'comprador_escorxador', label: 'Comprador / Escorxador', grup: 'Venda', tipus: 'text' },
    { key: 'causa_mort', label: 'Causa de mort', grup: 'Mort', tipus: 'text' },
    { key: 'codi_recollida_cadavers', label: 'Codi de recollida de cadàvers', grup: 'Mort', tipus: 'text' },
    { key: 'pes_entrada_kg', label: 'Pes d\'entrada (kg, abarrar)', grup: 'Abarrar', tipus: 'numero' },
    { key: 'pes_sortida_kg', label: 'Pes de sortida (kg, abarrar)', grup: 'Abarrar', tipus: 'numero' },
    { key: 'preu_kg_fins_llindar', label: 'Preu/kg fins llindar (abarrar)', grup: 'Abarrar', tipus: 'numero' },
    { key: 'preu_kg_mes_llindar', label: 'Preu/kg més llindar (abarrar)', grup: 'Abarrar', tipus: 'numero' },
    { key: 'llindar_kg', label: 'Llindar (kg, abarrar)', grup: 'Abarrar', tipus: 'numero' },
    { key: 'animal_dib', label: 'DIB de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'animal_raca', label: 'Raça de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'registrat_per_nom', label: 'Registrat per', grup: 'Auditoria', tipus: 'text' },
  ],
  registre_pes: [
    { key: 'data', label: 'Data', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'pes_kg', label: 'Pes (kg)', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'animal_dib', label: 'DIB de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'animal_raca', label: 'Raça de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'animal_lot', label: 'Lot de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'registrat_per_nom', label: 'Registrat per', grup: 'Auditoria', tipus: 'text' },
  ],
  registre_llet: [
    { key: 'data', label: 'Data', grup: 'Dades bàsiques', tipus: 'data' },
    { key: 'litres', label: 'Litres', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'animal_dib', label: 'DIB de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'animal_raca', label: 'Raça de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'animal_lot', label: 'Lot de l\'animal', grup: 'Animal', tipus: 'text' },
    { key: 'registrat_per_nom', label: 'Registrat per', grup: 'Auditoria', tipus: 'text' },
  ],
  estoc: [
    { key: 'tipus', label: 'Tipus', grup: 'Dades bàsiques', tipus: 'enum', valorsEnum: ['sitja', 'magatzem'] },
    { key: 'nom', label: 'Nom', grup: 'Dades bàsiques', tipus: 'text' },
    { key: 'tipus_producte', label: 'Tipus de producte', grup: 'Dades bàsiques', tipus: 'text' },
    { key: 'estoc_actual', label: 'Estoc actual', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'unitat', label: 'Unitat', grup: 'Dades bàsiques', tipus: 'text' },
    { key: 'llindar_alerta', label: 'Llindar d\'alerta', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'estat', label: 'Estat', grup: 'Dades bàsiques', tipus: 'enum', valorsEnum: ['Actiu', 'Deshabilitat'] },
    { key: 'estat_alerta', label: 'Alerta d\'estoc', grup: 'Dades bàsiques', tipus: 'enum', valorsEnum: ['Normal', 'Baix', 'Esgotat'] },
    { key: 'preu_mitja', label: 'Preu mitjà', grup: 'Dades bàsiques', tipus: 'numero' },
    { key: 'ubicacio_nom', label: 'Granja', grup: 'Ubicació', tipus: 'text' },
  ],
}

export function origenPerRol(rol: string): DefinicioOrigenLlistat[] {
  return ORIGENS.filter((o) => o.rolsPermesos.includes(rol as never))
}

export function catalegPerRol(origen: OrigenLlistat, rol: string): DefinicioCampLlistat[] {
  const origenDef = ORIGENS.find((o) => o.key === origen)
  if (!origenDef || !origenDef.rolsPermesos.includes(rol as never)) return []
  return CATALEG_PER_ORIGEN[origen]
}
