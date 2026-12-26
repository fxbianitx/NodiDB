import { Moon, Palette, Sun } from 'lucide-react'
import { DropdownMenu, IconButton, type MenuEntry } from '@/app/components/ui'
import { useThemeSetting, type ThemeOption } from '../hooks/useThemeSetting'
import { openThemePicker } from '../state/themePickerStore'
import { txt } from '../i18n'

/** Selector de tema compacto (icono) para la barra de título: «Sistema», los temas y el selector con vista previa. */
export default function ThemeMenu() {
  const { preference, resolved, setPreference, systemOption, darkOptions, lightOptions } = useThemeSetting()
  const Icon = resolved === 'dark' ? Moon : Sun
  const entry = (o: ThemeOption): MenuEntry => ({ id: o.value, label: o.label, checked: o.value === preference, onSelect: () => setPreference(o.value) })
  const items: MenuEntry[] = [
    { id: 'pick', label: txt.themeMenu.chooseWithPreview, icon: <Palette size={13} />, onSelect: openThemePicker },
    { id: 'sep-0', label: '', separator: true },
    entry(systemOption),
    { id: 'sep-1', label: '', separator: true },
    ...darkOptions.map(entry),
    { id: 'sep-2', label: '', separator: true },
    ...lightOptions.map(entry),
  ]
  return (
    <DropdownMenu
      align="end"
      items={items}
      trigger={
        <IconButton label={txt.themeMenu.colorTheme}>
          <Icon size={15} />
        </IconButton>
      }
    />
  )
}
