import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const modulePath = id.replace(/\\/g, '/')
          if (modulePath.includes('/node_modules/recharts/')) return 'charts'
          if (modulePath.includes('/node_modules/victory-vendor/')) return 'chart-vendor'
        },
      },
    },
  },
})
