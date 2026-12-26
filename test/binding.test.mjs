import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { bind } from '../src/replay.mjs'

const read = name => JSON.parse(readFileSync(new URL('../evidence/' + name + '.json', import.meta.url)))
const pins = read('pins')
const receipt = id => read(id + '.receipt')
const target = (imageId, query, key) =>
  ({ imageId, query, objectId: receipt(key).receipt.returned[0].objectId })

test('same question, different revision', () => {
  const b = target('drawing-b', 'JIG8', 'B')
  bind(receipt('B'), b, pins['drawing-b'])
  assert.throws(() => bind(receipt('A'), b, pins['drawing-b']), assert.AssertionError)
})

test('same pin, different lot', () => {
  const query = target('lots', 'P17', 'P17')
  bind(receipt('P17'), query, pins.lots)
  assert.throws(() => bind(receipt('P23'), query, pins.lots), assert.AssertionError)
  const other = target('lots', 'P17', 'P23')
  assert.throws(() => bind(receipt('P17'), other, pins.lots), assert.AssertionError)
})
