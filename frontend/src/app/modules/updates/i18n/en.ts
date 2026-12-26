import type { es } from './es'

export const en: typeof es = {
  statusText: {
    notCheckedYet: 'Not checked yet.',
    checkingForUpdates: 'Checking for updates…',
    youHaveTheLatestVersion: (value) => `You have the latest version (checked at ${value}).`,
    nodiDBIsAvailable: (version) => `NodiDB ${version} is available.`,
    downloadingOf: (version, value, total) => `Downloading ${version}: ${value}% of ${total}…`,
    downloading: (version, downloaded) => `Downloading ${version}: ${downloaded}…`,
    installedRestarting: (version) => `Installed ${version}. Restarting…`,
  },
  updatesStore: {
    saveYourRowsFirst: 'There are unsaved rows. Save or discard them before updating: the app restarts.',
    waitForTheQuery: 'A query or export is running. Wait for it to finish or cancel it before updating: the app restarts.',
  },
  updateButton: {
    installAndRestart: 'Install and restart',
    checkForUpdates: 'Check for updates',
  },
  updateError: {
    theDownloadWasCutOff: 'The download was cut off and nothing was installed. Try again.',
    theUpdateDoesntHaveA: 'The update doesn’t have a valid signature; it wasn’t installed.',
    noVersionsHaveBeenPublished: 'No versions have been published yet.',
    theUpdateServerDidntRespond: 'The update server didn’t respond in time.',
    couldntReachTheUpdateServer: 'Couldn’t reach the update server. Check your internet connection.',
    couldntCheckForOrInstall: (raw) => `Couldn’t check for or install the update: ${raw}`,
  },
  useAutoUpdateCheck: {
    nodiDBIsAvailable: (version) => `NodiDB ${version} is available`,
    itInstallsInTheBackground: 'It installs in the background, then the app restarts.',
    installAndRestart: 'Install and restart',
    later: 'Later',
  },
}
