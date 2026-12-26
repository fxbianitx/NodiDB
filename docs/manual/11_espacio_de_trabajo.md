# 11 Espacio de trabajo (`workspace`)

Une los demás módulos en una ventana: barra superior, barra de actividad, barra lateral, pestañas, panel inferior y barra de
estado.

## Pestañas

- Tipos: consulta, tabla, diagrama ER y ajustes. Abrir algo ya abierto lleva a su pestaña.
- Se arrastran para ordenarlas. **Menú:** Cerrar · Cerrar otras · Cerrar a la derecha · Cerrar todas · Fijar o Desfijar.
- Cerrar varias a la vez respeta las fijadas y las tablas con filas sin guardar.
- **Reabrir** (Mod Mayús T) recupera hasta las 20 últimas.
- Se guardan por conexión y vuelven al abrirla, con su SQL.
- Cerrar con cambios sin guardar pide confirmación; también al cerrar la ventana.

## Paneles y ventanas

- La barra lateral y el panel inferior cambian de tamaño y se ocultan. El inferior se puede maximizar.
- **Selector de conexión** en la barra superior: cambiar, abrir otra en una ventana nueva o desconectar.
- Varias conexiones a la vez son varias ventanas. Los ajustes y la lista de conexiones se sincronizan entre ellas.

## Barra de estado

Conexión, motor, base, permiso de escritura, estadísticas de la selección, posición del cursor, duración y filas de la última
consulta, y zoom si no es el 100 %. En Producción, la parte de la conexión se pinta de rojo.

## Preguntas frecuentes

### ¿Pierdo mis pestañas al cerrar?

No. Se guardan por conexión, con su SQL, y vuelven al conectarte de nuevo.

### ¿Cómo sé si estoy en producción?

La barra de estado se pinta de rojo si la conexión está marcada como Producción.

## En el código

No tiene comandos propios: conecta las acciones de unos módulos con otros. Las pestañas están en `state/workspaceStore.ts`.
