import { afterEach, describe, expect, it } from 'vitest'
import { backendText, setLanguage } from '.'

afterEach(() => setLanguage('es'))

describe('mensajes del backend', () => {
  it('pone el texto en el idioma actual con sus parámetros', () => {
    const params = { path: '/tmp/a.pem', e: 'x {path} $&' }
    expect(backendText('driver.couldntRead', params)).toBe('No se pudo leer «/tmp/a.pem»: x {path} $&')
    setLanguage('en')
    expect(backendText('driver.couldntRead', params)).toBe('Couldn’t read “/tmp/a.pem”: x {path} $&')
  })

  it('sin clave, o con una que no conoce, no inventa nada', () => {
    expect(backendText(undefined)).toBeUndefined()
    expect(backendText('no.existe')).toBeUndefined()
  })
})
