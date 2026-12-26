import { expect, it } from 'vitest'
import { explainPrefixOf } from './explainPlan'

it('cada motor pide el plan a su manera', () => {
  expect(explainPrefixOf('postgres')).toBe('EXPLAIN')
  expect(explainPrefixOf(undefined)).toBe('EXPLAIN')
  expect(explainPrefixOf('sqlite')).toBe('EXPLAIN QUERY PLAN')
  expect(explainPrefixOf('libsql')).toBe('EXPLAIN QUERY PLAN')
  expect(explainPrefixOf('firebird')).toBeNull()
})
