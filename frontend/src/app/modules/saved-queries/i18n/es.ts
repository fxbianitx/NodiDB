export const es = {
  saveQueryDialog: {
    saveQuery: 'Guardar consulta',
    description: 'Descripción',
    linkToTheCurrentConnection: (connectionName: string) => `Asociar a la conexión actual (${connectionName})`,
    linkToTheCurrentConnection2: 'Asociar a la conexión actual',
  },
  savedQueriesSidebar: {
    searchQueries: 'Buscar consultas…',
    searchSavedQueries: 'Buscar consultas guardadas',
    noSavedQueries: 'Sin consultas guardadas',
    saveAQueryWithFrom: (saveQuery: string) => `Guarda una consulta con ${saveQuery} desde el editor.`,
  },
  savedQueryDialogs: {
    folderFor: (name: string) => `Carpeta de "${name}"`,
    querySaved: (name: string) => `Consulta guardada: ${name}`,
    deleteQuery: 'Eliminar consulta',
    deleteThisCantBeUndone: (name: string) => `¿Eliminar "${name}"? Esta acción no se puede deshacer.`,
  },
  useSavedQueries: {
    queryDuplicated: 'Consulta duplicada',
    queryDeleted: 'Consulta eliminada',
  },
}
