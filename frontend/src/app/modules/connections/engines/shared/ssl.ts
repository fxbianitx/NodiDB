import type { SslSupport } from '../engine.types'
import { txt } from '../../i18n'

export const postgresSsl = (): SslSupport => ({
  defaultMode: 'prefer',
  offModes: ['disable'],
  certificates: true,
  clientCertificate: true,
  modes: [
    { value: 'disable', label: txt.ssl.off },
    { value: 'prefer', label: txt.ssl.ifTheServerSupportsIt },
    { value: 'require', label: txt.ssl.requiredUnverifiedRequire },
    { value: 'verify-ca', label: txt.ssl.verifyTheAuthorityVerifyCa },
    { value: 'verify-full', label: txt.ssl.verifyAuthorityAndHostVerify },
  ],
})

export const mysqlSsl = (): SslSupport => ({
  defaultMode: 'preferred',
  offModes: ['disabled'],
  certificates: true,
  clientCertificate: false,
  modes: [
    { value: 'disabled', label: txt.ssl.off },
    { value: 'preferred', label: txt.ssl.ifTheServerSupportsIt2 },
    { value: 'required', label: txt.ssl.requiredUnverifiedRequired },
    { value: 'verify_ca', label: txt.ssl.verifyTheAuthorityVerifyCa2 },
    { value: 'verify_identity', label: txt.ssl.verifyAuthorityAndHostVerify2 },
  ],
})

/** Motores con cifrado sí/no (ClickHouse, Firebird…). */
export const simpleSsl = (): SslSupport => ({
  defaultMode: 'off',
  offModes: ['off'],
  certificates: true,
  clientCertificate: false,
  modes: [
    { value: 'off', label: txt.ssl.off },
    { value: 'on', label: txt.ssl.onTls },
  ],
})
