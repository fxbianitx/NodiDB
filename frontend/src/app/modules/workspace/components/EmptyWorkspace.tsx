import { Kbd } from '@/app/components/ui'
import { WELCOME_SHORTCUTS } from '../constants/views'

export default function EmptyWorkspace() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 overflow-auto p-8">
      <h1 className="text-[44px] font-semibold leading-none tracking-tight text-faint">NodiDB</h1>
      <ul className="w-72 space-y-2">
        {WELCOME_SHORTCUTS.map((s) => (
          <li key={s.label} className="flex items-center justify-between text-[length:var(--fs-ui)] text-muted">
            <span>{s.label}</span>
            <Kbd shortcut={s.shortcut} />
          </li>
        ))}
      </ul>
    </div>
  )
}
