import type { Rol } from './db'

/** Usuari del tenant, tal com es mostra a la Gestió d'Usuaris. */
export type UsuariTenant = {
  id: number
  nom: string
  email: string
  rol: Rol
  actiu: boolean
  darrerAcces: string | null
  creatEl: string
  /** Minuts d'inactivitat abans de desconnectar aquest usuari. NULL = hereta el valor general del tenant. */
  timeoutInactivitatMinuts: number | null
}

/** Raça del catàleg, distingint les globals (protegides) de les pròpies del tenant. */
export type RacaCataleg = {
  id: number
  nomRaca: string
  esGlobal: boolean
}

/** Configuració general del tenant (llindars d'estoc per defecte). */
export type ConfiguracioGeneral = {
  estocMinimDefaultKg: number
  estocMinimDefaultTones: number
  /** Minuts d'inactivitat abans de desconnectar automàticament un usuari, per defecte. 0 = desactivat. */
  timeoutInactivitatMinuts: number
}
