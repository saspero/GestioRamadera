'use client'

import { Pencil, KeyRound } from 'lucide-react'
import { formatDate } from '@/lib/format'
import { DataTable, type ColumnaDataTable } from '@/components/ui/DataTable'
import type { UsuariTenant } from '@/types/configuracio'

type TaulaUsuarisProps = {
  usuaris: UsuariTenant[]
  carregant: boolean
  usuariActualId: number
  onEditar: (usuari: UsuariTenant) => void
  onCanviarContrasenya: (usuari: UsuariTenant) => void
}

const COLORS_ROL: Record<string, string> = {
  Admin: 'bg-purple-100 text-purple-700',
  Veterinari: 'bg-blue-100 text-blue-700',
  Treballador: 'bg-gray-100 text-gray-700',
}

/**
 * Taula de gestió d'usuaris del tenant.
 *
 * @param props.usuaris - Usuaris a mostrar
 * @param props.carregant - Indica si s'està carregant
 * @param props.usuariActualId - Id de l'usuari amb la sessió activa,
 * per destacar la seva pròpia fila
 * @param props.onEditar - Callback per obrir el modal d'edició
 * @param props.onCanviarContrasenya - Callback per obrir el modal de canvi de contrasenya
 * @returns Taula amb nom, email, rol, estat i darrer accés
 */
export function TaulaUsuaris({
  usuaris,
  carregant,
  usuariActualId,
  onEditar,
  onCanviarContrasenya,
}: TaulaUsuarisProps) {
  const columnes: ColumnaDataTable<UsuariTenant>[] = [
    {
      key: 'nom',
      label: 'Nom',
      cellClassName: 'font-medium text-gray-900',
      render: (u) => (
        <>
          {u.nom}
          {u.id === usuariActualId && <span className="text-xs text-gray-400 ml-1">(tu)</span>}
        </>
      ),
    },
    { key: 'email', label: 'Email', render: (u) => u.email },
    {
      key: 'rol',
      label: 'Rol',
      render: (u) => (
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${COLORS_ROL[u.rol]}`}>{u.rol}</span>
      ),
    },
    {
      key: 'estat',
      label: 'Estat',
      render: (u) => (
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.actiu ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}
        >
          {u.actiu ? 'Actiu' : 'Inactiu'}
        </span>
      ),
    },
    {
      key: 'darrerAcces',
      label: 'Darrer accés',
      render: (u) => (u.darrerAcces ? formatDate(u.darrerAcces) : '—'),
    },
    {
      key: 'timeout',
      label: 'Timeout inactivitat',
      render: (u) =>
        u.timeoutInactivitatMinuts === null
          ? 'Hereta el general'
          : u.timeoutInactivitatMinuts === 0
            ? 'Desactivat'
            : `${u.timeoutInactivitatMinuts} min`,
    },
    {
      key: 'accions',
      label: '',
      render: (u) => (
        <div className="flex gap-1">
          <button
            onClick={() => onEditar(u)}
            className="p-1.5 rounded-lg hover:bg-gray-100"
            aria-label={`Editar ${u.nom}`}
          >
            <Pencil size={14} />
          </button>
          <button
            onClick={() => onCanviarContrasenya(u)}
            className="p-1.5 rounded-lg hover:bg-gray-100"
            aria-label={`Canviar contrasenya de ${u.nom}`}
          >
            <KeyRound size={14} />
          </button>
        </div>
      ),
    },
  ]

  return (
    <DataTable
      columnes={columnes}
      dades={usuaris}
      keyExtractor={(u) => u.id}
      carregant={carregant}
      buitMissatge="Cap usuari donat d'alta."
    />
  )
}
