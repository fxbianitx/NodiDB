import { SearchInput } from '@/app/components/ui'
import { txt } from '../i18n'

interface Props {
  value: string
  onChange: (v: string) => void
}

export default function FilterInput({ value, onChange }: Props) {
  return (
    <div className="px-2 pb-2">
      <SearchInput autoFocus placeholder={txt.filterInput.filterTables} aria-label={txt.filterInput.filterTables2} value={value} onValueChange={onChange} />
    </div>
  )
}
