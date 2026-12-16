import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

/**
 * Configuració de Vitest per al projecte.
 *
 * @remarks entorn jsdom: necessari per als tests de components React
 * (Modal, hooks) que interactuen amb el DOM. Els tests de lògica
 * pura de backend (queries, càlculs) no el necessiten però no els
 * perjudica tenir-lo actiu igualment.
 * @remarks L'àlies `@` ha de coincidir amb `paths` de tsconfig.json.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    exclude: ['node_modules', '.next', 'e2e'],
  },
})
