import { describe, expect, it } from 'vitest'
import { describeUpdateError } from './updateError'

describe('describeUpdateError', () => {
  it('traduce los fallos habituales', () => {
    expect(describeUpdateError(new Error('Could not fetch a valid release JSON from the remote'))).toMatch(/no hay versiones/)
    expect(describeUpdateError('signature verification failed')).toMatch(/firma/)
    expect(describeUpdateError('error sending request for url')).toMatch(/internet/)
    expect(describeUpdateError('error decoding response body')).toMatch(/se cortó/)
    expect(describeUpdateError('raro')).toMatch(/raro$/)
  })
})
