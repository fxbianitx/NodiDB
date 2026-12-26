import type { AuthMethod, FieldDef } from '../engine.types'
import { passwordField, userField } from './fields'
import { txt } from '../../i18n'

/** Usuario y contraseña: el método más común. */
export const passwordAuth = (userPlaceholder = txt.unnamed.userPlaceholder, extra: FieldDef[] = []): AuthMethod => ({
  id: 'password',
  label: txt.auth.usernameAndPassword,
  description: txt.auth.theDatabaseUsernameAndPassword,
  fields: [userField(userPlaceholder), passwordField(), ...extra],
})

export const noAuth = (description = txt.auth.theFileOpensDirectlyWith): AuthMethod => ({
  id: 'none', label: txt.auth.noAuthentication, description, fields: [],
})

const AWS_REGIONS = ['us-east-1', 'us-east-2', 'us-west-1', 'us-west-2', 'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-central-1', 'eu-south-2', 'sa-east-1', 'ap-southeast-1', 'ap-northeast-1']

/** Token temporal de AWS IAM (RDS, Aurora, Redshift). */
export const awsIamAuth = (userPlaceholder = 'iam_user'): AuthMethod => ({
  id: 'aws-iam',
  comingSoon: true,
  label: 'AWS IAM',
  description: txt.auth.generatesATemporaryTokenWith,
  fields: [
    userField(userPlaceholder),
    { key: 'auth.region', label: txt.auth.region, kind: 'select', span: 3, defaultValue: 'us-east-1', options: AWS_REGIONS.map((r) => ({ value: r, label: r })) },
    {
      key: 'auth.credentials', label: txt.auth.awsCredentials, kind: 'select', span: 6, defaultValue: 'profile',
      options: [
        { value: 'profile', label: txt.auth.profileFromAwsCredentials },
        { value: 'keys', label: txt.auth.accessKeyAndSecretKey },
        { value: 'environment', label: txt.auth.environmentVariablesMachineRole },
      ],
    },
    { key: 'auth.profile', label: txt.auth.profile, kind: 'text', span: 6, defaultValue: 'default', placeholder: 'default', showIf: { key: 'auth.credentials', equals: ['profile'] } },
    { key: 'auth.accessKeyId', label: 'Access key ID', kind: 'text', span: 3, required: true, placeholder: 'AKIA…', showIf: { key: 'auth.credentials', equals: ['keys'] } },
    { key: 'secret.awsSecretKey', label: 'Secret access key', kind: 'password', span: 3, required: true, showIf: { key: 'auth.credentials', equals: ['keys'] } },
  ],
})

/** Variantes de Microsoft Entra ID (antes Azure AD). */
export const azureAuths = (): AuthMethod[] => [
  {
    comingSoon: true,
    id: 'azure-ad-password',
    label: txt.auth.entraIdPassword,
    description: txt.auth.microsoftEntraIdAzureAd,
    fields: [userField(txt.unnamed.emailPlaceholder), passwordField(), { key: 'auth.tenantId', label: 'Tenant ID', kind: 'text', placeholder: txt.auth.optional, span: 6 }],
  },
  {
    comingSoon: true,
    id: 'azure-ad-interactive',
    label: txt.auth.entraIdBrowser,
    description: txt.auth.opensTheBrowserToSign,
    fields: [userField(txt.unnamed.emailPlaceholder), { key: 'auth.tenantId', label: 'Tenant ID', kind: 'text', placeholder: txt.auth.optional, span: 3 }],
  },
  {
    comingSoon: true,
    id: 'azure-ad-service-principal',
    label: txt.auth.entraIdApplication,
    description: txt.auth.aRegisteredApplicationServicePrincipal,
    fields: [
      { key: 'auth.clientId', label: 'Client ID', kind: 'text', required: true, span: 3 },
      { key: 'auth.tenantId', label: 'Tenant ID', kind: 'text', required: true, span: 3 },
      { key: 'secret.clientSecret', label: 'Client secret', kind: 'password', required: true, span: 6 },
    ],
  },
  {
    comingSoon: true,
    id: 'azure-ad-default',
    label: txt.auth.entraIdManagedIdentity,
    description: txt.auth.usesTheMachinesIdentityOr,
    fields: [{ key: 'auth.clientId', label: txt.auth.identitysClientId, kind: 'text', placeholder: txt.auth.optional, span: 6 }],
  },
]

/** Kerberos / GSSAPI con el ticket del sistema. */
export const kerberosAuth = (): AuthMethod => ({
  id: 'kerberos',
  comingSoon: true,
  label: 'Kerberos',
  description: txt.auth.usesTheSystemsKerberosTicket,
  fields: [
    userField(txt.unnamed.kerberosUserPlaceholder),
    { key: 'auth.serviceName', label: txt.auth.serviceName, kind: 'text', placeholder: 'postgres', span: 3 },
  ],
})
