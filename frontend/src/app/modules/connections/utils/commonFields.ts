import type { FieldDef, SslSupport } from '../engines/engine.types'
import type { ConnectionDraft } from '../types/connection.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const clientCertificateFields = (): FieldDef[] => [
  { key: 'ssl.certPath', label: txt.commonFields.clientCertificate, kind: 'file', fileKind: 'certificate', placeholder: txt.commonFields.optional, span: 3 },
  { key: 'ssl.keyPath', label: txt.commonFields.clientKey, kind: 'file', fileKind: 'key', placeholder: txt.commonFields.optional, span: 3 },
]

/** Campos del cifrado SSL/TLS (iguales en todos los motores; los modos los pone el motor). */
export function sslFields(ssl: SslSupport, d: ConnectionDraft): FieldDef[] {
  const mode: FieldDef = { key: 'ssl.mode', label: txt.commonFields.mode, kind: 'select', options: ssl.modes, span: 6 }
  if (ssl.offModes.includes(d.ssl.mode) || !ssl.certificates) return [mode]
  return [
    mode,
    { key: 'ssl.caPath', label: txt.commonFields.certificateAuthorityCaCertificate, kind: 'file', fileKind: 'certificate', placeholder: 'ca.pem', span: 6, help: txt.commonFields.onlyIfTheServerUses },
    ...(ssl.clientCertificate ? clientCertificateFields() : []),
    { key: 'ssl.rejectUnauthorized', label: txt.commonFields.rejectInvalidCertificates, kind: 'switch', span: 6, help: txt.commonFields.turnThisOffOnlyFor },
  ]
}

/** Campos del túnel SSH (servidor intermedio o bastión). */
export function sshFields(d: ConnectionDraft): FieldDef[] {
  const enabled: FieldDef = { key: 'ssh.enabled', label: txt.commonFields.connectThroughAnSshTunnel, kind: 'switch', span: 6, help: txt.commonFields.forDatabasesReachableOnlyFrom }
  if (!d.ssh.enabled) return [enabled]
  const byMethod = (m: string) => ({ key: 'ssh.authMethod' as const, equals: [m] })
  return [
    enabled,
    { key: 'ssh.host', label: txt.commonFields.sshServer, kind: 'text', required: true, placeholder: txt.commonFields.bastionCompanyCom, span: 4, help: txt.commonFields.itsFingerprintIsCheckedAgainst },
    { key: 'ssh.port', label: txt.commonFields.port, kind: 'number', required: true, span: 2 },
    { key: 'ssh.user', label: txt.commonFields.sshUser, kind: 'text', required: true, placeholder: 'ubuntu', span: 3 },
    {
      key: 'ssh.authMethod', label: txt.commonFields.authentication, kind: 'select', span: 3,
      options: [
        { value: 'key', label: txt.commonFields.privateKey },
        { value: 'password', label: common.password },
        { value: 'agent', label: txt.commonFields.sshAgentSshAgent },
      ],
    },
    { key: 'ssh.keyPath', label: txt.commonFields.privateKey, kind: 'file', fileKind: 'key', required: true, placeholder: '~/.ssh/id_ed25519', span: 3, showIf: byMethod('key') },
    { key: 'secret.sshPassphrase', label: txt.commonFields.keyPassphrase, kind: 'password', placeholder: txt.commonFields.ifTheKeyIsEncrypted, span: 3, showIf: byMethod('key') },
    { key: 'secret.sshPassword', label: txt.commonFields.sshPassword, kind: 'password', required: true, span: 6, showIf: byMethod('password') },
  ].filter((f) => !f.showIf || f.showIf.equals.includes(d.ssh.authMethod)) as FieldDef[]
}
