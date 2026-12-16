/**
 * Factory de claus de React Query, centralitzada per mòdul.
 *
 * @remarks Evita strings màgics repetits a cada component i
 * facilita la invalidació coherent de queries relacionades des de
 * qualsevol mutació.
 * @remarks RECONSTRUÏT juliol 2026 arran d'un reinici de l'entorn
 * de treball — verificar contra el repositori abans de pujar.
 */
export const queryKeys = {
  animals: {
    all: ['animals'] as const,
    llistat: (cerca: string) => ['animals', 'llistat', cerca] as const,
    /** Paginació real al backend (TaulaAnimals) — clau separada de `llistat` perquè inclou filtres/ordre/pàgina. */
    llistatPaginat: (params: {
      cerca: string
      ubicacioId: number | null
      zonaId: number | null
      cortId: number | null
      lotId: number | null
      enSupressio: boolean
      ordreCol: string | null
      ordreDir: 'asc' | 'desc'
      pagina: number
      midaPagina: number
    }) => ['animals', 'llistat-paginat', params] as const,
    fitxa: (id: number) => ['animals', 'fitxa', id] as const,
    filtres: ['animals', 'filtres'] as const,
    catalegs: ['animals', 'catalegs'] as const,
    sortidesPendents: ['animals', 'sortides-pendents'] as const,
  },
  lots: {
    all: ['lots'] as const,
    llistat: ['lots', 'llistat'] as const,
    animals: (lotId: number) => ['lots', 'animals', lotId] as const,
  },
  infraestructura: {
    all: ['infraestructura'] as const,
  },
  sanitari: {
    medicaments: ['sanitari', 'medicaments'] as const,
    medicamentsCataleg: ['sanitari', 'medicaments-cataleg'] as const,
    tractaments: ['sanitari', 'tractaments'] as const,
    /** Paginació real (TaulaTractaments) — nesteja sota `tractaments` perquè invalidateQueries hi segueixi fent match. */
    tractamentsPaginat: (pagina: number, midaPagina: number) =>
      ['sanitari', 'tractaments', 'paginat', pagina, midaPagina] as const,
  },
  logistica: {
    estoc: ['logistica', 'estoc'] as const,
    catalegs: ['logistica', 'catalegs'] as const,
    sitges: ['logistica', 'sitges'] as const,
    magatzems: ['logistica', 'magatzems'] as const,
    tipusPinso: ['logistica', 'tipus-pinso'] as const,
    tipusMagatzem: ['logistica', 'tipus-magatzem'] as const,
    tipusLlet: ['logistica', 'tipus-llet'] as const,
    /** Paginació real (agost 2026): inclou tipusOrigen/cerca/pagina — abans es filtraven al client. */
    historial: (params: {
      dataInici: string
      dataFi: string
      tipusOrigen: string
      cerca: string
      pagina: number
      midaPagina: number
    }) => ['logistica', 'historial', params] as const,
    entradesPendents: ['logistica', 'entrades-pendents'] as const,
  },
  arxiu: {
    all: ['arxiu'] as const,
    llistat: (cerca: string, motiu: string, dataDes: string, dataFins: string) =>
      ['arxiu', 'llistat', cerca, motiu, dataDes, dataFins] as const,
    fitxa: (id: number) => ['arxiu', 'fitxa', id] as const,
  },
  costos: {
    resum: (dimensio: string, id: number, dataInici: string, dataFi: string) =>
      ['costos', 'resum', dimensio, id, dataInici, dataFi] as const,
    desglossAlimentacio: (dimensio: string, id: number, dataInici: string, dataFi: string) =>
      ['costos', 'desglossament-alimentacio', dimensio, id, dataInici, dataFi] as const,
    comparativaLots: (lotIds: number[], dataInici: string, dataFi: string) =>
      ['costos', 'comparativa-lots', lotIds, dataInici, dataFi] as const,
    comparativaAnys: (dimensio: string, id: number, anys: number[]) =>
      ['costos', 'comparativa-anys', dimensio, id, anys] as const,
    rendibilitat: ['costos', 'rendibilitat'] as const,
  },
  configuracio: {
    usuaris: ['configuracio', 'usuaris'] as const,
    races: ['configuracio', 'races'] as const,
    general: ['configuracio', 'general'] as const,
  },
  llistats: {
    desats: ['llistats', 'desats'] as const,
    definicio: (id: number) => ['llistats', 'definicio', id] as const,
    catalegs: ['llistats', 'catalegs'] as const,
    /** Previsualització en viu de l'editor — la clau inclou tota la definició perquè React Query la refresqui en canviar columnes/filtres/ordre/pàgina. */
    previsualitzacio: (params: {
      origen: string
      columnes: string[]
      filtres: unknown[]
      ordre: unknown
      pagina: number
    }) => ['llistats', 'previsualitzacio', params] as const,
  },
}
