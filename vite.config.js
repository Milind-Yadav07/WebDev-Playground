import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Strictly expose ONLY VITE_API_URL to the frontend bundle so API keys/secrets
  // can never be accidentally leaked into browser DevTools even if prefixed with VITE_
  envPrefix: 'VITE_API_URL',
  build: {
    sourcemap: false,
  },
})


