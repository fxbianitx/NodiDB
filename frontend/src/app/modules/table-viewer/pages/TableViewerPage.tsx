import TableViewer, { type TableViewerProps } from '../components/TableViewer'

/** Contenido de una pestaña de tipo "table". */
export default function TableViewerPage(props: TableViewerProps) {
  const { connectionId, database, schema, table } = props.target
  return <TableViewer key={`${connectionId}|${database}|${schema}|${table}`} {...props} />
}
