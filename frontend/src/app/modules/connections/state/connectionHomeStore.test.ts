import { beforeEach, expect, it } from 'vitest'
import { cancelLeave, forceHome, setLeaveGuard, showHome, useConnectionHomeStore } from './connectionHomeStore'

const state = () => useConnectionHomeStore.getState()
beforeEach(() => forceHome({ kind: 'welcome' }))

it('sin cambios, cambia de pantalla al momento', () => {
  showHome({ kind: 'edit', id: 'a' })
  expect(state()).toMatchObject({ view: { kind: 'edit', id: 'a' }, pending: null })
})

it('con cambios sin guardar, espera la respuesta', () => {
  forceHome({ kind: 'new', engine: 'mysql' })
  setLeaveGuard({ name: 'Nueva' })
  showHome({ kind: 'edit', id: 'a' })
  expect(state()).toMatchObject({ view: { kind: 'new' }, pending: { kind: 'edit', id: 'a' } })
  cancelLeave()
  expect(state()).toMatchObject({ view: { kind: 'new' }, pending: null, guard: { name: 'Nueva' } })
  showHome({ kind: 'edit', id: 'a' })
  forceHome(state().pending!)
  expect(state()).toMatchObject({ view: { kind: 'edit', id: 'a' }, pending: null, guard: null })
})

it('pulsar la conexión que ya se edita no pregunta nada', () => {
  forceHome({ kind: 'edit', id: 'a' })
  setLeaveGuard({ name: 'A', id: 'a' })
  showHome({ kind: 'edit', id: 'a' })
  expect(state().pending).toBeNull()
})
