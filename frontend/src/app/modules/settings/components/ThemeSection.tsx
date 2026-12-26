import { ChevronDown } from 'lucide-react'
import { Select } from '@/app/components/ui'
import { getTheme, type ThemeId, type ThemeKind } from '@/app/context/theme/themes.registry'
import { cn } from '@/app/utils/cn'
import { useThemeSetting } from '../hooks/useThemeSetting'
import { openThemePicker } from '../state/themePickerStore'
import SettingRow from './SettingRow'
import ThemeSwatches from './ThemeSwatches'
import { txt } from '../i18n'

/**
 * Tema de color: un botón con el tema actual que abre el selector (como en VS Code) y, con «Sistema», el tema
 * oscuro y el claro que alterna.
 */
export default function ThemeSection() {
  const { preference, themeId, systemThemes, setSystemTheme, darkOptions, lightOptions } = useThemeSetting()
  const label = preference === 'system' ? txt.themeSection.systemWithTheme(getTheme(themeId).label) : getTheme(preference).label
  const preferred = (kind: ThemeKind, text: string) => (
    <SettingRow label={text} description={txt.themeSection.usedWhenTheOperatingSystem(kind)}>
      <Select
        size="sm"
        className="w-56"
        aria-label={text}
        value={systemThemes[kind]}
        onValueChange={(v) => setSystemTheme(kind, v as ThemeId)}
        options={(kind === 'dark' ? darkOptions : lightOptions).map((o) => ({ value: o.value, label: o.label }))}
      />
    </SettingRow>
  )
  return (
    <>
      <SettingRow label={txt.themeSection.colorTheme} description={txt.themeSection.colorsForTheWholeApp}>
        <button
          type="button"
          onClick={openThemePicker}
          aria-haspopup="dialog"
          aria-label={txt.themeSection.colorThemeChange(label)}
          className={cn(
            'inline-flex h-6 w-56 cursor-pointer items-center gap-2 rounded border border-border bg-bg px-2',
            'text-[length:var(--fs-ui-sm)] text-text transition-colors hover:bg-hover/40',
            'outline-none focus-visible:ring-1 focus-visible:ring-accent',
          )}
        >
          <ThemeSwatches id={themeId} />
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          <ChevronDown size={13} className="shrink-0 text-muted" />
        </button>
      </SettingRow>
      {preference === 'system' && (
        <>
          {preferred('dark', txt.themeSection.preferredDarkTheme)}
          {preferred('light', txt.themeSection.preferredLightTheme)}
        </>
      )}
    </>
  )
}
