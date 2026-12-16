type CampSortidaProps = {
  label: string
  valor: string
  onChange: (valor: string) => void
  tipus?: 'number' | 'text' | 'date'
  placeholder?: string
}

/** Camp etiquetat dels formularis de sortida (numèric per defecte). */
export function CampSortida({ label, valor, onChange, tipus = 'number', placeholder }: CampSortidaProps) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      <input
        type={tipus}
        step={tipus === 'number' ? '0.01' : undefined}
        min={tipus === 'number' ? '0' : undefined}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-base font-normal"
      />
    </label>
  )
}

/** Converteix el text d'un camp numèric en número, o undefined si és buit. */
export function numeroOBuit(text: string | undefined): number | undefined {
  return text?.trim() ? Number(text) : undefined
}

/** Data d'avui en format AAAA-MM-DD, segons el rellotge del dispositiu. */
export function avui(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Error de la petició (si n'hi ha) i botó d'enviar, comuns als tres formularis de sortida. */
export function PeuSortida({
  error,
  enviant,
  disabled,
  text,
  onEnviar,
}: {
  error: Error | null
  enviant: boolean
  disabled: boolean
  text: string
  onEnviar: () => void
}) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-md px-3 py-2">
          {error.message}
        </p>
      )}
      <button
        type="button"
        onClick={onEnviar}
        disabled={disabled || enviant}
        className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-medium
                   rounded-lg min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {enviant ? 'Registrant...' : text}
      </button>
    </>
  )
}
