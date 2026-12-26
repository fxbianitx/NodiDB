import { Select } from '@/app/components/ui'
import { setLanguage, useLanguagePreference, type LanguagePreference } from '@/app/i18n'
import { txt } from '../i18n'
import SettingRow from './SettingRow'

/** Idioma de la interfaz. Se aplica al momento, en todas las ventanas. */
export default function LanguageField() {
  const preference = useLanguagePreference()
  // Cada idioma con su propio nombre, para encontrarlo aunque no se entienda el actual.
  const options: { value: LanguagePreference; label: string }[] = [
    { value: 'system', label: txt.languageField.system },
    { value: 'es', label: 'Español' },
    { value: 'en', label: 'English' },
  ]
  return (
    <SettingRow label={txt.languageField.language} description={txt.languageField.description}>
      <Select size="sm" className="w-36" aria-label={txt.languageField.language} value={preference} onValueChange={(v) => setLanguage(v as LanguagePreference)} options={options} />
    </SettingRow>
  )
}
