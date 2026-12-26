export const ROW_HEIGHT = 26
export const ROW_NUMBER_WIDTH = 52
/** Ancho de la columna # para que quepa el número más alto (páginas lejanas de tablas grandes). */
export const rowNumberWidth = (maxNumber: number) => Math.max(ROW_NUMBER_WIDTH, String(maxNumber).length * 7 + 18)
/** Mínimo al redimensionar a mano (se puede estrechar una columna para ganar sitio). */
export const MIN_COLUMN_WIDTH = 60
/** Mínimo del ancho automático inicial: una tabla sin datos no deja las columnas reducidas a su cabecera. */
export const MIN_INITIAL_WIDTH = 120
export const MAX_INITIAL_WIDTH = 400
export const MAX_COLUMN_WIDTH = 1200
export const WIDTH_SAMPLE_ROWS = 50
export const AUTOFIT_SAMPLE_ROWS = 1000
export const CHAR_WIDTH = 7.2
export const CELL_PADDING = 24
/** Cabecera: relleno (16), botón ⋯ (20), su separación (4) y el asa de redimensionar (4). */
export const HEADER_CHROME = 44
/** Cada icono de la cabecera (PK, FK, contraseña) con su separación. */
export const HEADER_ICON_WIDTH = 15
/** Sitio reservado para la flecha de orden, para que ordenar no recorte el nombre. */
export const HEADER_SORT_WIDTH = 15
/** Ancho medio de un carácter del tipo (10 px, monoespaciada). */
export const TYPE_CHAR_WIDTH = 6.1
export const MAX_CELL_CHARS = 300
export const VIEWER_WIDTH = 380
export const LOAD_MORE_SIZE = 1000
