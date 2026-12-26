import { Select, Switch } from '@/app/components/ui'
import { useSettingsStore } from '../state/settingsStore'
import SettingRow from './SettingRow'
import SliderField from './SliderField'
import { txt } from '../i18n'

export default function EditorSection() {
  const { editor, setEditor } = useSettingsStore()
  return (
    <div>
      <SettingRow label={txt.editorSection.editorFontSize}>
        <SliderField label={txt.editorSection.editorFontSize} value={editor.fontSize} min={11} max={18} onChange={(fontSize) => setEditor({ fontSize })} />
      </SettingRow>
      <SettingRow label={txt.editorSection.tabSize}>
        <Select size="sm" className="w-36" aria-label={txt.editorSection.tabSize} value={String(editor.tabSize)} onValueChange={(v) => setEditor({ tabSize: Number(v) as 2 | 4 })} options={[{ value: '2', label: txt.editorSection.n2Spaces }, { value: '4', label: txt.editorSection.n4Spaces }]} />
      </SettingRow>
      <SettingRow label={txt.editorSection.wordWrap} description={txt.editorSection.wrapsLongLinesInsteadOf}>
        <Switch aria-label={txt.editorSection.wordWrap} checked={editor.wordWrap} onCheckedChange={(wordWrap) => setEditor({ wordWrap })} />
      </SettingRow>
      <SettingRow label={txt.editorSection.lineNumbers}>
        <Switch aria-label={txt.editorSection.lineNumbers} checked={editor.lineNumbers} onCheckedChange={(lineNumbers) => setEditor({ lineNumbers })} />
      </SettingRow>
      <SettingRow label={txt.editorSection.minimap}>
        <Switch aria-label={txt.editorSection.minimap} checked={editor.minimap} onCheckedChange={(minimap) => setEditor({ minimap })} />
      </SettingRow>
    </div>
  )
}
