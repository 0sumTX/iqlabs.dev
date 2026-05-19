import { nodePolyfills } from 'vite-plugin-node-polyfills'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import viteTsconfigPaths from 'vite-tsconfig-paths'
import { resolve } from 'node:path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    nodePolyfills({
      include: ['buffer','crypto', 'process'],
      // injectGlobal: true, // 필요 시
    }),
    react(),
    tailwindcss(),
    viteTsconfigPaths({
      root: resolve(__dirname),
    }),
  ],
  resolve: {
    alias: {

      process: 'vite-plugin-node-polyfills/shims/process',
      buffer: 'vite-plugin-node-polyfills/shims/buffer',
    },
  },
  server: {
    allowedHosts: ['0sum-pro.local'],
  },
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
})
