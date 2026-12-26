import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assess, judge } from '../src/clearance.mjs'

const card = name => JSON.parse(readFileSync(new URL('../sources/' + name + '.txt', import.meta.url)))
const A = card('drawing-a/jig8')
const B = card('drawing-b/jig8')
const p17 = card('lots/p17')
const order = { part: 'JIG8', revision: 'B', lot: 'P17' }

test('the drawing on the order matters even when both records are real', () => {
  assert.throws(() => assess(order, A, p17), /revision/)
  assert.throws(() => assess(order, B, card('lots/p23')), /lot/)
  assert.throws(() => assess({ ...order, part: 'OTHER' }, B, p17), /part/)
})

test('a one-micrometre shift changes which batch fits all combinations', () => {
  const expected = {
    P17: [[12, 28, 'Pass'],    [13, 29, 'Recheck']],
    P23: [[11, 26, 'Recheck'], [12, 27, 'Pass']],
    P31: [[-4, 9, 'Reject'],   [-3, 10, 'Reject']],
    P44: [[35, 48, 'Reject'],  [36, 49, 'Reject']],
    P52: [[null, null, 'Hold'],[null, null, 'Hold']]
  }
  for (const [lot, cases] of Object.entries(expected)) {
    const record = card('lots/' + lot.toLowerCase())
    for (const [i, drawing] of [A, B].entries()) {
      const { gap, verdict } = assess({ ...order, lot, revision: drawing.revision }, drawing, record)
      assert.deepEqual([...(gap ?? [null, null]), verdict], cases[i], lot + ' on ' + drawing.revision)
    }
  }
})

test('missing, zero and positive error bounds have different meanings', () => {
  assert.equal(assess(order, B, { ...p17, errorBound: null }).verdict, 'Hold')
  assert.equal(assess(order, B, { ...p17, errorBound: 0 }).verdict, 'Pass')
  assert.deepEqual(assess(order, B, p17).pin, [7992, 8000])
  assert.equal(assess(order, B, p17).verdict, 'Recheck')
})

test('a single included endpoint still overlaps the acceptance band', () => {
  for (const g of [[11, 12], [28, 30], [10, 40]]) assert.equal(judge(g, [12, 28]), 'Recheck')
  for (const g of [[12, 28], [12, 12], [28, 28]]) assert.equal(judge(g, [12, 28]), 'Pass')
  for (const g of [[-6, 11], [29, 30]]) assert.equal(judge(g, [12, 28]), 'Reject')
})

test('unit errors, impossible ranges and fractional micrometres fail before arithmetic', () => {
  for (const change of [
    { unit: 'mm' }, { readings: [7999, 7998] }, { readings: [0, 1] },
    { errorBound: -1 }, { errorBound: 0.5 }, { errorBound: undefined },
    { errorBound: 7994 }, { readings: [1, Number.MAX_SAFE_INTEGER] }
  ]) assert.throws(() => assess(order, B, { ...p17, ...change }))
  assert.throws(() => assess(order, { ...B, bore: [8015, NaN] }, p17))
  assert.throws(() => assess(order, { ...B, clearance: [28, 12] }, p17))
})
