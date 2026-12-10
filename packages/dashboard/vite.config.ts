import { defineConfig } from 'vite'
import { DEFAULT_DASHBOARD_PORT } from '@stacknext/core'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 160,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-dom/client'],
        },
      },
    },
  },
  server: {
    port: 4401,
    proxy: {
      '/api': `http://127.0.0.1:${DEFAULT_DASHBOARD_PORT}`,
    },
  },
})
