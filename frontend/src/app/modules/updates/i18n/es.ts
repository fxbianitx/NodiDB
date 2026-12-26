export const es = {
  statusText: {
    notCheckedYet: 'Sin comprobar todavía.',
    checkingForUpdates: 'Buscando actualizaciones…',
    youHaveTheLatestVersion: (value: string) => `Tienes la última versión (comprobado a las ${value}).`,
    nodiDBIsAvailable: (version: string) => `NodiDB ${version} está disponible.`,
    downloadingOf: (version: string, value: number, total: string) => `Descargando ${version}: ${value} % de ${total}…`,
    downloading: (version: string, downloaded: string) => `Descargando ${version}: ${downloaded}…`,
    installedRestarting: (version: string) => `Instalada la ${version}. Reiniciando…`,
  },
  updatesStore: {
    saveYourRowsFirst: 'Hay filas sin guardar. Guárdalas o descártalas antes de actualizar: la app se reinicia.',
    waitForTheQuery: 'Hay una consulta o una exportación en marcha. Espera a que termine o cancélala antes de actualizar: la app se reinicia.',
  },
  updateButton: {
    installAndRestart: 'Instalar y reiniciar',
    checkForUpdates: 'Buscar actualizaciones',
  },
  updateError: {
    theDownloadWasCutOff: 'La descarga se cortó y no se instaló nada. Vuelve a intentarlo.',
    theUpdateDoesntHaveA: 'La actualización no tiene una firma válida; no se instaló.',
    noVersionsHaveBeenPublished: 'Todavía no hay versiones publicadas.',
    theUpdateServerDidntRespond: 'El servidor de actualizaciones no respondió a tiempo.',
    couldntReachTheUpdateServer: 'No se pudo conectar con el servidor de actualizaciones. Revisa tu conexión a internet.',
    couldntCheckForOrInstall: (raw: string) => `No se pudo comprobar o instalar la actualización: ${raw}`,
  },
  useAutoUpdateCheck: {
    nodiDBIsAvailable: (version: string) => `NodiDB ${version} está disponible`,
    itInstallsInTheBackground: 'Se instala en segundo plano y la app se reinicia.',
    installAndRestart: 'Instalar y reiniciar',
    later: 'Más tarde',
  },
}
