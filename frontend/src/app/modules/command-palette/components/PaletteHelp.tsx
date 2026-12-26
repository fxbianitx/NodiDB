import { PREFIX_HELP } from '../constants/palette.constants'

export default function PaletteHelp() {
  return (
    <div className="flex items-center gap-4 border-t border-border bg-sidebar px-3 py-1.5 text-[11px] text-muted">
      {PREFIX_HELP.map((p) => (
        <span key={p.prefix} className="flex items-center gap-1.5">
          <kbd className="rounded-[3px] border border-border bg-hover px-1 font-mono text-[10px]">{p.prefix}</kbd>
          {p.label}
        </span>
      ))}
    </div>
  )
}
