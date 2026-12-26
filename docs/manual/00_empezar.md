# 00 Instalar y empezar

NodiDB es un cliente de bases de datos de escritorio, gratis, para macOS, Windows y Linux. Sirve para conectarse a una base,
ver sus tablas, ejecutar SQL, editar filas y exportar. No necesita cuenta ni tiene servidor propio: todo se guarda en tu equipo.

## Instalar

| Sistema | Archivo | La primera vez |
|---|---|---|
| macOS con chip Apple | `NodiDB_…_aarch64.dmg` | Ajustes del Sistema › Privacidad y seguridad › Abrir igualmente |
| macOS con Intel | `NodiDB_…_x64.dmg` | Igual que el anterior |
| Windows | `NodiDB_…_x64-setup.exe` o `.msi` | Más información › Ejecutar de todas formas |
| Debian y Ubuntu | `NodiDB_…_amd64.deb` | Sin aviso |
| Fedora y openSUSE | `NodiDB-….x86_64.rpm` | Sin aviso |
| Otros Linux | `NodiDB_…_amd64.AppImage` | Darle permiso de ejecución |

El aviso de macOS y Windows sale porque los instaladores aún no llevan un certificado de Apple ni de Microsoft. No hace falta
instalar drivers ni ningún otro programa.

## Primera conexión

1. Pulsa **Nueva conexión** y elige el motor: PostgreSQL, MySQL, SQL Server…
2. Pega la URL de conexión o rellena servidor, puerto, base, usuario y contraseña. En SQLite y DuckDB, elige el archivo.
3. Pulsa **Probar conexión**: enseña la versión del servidor sin guardar nada.
4. Guarda y conecta. La conexión nace en **Solo lectura**: puedes mirar sin riesgo de cambiar nada.

## Primera consulta

1. En el explorador, haz doble clic en una tabla para ver sus filas.
2. Con Mod T abres una consulta; escribe el SQL y ejecútalo con Mod Enter.
3. Para guardar el resultado, usa **Exportar**: CSV, Excel, JSON y otros.

Para escribir en la base, cambia «Solo lectura» desde la barra de estado.

## Preguntas frecuentes

### ¿NodiDB es gratis?

Sí, sin versión de pago, sin cuenta y sin límite de conexiones.

### ¿Con qué bases de datos funciona?

Con PostgreSQL, CockroachDB, MySQL, MariaDB, TiDB, SQL Server, SQLite, ClickHouse, DuckDB, Firebird y libSQL (Turso). Los
cuatro últimos, solo para consultar. Oracle, Snowflake, BigQuery y Redshift no funcionan todavía.

### ¿Dónde guarda mis datos NodiDB?

En tu equipo. Las conexiones, el historial y las consultas guardadas van a un archivo local, y las contraseñas, al llavero del
sistema. No se envía nada a ningún servidor de NodiDB, porque no existe.

### ¿Es seguro usarlo en producción?

Usa un usuario de base de datos que solo pueda leer: es el servidor quien impide los cambios. Además, marca la conexión como
Producción y deja «Solo lectura» activado. Un tiempo máximo por consulta de 10 o 15 segundos evita cargar el servidor.

### ¿Qué ve el servidor cuando me conecto?

El usuario, la IP y las consultas, como con cualquier cliente. PostgreSQL y SQL Server ven además el nombre del programa,
`NodiDB`, que se puede cambiar en Avanzado, y SQL Server, el nombre de tu equipo. Con túnel SSH, la base ve la IP del servidor SSH.
