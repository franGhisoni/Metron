import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import path from 'node:path'

// `npm run build:single` genera un único index.html autocontenido (para compartir como link).
const single = process.env.SINGLE === '1'

export default defineConfig({
  plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  preview: { allowedHosts: true },
  build: single ? { outDir: 'dist-single', chunkSizeWarningLimit: 4000 } : { chunkSizeWarningLimit: 1500 },
})
