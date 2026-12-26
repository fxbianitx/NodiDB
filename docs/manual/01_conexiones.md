# 01 Conexiones (`connections`)

Es la pantalla con la que se abre cada ventana. Cada ventana trabaja con una sola conexión.

## Pantalla de inicio

- **Conexiones guardadas**, agrupadas por carpeta, con buscador por nombre, host y base.
- **Recientes**: tarjetas para volver a conectar.
- **Nueva conexión**: galería de motores con buscador, en tres grupos (servidores, nube y analítica, archivos locales). Los
  que aún no tienen driver salen como «Próximamente» y no se pueden elegir.
- Un clic en una conexión la selecciona; doble clic la conecta.

**Menú de una conexión:** Conectar o Desconectar · Abrir en ventana nueva · Editar · Duplicar · Copiar host · Mover a
carpeta… · Eliminar.

- *Duplicar* no copia las contraseñas guardadas.
- *Eliminar* borra también sus contraseñas del llavero y sus pestañas guardadas. Si está abierta en otra ventana, lo avisa
  antes, porque ahí se cierra. El historial se conserva.
- Las **carpetas** creadas a mano se recuerdan aunque estén vacías y se ven en todas las ventanas. Una vacía se quita con su «×».

## Formulario

| Sección | Qué contiene |
|---|---|
| General | Nombre (obligatorio), carpeta, color (7) y entorno: Desarrollo, Pruebas, Preproducción o Producción |
| Servidor o Archivo | Host, puerto y base, o la ruta del archivo con «Examinar» |
| Autenticación | Los métodos de ese motor y «Recordar contraseñas en el llavero del sistema» |
| Cifrado SSL/TLS | Modo, certificado de la autoridad (CA), rechazar certificados no válidos y, en PostgreSQL y CockroachDB, certificado y clave de cliente |
| Túnel SSH | Servidor, puerto (22), usuario y clave privada, contraseña o agente SSH |
| Avanzado | Solo lectura, tiempo para conectar (15 s), tiempo máximo por consulta (vacío: el de Ajustes) y opciones propias del motor |

Salir de un formulario con cambios sin guardar pregunta antes. «Cambiar motor» conserva lo escrito que vale para el nuevo.
Si la conexión cambia por otro lado con su formulario abierto (se mueve de carpeta…), se pone al día sin perder lo escrito.

- **Pegar una URL de conexión** rellena servidor, puerto, base, usuario, contraseña y SSL.
- **Probar conexión** muestra la versión del servidor y la latencia, sin guardar.
- Una conexión nueva nace en **Desarrollo** y con **Solo lectura** activado.
- Si es de Producción sin «Solo lectura», el formulario recomienda activarlo.
- Los tiempos admiten de 1 a 3600 s.
- **Tiempo máximo por consulta:** si la conexión tiene el suyo, manda sobre el de Ajustes. Si se deja vacío, el editor usa
  el de Ajustes; el visor de tabla, la edición y los agentes de IA, 60 s.

## Qué cambia el entorno

| Entorno | Efecto |
|---|---|
| Desarrollo y Pruebas | Sin avisos extra, salvo borrados o cambios masivos |
| Preproducción | Además, avisa antes de lanzar consultas pesadas |
| Producción | Además, confirma cualquier escritura y pinta de rojo la conexión en la barra de estado |

El color lo elige cada persona y no decide nada. Excepción: en conexiones antiguas sin entorno guardado, el rojo o la carpeta
«Producción» cuentan como producción.

## Al conectar

- Si falta una contraseña, se pide en ese momento, con la opción de recordarla.
- Una conexión solo se abre en una ventana: si ya está en otra, se trae esa al frente.
- Al cambiar de conexión, las pestañas de la anterior se guardan y se cierran, y vuelven al reconectar.
- Al recargar la ventana se retoma la sesión abierta sin pedir otra vez la contraseña.
- **Túnel SSH:** la huella del servidor se compara con `~/.ssh/known_hosts` y con la lista de NodiDB. Si es nueva, se
  apunta; si ha cambiado, se rechaza.
- **Si se corta la red** (suspender el equipo, cambiar de wifi o VPN, reiniciar el servidor), la siguiente consulta se reconecta
  sola, también el túnel SSH. Una conexión sin usar más de 2 segundos se comprueba antes de reutilizarla, con un máximo de 4
  segundos de espera. Lo que se estuviera ejecutando en ese momento falla, y se puede cancelar.
- **SQL Server con instancia:** el puerto lo dice el servicio SQL Server Browser (UDP 1434); el del formulario no se usa.

## Preguntas frecuentes

### ¿Cómo me conecto con una URL?

En «Nueva conexión», elige el motor y pega la URL, por ejemplo `postgresql://usuario:clave@servidor:5432/base`. Rellena sola el
servidor, el puerto, la base, el usuario, la contraseña y el SSL.

### ¿Cómo uso un túnel SSH?

En la sección Túnel SSH del formulario, actívalo y escribe servidor, usuario y clave privada, contraseña o agente SSH. El host y
el puerto de la base se escriben como los ve el servidor SSH: muchas veces, `localhost`.

### ¿Dónde se guardan las contraseñas?

En el llavero del sistema: Llaveros en macOS, el Administrador de credenciales en Windows y el servicio de secretos en Linux.
Nunca en un archivo. Si no marcas «Recordar contraseñas», NodiDB la pide cada vez.

### ¿Cómo quito «Solo lectura»?

Pulsa el permiso en la barra de estado, o edita la conexión y desactívalo en Avanzado. Se aplica al momento.

### ¿Puedo tener dos bases abiertas a la vez?

Sí, cada una en su ventana: «Abrir en ventana nueva» en el menú de la conexión.

## En el código

Comandos: `list_connections`, `save_connection`, `set_connection_read_only`, `delete_connection`, `test_connection`,
`connect`, `resume_connection`, `disconnect`. Los motores se definen en `connections/engines/definitions/`
(ver [Motores](16_motores.md)).
