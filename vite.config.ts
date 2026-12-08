import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  // Android uses bundled local assets; GitHub Pages keeps its repository subpath.
  const base = env.CAPACITOR_BUILD === 'true' ? './' : '/RIVAL/'
  return {
    base,
    plugins: [react(), tailwindcss()],
    server: { host: true },
  }
})
