import { Handle, Position } from '@xyflow/react'
import { handleId } from '../utils/handles'

const hidden = { opacity: 0, width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0, pointerEvents: 'none' as const }

/** Puntos de conexión (invisibles) de una columna o de la tabla entera. */
export function Ends({ column, across }: { column: string; across: boolean }) {
  return (
    <>
      <Handle id={handleId(column, 'tgt')} type="target" position={across ? Position.Left : Position.Top} isConnectable={false} style={hidden} />
      <Handle id={handleId(column, 'src')} type="source" position={across ? Position.Right : Position.Bottom} isConnectable={false} style={hidden} />
      {across && (
        <>
          {/* Para relaciones que cierran un ciclo: salida por la izquierda y entrada por la derecha. */}
          <Handle id={handleId(column, 'src-l')} type="source" position={Position.Left} isConnectable={false} style={hidden} />
          <Handle id={handleId(column, 'tgt-r')} type="target" position={Position.Right} isConnectable={false} style={hidden} />
        </>
      )}
    </>
  )
}
