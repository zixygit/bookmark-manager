import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `base: './'` makes asset paths relative so the SPA works under GitHub Pages
// project sites (https://<user>.github.io/<repo>/) without rewrites.
export default defineConfig({
  plugins: [react()],
  base: './',
})
