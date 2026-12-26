import { splitMatch } from '@/app/utils/searchText'

/** Resalta en rojo la parte del texto que coincide con la búsqueda. */
export default function HighlightText({ text, query }: { text: string; query: string }) {
  const [before, match, after] = splitMatch(text, query)
  return (
    <>
      {before}
      {match && <mark className="bg-transparent font-semibold text-accent-text">{match}</mark>}
      {after}
    </>
  )
}
