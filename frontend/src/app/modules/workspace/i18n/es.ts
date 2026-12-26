import { plural } from '@/app/i18n/plural'

export const es = {
  bottomPanel: {
    messages: 'Mensajes',
    restorePanel: 'Restaurar panel',
    maximizePanel: 'Maximizar panel',
    closePanel: 'Cerrar panel',
  },
  bottomPanelContent: {
    openAQueryTabTo: 'Abre una pestaña de consulta para ver sus resultados.',
  },
  closeTabDialog: {
    hasUnsavedChangesWhatDo: (title: string) => `"${title}" tiene cambios sin guardar. ¿Qué quieres hacer?`,
    discardAndClose: 'Descartar y cerrar',
    reviewChanges: 'Revisar cambios',
    unsavedRows: (title: string, n: number) => `"${title}" tiene ${n === 1 ? 'una fila con cambios' : `${n} filas con cambios`} sin guardar. Si cierras, se pierden.`,
  },
  editorArea: {
    thisTab: 'Esta pestaña',
    closeTab: 'Cerrar pestaña',
    theResultsPanel: 'El panel de resultados',
  },
  editorTabs: {
    closeOthers: 'Cerrar otras',
    closeToTheRight: 'Cerrar a la derecha',
    closeAll: 'Cerrar todas',
    unpin: 'Desfijar',
    pin: 'Fijar',
  },
  savedPanel: {
    queries: 'Consultas',
    diagrams: 'Diagramas',
    savedItemType: 'Tipo de guardado',
  },
  tabContent: {
    queryEditor: 'Editor de consultas',
    theSqlEditorIsComing: 'El editor SQL llegará en la fase 4.',
    tableViewer: 'Visor de tabla',
    welcome: 'Bienvenida',
    erDiagram: 'Diagrama ER',
  },
  tabItem: {
    unsavedRows: 'Filas sin guardar',
    close: (title: string) => `Cerrar ${title}`,
  },
  views: {
    explorer: 'Explorador',
    schemasAndTablesWillBe: 'Aquí se explorarán esquemas y tablas.',
    history: 'Historial',
    yourQueryHistoryWillAppear: 'Aquí aparecerá el historial de consultas.',
    saved: 'Guardados',
    yourSavedQueriesAndDiagrams: 'Aquí aparecerán tus consultas y diagramas guardados.',
    switchConnection: 'Cambiar de conexión',
    sidebar: 'Barra lateral',
  },
  windowCloseGuard: {
    closeWithoutSaving: 'Cerrar sin guardar',
    unsavedRows: (rows: number, tables: number) => `Hay ${rows === 1 ? 'una fila con cambios' : `${rows} filas con cambios`} sin guardar${tables > 1 ? ` en ${tables} tablas` : ''}. Si cierras la ventana, se pierden.`,
  },
  workspaceCommands: {
    closeTab: 'Cerrar pestaña',
    reopenClosedTab: 'Reabrir pestaña cerrada',
    nextTab: 'Pestaña siguiente',
    previousTab: 'Pestaña anterior',
    toggleSidebar: 'Alternar barra lateral',
    toggleBottomPanel: 'Alternar panel inferior',
    showExplorer: 'Mostrar explorador',
    showHistory: 'Mostrar historial',
    showSavedQueries: 'Mostrar consultas guardadas',
    openSettings: 'Abrir ajustes',
  },
  workspaceStatusBar: {
    running: 'Ejecutando…',
    noConnection: 'Sin conexión',
    count: 'Recuento:',
    sumAverageMinMax: (sum: string, avg: string, min: string, max: string) => ` · Suma ${sum} · Media ${avg} · Mín ${min} · Máx ${max}`,
    durationAndRows: (duration: string, rows: string) => `${duration} · ${plural(rows, 'fila', 'filas')}`,
    noRun: '— ms · — filas',
  },
  workspaceStore: {
    query: (n: number) => `Consulta ${n}`,
  },
  workspaceTitleBar: {
    showOrHideSidebar: 'Mostrar u ocultar barra lateral',
    sidebar: 'Barra lateral',
    showOrHideBottomPanel: 'Mostrar u ocultar panel inferior',
    bottomPanel: 'Panel inferior',
  },
}
