import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  logLevel: 'error', // Suppress warnings, only show errors
  plugins: [react()],
  // ExcelJS is only needed when a workbook is exported; pre-bundle it so the
  // first Export click in dev does not trigger a dependency-optimizer reload.
  optimizeDeps: {
    include: ['exceljs'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
