# 15 Actualizaciones (`updates`)

- Busca 8 segundos después de abrir la app y cada 6 horas. Se desactiva en Ajustes › Acerca de, donde también se busca a mano.
- Si hay versión nueva, avisa con «Instalar y reiniciar» o «Más tarde». **Nunca instala sin permiso.**
- Con filas sin guardar en cualquier ventana, no empieza: pide guardarlas o descartarlas. Con una consulta o una exportación en
  marcha, tampoco.
- Si la descarga se corta, lo dice y no instala nada.
- Muestra el progreso de la descarga.
- Solo instala paquetes con la firma de NodiDB; si no es válida, lo dice y no instala nada.
- Si no hay internet, la búsqueda automática no molesta: el error queda en Ajustes.

## Preguntas frecuentes

### ¿Cómo actualizo NodiDB?

Cuando sale una versión, la app avisa: pulsa «Instalar y reiniciar». Para buscarla a mano, Ajustes › Acerca de.

### ¿Se pierden mis conexiones al actualizar?

No. Las conexiones, las consultas y las contraseñas se conservan. En macOS puede volver a pedir permiso para usar cada contraseña.

## En el código

Usa `tauri-plugin-updater`, sin comandos propios. Las versiones salen de `fxbianitx/nodidb-releases`; cómo publicarlas está en
[backend/README.md](../../backend/README.md).
