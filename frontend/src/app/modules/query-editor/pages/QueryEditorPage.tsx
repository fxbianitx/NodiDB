import QueryEditor, { type QueryEditorProps } from '../components/QueryEditor'

/** Contenido de una pestaña de tipo "query". */
export default function QueryEditorPage(props: QueryEditorProps) {
  return <QueryEditor key={props.tabId} {...props} />
}
