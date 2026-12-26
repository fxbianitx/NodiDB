import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

import tauriConfig from '../backend/tauri.conf.json'

export default defineConfig(({ mode }) => {
  // `vite build --mode development`: sin minificar y con mapas, para depurar.
  const emitSourcemaps = mode === 'development'

  return {
    // Una sola fuente de la versión: backend/tauri.conf.json (la que compara el actualizador).
    define: { __APP_VERSION__: JSON.stringify(tauriConfig.version) },
    build: {
      sourcemap: emitSourcemaps ? 'inline' : false,
      minify: !emitSourcemaps,
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(__dirname, './src') },
        // Textos de los mensajes de Rust: el mismo catálogo en los dos lados (ver src/app/i18n/backendTexts.ts).
        { find: '@backend-messages', replacement: path.resolve(__dirname, '../backend/messages') },
        // Módulos internos de Monaco (el paquete no los exporta): ver src/app/utils/monaco/monacoEditor.ts.
        { find: '@monaco', replacement: path.resolve(__dirname, './node_modules/monaco-editor/esm/vs') },
        // Monaco lleva dentro una copia de dompurify con avisos de seguridad (3.4.17): se usa el paquete corregido
        // (`pnpm.overrides` en package.json). Quitar las dos cosas cuando Monaco traiga la 3.5 o posterior.
        { find: './dompurify/dompurify.js', replacement: 'dompurify' },
      ],
    },
    // El worker de Monaco se importa por el alias @monaco con `?worker` (utils/monaco/setupMonaco.ts): si Vite lo
    // pre-empaqueta en desarrollo, sale sin export por defecto y el editor SQL no carga.
    optimizeDeps: { exclude: ['@monaco/editor/editor.worker.js?worker'] },
    server: {
      host: '0.0.0.0',
      port: parseInt(process.env.PORT || '8443'),
      strictPort: true,
    },
    preview: {
      host: '0.0.0.0',
      port: parseInt(process.env.PORT || '8443'),
    },
  }
})
