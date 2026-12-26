# 01 Arquitectura — Frontend (frontend/)

La documentación completa y vigente del frontend vive junto al código:
**[frontend/src/app/README.md](../../frontend/src/app/README.md)** (arquitectura, reglas, módulos, convenciones de UI y contrato).

## Resumen

Mismo enfoque modular que el frontend de NodiFade (`mobile/`):

```
src/app/
  api/              dataClient.ts (invoke<T>), mockRegistry.ts
  commands/         registro central de comandos (paleta + atajos)
  components/ui/    componentes base
  components/shared/ piezas de la app (AppShell, ActivityBar, StatusBar…)
  context/          estado global real: tema, conexión activa, layout
  modules/<modulo>/ pages/ components/ hooks/ services/ types/ data/ constants/ utils/ state/ + index.ts
```

```
Pages componen · Components muestran UI · Hooks manejan lógica · Services llaman a dataClient · Data contiene mocks
```

Módulos: `workspace`, `connections`, `explorer`, `query-editor`, `results`, `table-viewer`, `history`,
`saved-queries`, `settings`, `command-palette`, `er-diagram`, `editing`, `agents`, `updates` y `db-messages`. Qué hace cada
uno: [docs/manual](../manual/README.md).

## Mocks y backend real

`src/app/api/dataClient.ts` decide: dentro de la app de escritorio, los comandos de `NATIVE_COMMANDS` van a Rust con `invoke`;
en el navegador (`pnpm dev`) todo se resuelve con `mockRegistry`, para diseñar la interfaz sin bases de datos.
