import { plural } from '@/app/i18n/plural'
import type { es } from './es'

export const en: typeof es = {
  bottomPanel: {
    messages: 'Messages',
    restorePanel: 'Restore panel',
    maximizePanel: 'Maximize panel',
    closePanel: 'Close panel',
  },
  bottomPanelContent: {
    openAQueryTabTo: 'Open a query tab to see its results.',
  },
  closeTabDialog: {
    hasUnsavedChangesWhatDo: (title) => `“${title}” has unsaved changes. What do you want to do?`,
    discardAndClose: 'Discard and close',
    reviewChanges: 'Review changes',
    unsavedRows: (title, n) => `“${title}” has ${n === 1 ? 'one row' : `${n} rows`} with unsaved changes. If you close it, they’ll be lost.`,
  },
  editorArea: {
    thisTab: 'This tab',
    closeTab: 'Close tab',
    theResultsPanel: 'The results panel',
  },
  editorTabs: {
    closeOthers: 'Close others',
    closeToTheRight: 'Close to the right',
    closeAll: 'Close all',
    unpin: 'Unpin',
    pin: 'Pin',
  },
  savedPanel: {
    queries: 'Queries',
    diagrams: 'Diagrams',
    savedItemType: 'Saved item type',
  },
  tabContent: {
    queryEditor: 'Query editor',
    theSqlEditorIsComing: 'The SQL editor is coming in phase 4.',
    tableViewer: 'Table viewer',
    welcome: 'Welcome',
    erDiagram: 'ER diagram',
  },
  tabItem: {
    unsavedRows: 'Unsaved rows',
    close: (title) => `Close ${title}`,
  },
  views: {
    explorer: 'Explorer',
    schemasAndTablesWillBe: 'Schemas and tables will be browsed here.',
    history: 'History',
    yourQueryHistoryWillAppear: 'Your query history will appear here.',
    saved: 'Saved',
    yourSavedQueriesAndDiagrams: 'Your saved queries and diagrams will appear here.',
    switchConnection: 'Switch connection',
    sidebar: 'Sidebar',
  },
  windowCloseGuard: {
    closeWithoutSaving: 'Close without saving',
    unsavedRows: (rows, tables) => `There ${rows === 1 ? 'is one row' : `are ${rows} rows`} with unsaved changes${tables > 1 ? ` in ${tables} tables` : ''}. If you close the window, they’ll be lost.`,
  },
  workspaceCommands: {
    closeTab: 'Close tab',
    reopenClosedTab: 'Reopen closed tab',
    nextTab: 'Next tab',
    previousTab: 'Previous tab',
    toggleSidebar: 'Toggle sidebar',
    toggleBottomPanel: 'Toggle bottom panel',
    showExplorer: 'Show explorer',
    showHistory: 'Show history',
    showSavedQueries: 'Show saved queries',
    openSettings: 'Open settings',
  },
  workspaceStatusBar: {
    running: 'Running…',
    noConnection: 'No connection',
    count: 'Count:',
    sumAverageMinMax: (sum, avg, min, max) => ` · Sum ${sum} · Average ${avg} · Min ${min} · Max ${max}`,
    durationAndRows: (duration, rows) => `${duration} · ${plural(rows, 'row', 'rows')}`,
    noRun: '— ms · — rows',
  },
  workspaceStore: {
    query: (n) => `Query ${n}`,
  },
  workspaceTitleBar: {
    showOrHideSidebar: 'Show or hide sidebar',
    sidebar: 'Sidebar',
    showOrHideBottomPanel: 'Show or hide bottom panel',
    bottomPanel: 'Bottom panel',
  },
}
