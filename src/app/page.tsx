import { redirect } from 'next/navigation'

// La pàgina arrel redirigeix a Animals (el Dashboard està
// ajornat — vegeu `ajornat` a src/lib/navigation/menuItems.ts).
// El middleware s'encarrega de redirigir al login si no hi ha sessió.
export default function Home() {
  redirect('/animals')
}
