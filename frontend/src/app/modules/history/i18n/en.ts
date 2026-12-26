import { plural } from '@/app/i18n/plural'
import type { es } from './es'

export const en: typeof es = {
  clearHistoryDialog: {
    clearHistory: 'Clear history',
    everyHistoryEntryWillBe: 'Every history entry will be deleted. This can’t be undone.',
    clear: 'Clear',
  },
  groupByDay: {
    today: 'Today',
    yesterday: 'Yesterday',
  },
  historyItem: {
    canceled: 'Canceled',
    rows: (n) => plural(n, 'row', 'rows'),
  },
  historySidebar: {
    openInNewTab: 'Open in new tab',
    insertIntoTheCurrentTab: 'Insert into the current tab',
    saveAsQuery: 'Save as query',
    removeFromHistory: 'Remove from history',
    noHistory: 'No history',
    theQueriesYouRunWill: 'The queries you run will appear here.',
    noEntriesMatchTheFilters: 'No entries match the filters.',
    clearFilters: 'Clear filters',
  },
  historyToolbar: {
    searchHistory: 'Search history…',
    searchHistory2: 'Search history',
    allConnections: 'All connections',
    status: 'Status',
    all: 'All',
    successful: 'Successful',
    failed: 'Failed',
    clearHistory: 'Clear history',
  },
  useHistory: {
    couldntLoadTheHistory: 'Couldn’t load the history',
    historyCleared: 'History cleared',
  },
}
