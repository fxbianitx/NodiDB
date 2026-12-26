import type { editor as Es } from '../es/editor'

export const editor: typeof Es = {
  advancedBlock: {
    blocksInsertUpdateDeleteAnd: 'Blocks INSERT, UPDATE, DELETE, and schema changes. Only queries are allowed.',
    connectTimeoutS: 'Connect timeout (s)',
    queryTimeoutS: 'Query timeout (s)',
    theOneInSettings: 'The one in Settings',
  },
  authBlock: {
    method: 'Method',
    authenticationMethod: 'Authentication method',
    comingSoon: (label) => `${label} · Coming soon`,
    thisMethodIsntAvailableYet: 'This method isn’t available yet. Pick another one to connect.',
    rememberPasswordsInTheSystem: 'Remember passwords in the system keychain',
    ifYouTurnThisOff: 'If you turn this off, you’ll be asked every time you connect.',
  },
  colorPicker: {
    color: 'Color',
  },
  connectionEditor: {
    isntAvailableInNodiDBYet: 'isn’t available in NodiDB yet: this connection is saved, but it can’t be opened for now.',
    general: 'General',
    howThisConnectionAppearsIn: 'How this connection appears in the list.',
    file: 'File',
    server: 'Server',
    theDatabaseFileOnYour: 'The database file on your computer.',
    whereTheDatabaseLives: 'Where the database lives.',
    authentication: 'Authentication',
    howYouProveWhoYou: 'How you prove who you are to the database.',
    on: 'On',
    sslTlsEncryption: 'SSL/TLS encryption',
    protectsTheDataTravelingBetween: 'Protects the data traveling between NodiDB and the server.',
    sshTunnel: 'SSH tunnel',
    reachesTheDatabaseThroughAnother: 'Reaches the database through another server (bastion).',
    advanced: 'Advanced',
    readOnlyModeTimeoutsAnd: 'Read-only mode, timeouts, and engine-specific options.',
  },
  editorHeader: {
    untitled: 'Untitled',
    newConnection: (name) => `New ${name} connection`,
    changeEngine: 'Change engine',
    moreActions: 'More actions',
    openInNewWindow: 'Open in new window',
  },
  editorTabs: {
    connectionSections: 'Connection sections',
    hasErrors: 'Has errors',
  },
  fieldControl: {
    browse: 'Browse',
  },
  formFooter: {
    works: 'Works ·',
    testConnection: 'Test connection',
    saveAndConnect: 'Save and connect',
    connect: 'Connect',
  },
  generalBlock: {
    exampleName: (engine) => `My ${engine}`,
    environment: 'Environment',
    color: 'Color',
  },
  passwordField: {
    hidePassword: 'Hide password',
    showPassword: 'Show password',
  },
  productionNotice: {
    productionConnectionWithoutReadOnly: 'Production connection without “Read-only”: we recommend turning it on (Advanced tab)',
  },
  urlImport: {
    haveAConnectionUrlPaste: 'Have a connection URL? Paste it here',
    connectionUrl: 'Connection URL',
    apply: 'Apply',
    urlNotRecognizedItMust: (value) => `URL not recognized. It must start with ${value}`,
    fillsInTheServerPort: 'Fills in the server, port, database, user, password, and SSL.',
    or: ' or ',
  },
}
