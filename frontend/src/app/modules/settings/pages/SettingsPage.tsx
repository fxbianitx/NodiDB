import SettingsView from '../components/SettingsView'
import type { SettingsSection } from '../types/settings.types'

/** Contenido de la pestaña "settings". */
export default function SettingsPage({ section, at }: { section?: SettingsSection; at?: number }) {
  return <SettingsView initialSection={section} at={at} />
}
