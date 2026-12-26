import { describe, expect, it } from 'vitest'
import { isSecretColumn } from './secretColumn'

describe('columnas de contraseña', () => {
  it('reconoce los nombres habituales', () => {
    for (const n of ['password', 'Password', 'user_password', 'passwordHash', 'passwd', 'pwd', 'pass', 'user_pass', 'contraseña', 'contrasena', 'login.pwd']) {
      expect(isSecretColumn(n), n).toBe(true)
    }
  })

  it('no confunde palabras que solo contienen «pass»', () => {
    for (const n of ['passenger', 'compass', 'passport', 'bypass_count', 'email', 'pwdx']) {
      expect(isSecretColumn(n), n).toBe(false)
    }
  })
})
