# NodiDB — frontend (frontend/)

Este es el frontend de NodiDB. Lee primero `../AGENTS.md` y después `src/app/README.md`,
que describe la arquitectura, las reglas, los módulos y el contrato de comandos con el backend.

- Arrancar: `pnpm install` y `pnpm dev`.
- App de escritorio para probar: `pnpm app` (compila `NodiDB.app` de desarrollo firmada con un certificado estable,
  ver `../backend/scripts/build-dev-app.sh`) y `open ../backend/target/debug/bundle/macos/NodiDB.app`.
  Así el llavero solo pide permiso una vez y no tras cada compilación. `pnpm tauri dev` no firma: ahí sí lo pide siempre.
- Comprobar antes de entregar: `pnpm typecheck`, `pnpm lint` (oxlint, `.oxlintrc.json`) y `pnpm test` (Vitest, `vitest.config.ts`).
  Los tests van junto al código como `*.test.ts` y cubren lógica pura (utils, catálogos de mensajes), no componentes.
- Tailwind CSS v4 mediante `@tailwindcss/vite`; los estilos y los temas de color están en `src/styles/` (ver «Temas de color» en `src/app/README.md`).
