# 18 Límites conocidos

Lo que NodiDB no hace, o hace con condiciones.

<!-- Al arreglar uno, se quita de aquí y se actualiza su ficha. -->

## Sin comprobar

- «Explicar plan» en libSQL envía lo mismo que en SQLite, donde sí está probado.
- En CockroachDB, entrar con certificado está probado con PostgreSQL (mismo driver) y el campo «Cluster (Cloud)» solo con
  pruebas de código: falta un CockroachDB con certificados y uno en la nube.
- **SQL Server, mensajes de `PRINT`:** se recogen del registro interno del cliente `tiberius` 0.13.0; al actualizarlo hay que
  comprobar la prueba `print_y_avisos`.

## Limitaciones

- **macOS, instalar y actualizar:** los instaladores no van firmados con un certificado de Apple. La primera vez hay que abrirlos
  desde Ajustes del Sistema › Privacidad y seguridad › Abrir igualmente. Al actualizar, el sistema puede volver a pedir
  permiso por cada contraseña guardada. Hasta aceptarlo, la conexión se queda en «Conectando».
- **SQL Server, `money` en el editor:** desde 900.000 millones pueden perderse decimales, porque el cliente no da más. Sale un
  aviso. En el visor de tabla y sus exportaciones es exacto.
- **Resultados con más de 64 MB de textos grandes:** los siguientes se recortan. Copiar uno copia el recorte; exportar, no.
- **CSV en Excel para Windows:** al abrirlo con doble clic, los acentos pueden verse mal. Para Excel, exporta a `.xlsx`. El CSV va sin
  la marca que Excel espera porque estropea el primer nombre de columna en otros programas.
- **SQLite y libSQL, exportar a SQL:** en una columna sin tipo, un entero de más de 15 cifras vuelve como texto. Los infinitos, también.
- **JSON `null` en PostgreSQL y MySQL:** se ve y se exporta igual que un `NULL`.
- **Pegar en Excel:** Excel convierte lo que pega (`00123` pasa a `123` y redondea a 15 cifras). Exportar a `.xlsx` lo conserva.
- **PostgreSQL, tipos de extensiones poco comunes** (`cube`…): salen como «(tipo)», también al exportar. Con `columna::text` se ven.
  Los `regclass` y parecidos salen con su número, no con su nombre.
- **MySQL, `0000-00-00`:** se ve y se puede escribir solo si el servidor lo admite (sin el modo `NO_ZERO_DATE`).
- **Cierre forzado:** puede perderse hasta un segundo de lo último escrito en el editor.

## No existe todavía

- Seguir claves foráneas desde los resultados del editor (sí en el visor de tabla).
- Certificado de cliente en MySQL, MariaDB, TiDB y ClickHouse.
- Explicar plan en Firebird.
- Editar filas en ClickHouse, DuckDB, Firebird y libSQL.
- Crear o modificar tablas con formularios, importar datos y sincronizar entre equipos.
- Tablas favoritas, parámetros en consultas y fragmentos de SQL.
- Exportar el diagrama a PDF o solo la parte visible.
- Cambiar los atajos de teclado.
- Elegir separador, codificación o cabecera al exportar.
- Aviso de consulta pesada en SQL Server, SQLite, ClickHouse, DuckDB, Firebird y libSQL.
