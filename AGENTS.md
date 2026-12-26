# NodiDB — contexto para agentes de IA

Lee este archivo antes de trabajar en el repositorio. Las reglas detalladas del frontend están en
`frontend/src/app/README.md`; las del backend, en `docs/arquitectura/backend.md`.

## Qué es

NodiDB es un cliente de bases de datos de escritorio (similar en funciones a Beekeeper Studio o TablePlus): conectarse,
explorar esquemas, ejecutar SQL, ver o exportar resultados y editar filas. Las conexiones nuevas son de **solo lectura**;
editar es explícito y los agentes de IA nunca escriben.
Motores: PostgreSQL, CockroachDB, MySQL, MariaDB, TiDB, SQL Server, SQLite, ClickHouse, DuckDB, Firebird y libSQL (los
cuatro últimos, solo para consultar). Plataformas: macOS, Windows y Linux.

**Qué hace cada módulo, función a función: `docs/manual/`.** Al añadir o cambiar una función, actualiza su ficha y
su versión en `en/`: son también el manual de la web y lo que leen las IA.

## Repositorio

- `frontend/`: frontend React 19 + TypeScript estricto + Tailwind v4 + zustand + Monaco + TanStack Table/Virtual.
- `backend/`: backend Rust + Tauri 2. Contiene `tauri.conf.json`. Se llama `backend` en lugar del habitual `src-tauri`; las herramientas de Tauri lo encuentran por `tauri.conf.json`.
- `docs/`: producto, arquitectura, decisiones y contrato de comandos.
- `docker/`: solo bases de datos de prueba. La app NO corre en Docker.

## Arquitectura (estilo NodiFade: hexagonal híbrida y modular)

### Frontend (`frontend/src/app/`)

```
Component ─props─▶ (solo UI)
Hook ─▶ Service ─▶ dataClient.invoke("comando_snake_case", args) ─▶ Tauri (app) / mocks (navegador)
```

- `modules/<modulo>/` con `pages/ components/ hooks/ services/ types/ data/ constants/ utils/ state/` e `index.ts` como API pública.
- Pages componen; components solo muestran UI; hooks llevan la lógica; services son la única puerta a los datos.
- Un módulo solo importa de otro a través de su `index.ts`. Los mocks solo los usa el service de su módulo.
- Ningún archivo de más de 200 líneas. Nada de `any`. Colores solo mediante variables CSS del tema.

### Backend (`backend/src/`)

```
React invoke ─▶ commands/ (fino, ≈ Controller) ─▶ modules/<x>/actions|queries (≈ Action/Query)
             ─▶ shared/ports (DbDriver, CredentialStore) ─▶ infrastructure/ (drivers, keyring, SSH, MCP)
```

- Los comandos de Tauri no tienen lógica: deserializan la entrada (DTO), llaman a una Action o Query y devuelven un DTO serializable.
- `DbDriver` es el port central; cada motor es un adapter en `infrastructure/drivers/`.
- Errores con `thiserror`, convertidos a un `AppError` serializable hacia React.
- Los tipos de Rust (`dtos.rs`) y los de TypeScript (`types/`) se mantienen a mano: si cambia uno, cambia el otro y el contrato.

## Contrato frontend ↔ backend

Los nombres de comando (snake_case) y sus tipos están documentados en `frontend/src/app/README.md` (sección del contrato)
y resumidos en `docs/arquitectura/comandos.md`. Un comando nuevo se registra en Rust
(`backend/src/app/mod.rs`) y en `NATIVE_COMMANDS` (`frontend/src/app/api/nativeCommands.ts`); sin eso, usa los mocks.

## Reglas de producto

- Solo lectura por defecto: bloquear INSERT/UPDATE/DELETE/DDL en conexiones `readOnly`. El frontend avisa, pero quien lo hace cumplir es el **backend**.
- Límite de filas por defecto (1.000) y resultados por streaming o páginas; nunca cargar tablas completas en memoria.
- Las contraseñas van al llavero del sistema (crate `keyring`), nunca a archivos ni a `localStorage` en producción.
- Sin servidor propio: toda la configuración es local. Las actualizaciones se publican en GitHub Releases con `tauri-plugin-updater`.

## Idioma

- **Interfaz y mensajes al usuario en español e inglés.** Todo texto nuevo se escribe en los dos: ningún texto visible
  va suelto en el código.
  - Frontend: `modules/<modulo>/i18n/` (`es` y `en`); lo común, en `i18n/common/`. Se usan como `txt.seccion.clave`.
    Reglas y ejemplos en `frontend/src/app/README.md`, «Textos e idiomas».
  - Backend: `t!("grupo.clave", parametro = valor)`, con el texto en `backend/messages/es.json` y `en.json`.
  - Lo que dice el servidor de base de datos no se traduce.
  - Las novedades van en `CHANGELOG.md` y `CHANGELOG.en.md`: la web, que está en otro repositorio, las lee de aquí.
- El español es el idioma original: en caso de duda, el inglés se adapta a él.
- Documentación, comentarios y commits en **español**. Código (identificadores) en inglés.
