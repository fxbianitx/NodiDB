# 16 Motores

| Motor | Puerto | Consultar y exportar | Editar filas | Aviso de consulta pesada | Funciones en el árbol | Túnel SSH |
|---|---|:---:|:---:|:---:|:---:|:---:|
| PostgreSQL ¹ | 5432 | Sí | Sí | Sí | Sí | Sí |
| CockroachDB | 26257 | Sí | Sí | Sí | Sí | Sí |
| MySQL, MariaDB | 3306 | Sí | Sí | Sí | Sí | Sí |
| TiDB | 4000 | Sí | Sí | Sí | Sí | Sí |
| SQL Server | 1433 | Sí | Sí | No | Sí | Sí |
| SQLite | archivo | Sí | Sí | No | No | No |
| ClickHouse | 8123 | Sí | No | No | Sí | Sí |
| DuckDB | archivo | Sí | No | No | Sí | No |
| Firebird | 3050 | Sí | No | No | Sí | Sí |
| libSQL / Turso | URL | Sí | No | No | No | No |

¹ Probado con las versiones 14, 16 y 17.

Si el servidor corta la conexión (un reinicio, la red), todos se recuperan solos.

En todos: explorador, visor de tabla, diagrama ER, cancelar, solo lectura y agentes de IA.

**Próximamente, sin driver:** Oracle, Snowflake, BigQuery y Redshift.

## Formas de entrar que funcionan

| Motor | Métodos |
|---|---|
| PostgreSQL | Usuario y contraseña, archivo `.pgpass` |
| CockroachDB | Usuario y contraseña, certificado de cliente ² |
| TiDB, Firebird | Usuario y contraseña |
| MySQL | Usuario y contraseña, LDAP / PAM en texto plano |
| MariaDB | Usuario y contraseña, socket Unix, ed25519 |
| SQL Server | Usuario y contraseña; Windows (NTLM), solo en la app de Windows |
| ClickHouse | Usuario y contraseña, token JWT |
| libSQL / Turso | Token, o sin autenticación |
| SQLite, DuckDB | Sin autenticación |

² Probado con PostgreSQL, que usa el mismo driver, no con un CockroachDB. Admite las claves que crea `cockroach cert`.

AWS IAM, Entra ID (Azure), Kerberos y SQLCipher salen como «Próximamente».

## Cómo se impone «Solo lectura»

| Motor | Quién lo impide |
|---|---|
| PostgreSQL, CockroachDB | El servidor: cada sentencia va en su transacción `READ ONLY` |
| MySQL, MariaDB, TiDB | El servidor: sesión y transacción `READ ONLY` |
| SQLite | El archivo se abre solo para leer |
| DuckDB | Se abre en `READ_ONLY`, sin acceso a otros archivos |
| ClickHouse | El servidor, con `readonly=1` |
| Firebird | El servidor, con transacción de solo lectura; NodiDB frena además las secuencias |
| libSQL | SQLite analiza cada sentencia antes de ejecutarla; se rechaza si escribe |
| SQL Server | **NodiDB**, que rechaza lo que escribe, y una transacción que se deshace. No tiene un modo propio |

Para producción conviene siempre un usuario de base de datos que solo pueda leer, sobre todo en SQL Server.

## Preguntas frecuentes

### ¿Funciona con Supabase, Neon o Amazon RDS?

Sí: son PostgreSQL o MySQL. Crea una conexión de ese motor con los datos que te dan.

### ¿Funciona con Azure SQL?

Con usuario y contraseña, sí, como SQL Server. Con Entra ID, todavía no.

### ¿Puedo abrir un archivo `.db` o `.sqlite`?

Sí: crea una conexión SQLite y elige el archivo.

### ¿Cómo me conecto a `SERVIDOR\SQLEXPRESS`?

Pon `SERVIDOR` en el host y `SQLEXPRESS` en «Instancia con nombre». NodiDB pregunta el puerto al servicio SQL Server Browser, que tiene que estar
activo y con el puerto UDP 1434 abierto.

## Añadir uno

Los pasos están en [backend/README.md](../../backend/README.md) («Añadir un motor») y en
[frontend/src/app/README.md](../../frontend/src/app/README.md).
