/** Resalta (en rojo) las letras coincidentes de la búsqueda difusa. */
export default function HighlightChars({ text, indices }: { text: string; indices: number[] }) {
  if (indices.length === 0) return <>{text}</>
  const set = new Set(indices)
  return (
    <>
      {Array.from(text).map((ch, i) =>
        set.has(i) ? <span key={i} className="font-semibold text-accent-text">{ch}</span> : <span key={i}>{ch}</span>,
      )}
    </>
  )
}
