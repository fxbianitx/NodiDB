# 12 Ajustes (`settings`)

Mod , los abre. Se aplican al momento y en todas las ventanas.

| Sección | Opción | Por defecto |
|---|---|---|
| Apariencia | Idioma: Sistema, Español, English | Sistema en instalaciones nuevas |
| | Tema de color: 15 (10 oscuros, 5 claros) o Sistema, con uno para cada modo | Sistema |
| | Zoom de la ventana, de −3 a +5 (58 % a 249 %) | 100 % |
| | Densidad: compacta o normal | Compacta |
| | Tamaño de fuente de la interfaz, 12 a 14 | 13 |
| | Colores por tipo de dato | Sí |
| | Filas alternas | No |
| Diagrama ER | Estilo: NodiDB, SQL Server, MySQL | NodiDB |
| | Notación: completa o simple (solo en el estilo NodiDB) | Completa |
| | Información al pasar por una relación: tipo y explicación, solo tipo, nada | Tipo y explicación |
| | Colores de tablas padre e hija | Los del tema |
| | Dirección y qué mostrar al abrir | Izquierda a derecha, todas las columnas |
| Editor | Tamaño de fuente, 11 a 18 | 13 |
| | Tabulación, 2 o 4 espacios | 2 |
| | Ajuste de línea | No |
| | Números de línea | Sí |
| | Minimapa | No |
| Consultas | Límite de filas en pestañas nuevas | 1.000 |
| | Tiempo máximo de consulta | 60 s |
| | Confirmar escrituras en producción | Sí |
| | Confirmar borrados y cambios masivos | Sí |
| | Avisar de consultas pesadas, y desde cuántas filas | Sí, 1.000.000 |
| | Guardar historial, y máximo de entradas | Sí, 500 |
| Agentes de IA | Ver su [ficha](13_agentes_de_ia.md) | Desactivado |
| Atajos | Lista con buscador, solo para consultar | — |
| Acerca de | Versión, buscar actualizaciones y buscarlas automáticamente | Sí |

El selector de temas enseña cada tema al moverse con las flechas; Enter lo guarda y Esc lo descarta.

## Preguntas frecuentes

### ¿Cómo pongo NodiDB en inglés?

En Ajustes › Apariencia › Idioma. Cambia al momento.

### ¿Cómo cambio el tema de color?

Con el botón de la barra superior o en Ajustes › Apariencia. Hay 15, claros y oscuros.

## En el código

Se guardan en `localStorage` del visor (`appname-settings`; idioma y tema aparte), no en un archivo. Comandos: `app_info` y
`set_language`.
