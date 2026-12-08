import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Android uses bundled local assets; GitHub Pages keeps its repository subpath.
const base = process.env.CAPACITOR_BUILD === 'true' ? './' : '/RIVAL/'

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  server: { host: true },
})
