import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Separada de vite.config.ts para no cargar los plugins de la app: los tests solo cubren lógica pura.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, './src'), '@backend-messages': path.resolve(__dirname, '../backend/messages'), '@monaco': path.resolve(__dirname, './node_modules/monaco-editor/esm/vs') } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
