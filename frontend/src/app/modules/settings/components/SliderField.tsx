interface Props {
  value: number
  min: number
  max: number
  label: string
  onChange: (n: number) => void
}

export default function SliderField({ value, min, max, label, onChange }: Props) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-40 cursor-pointer accent-[var(--accent)]"
      />
      <span className="w-12 text-right font-mono text-[length:var(--fs-ui-sm)] text-muted">{value} px</span>
    </div>
  )
}
