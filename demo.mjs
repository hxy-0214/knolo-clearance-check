import assert from 'node:assert/strict'
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { assess } from './src/clearance.mjs'
import { lots, publicFiles, replay, root } from './src/replay.mjs'
import { viewModel, render } from './src/preview.mjs'

const mode = process.argv[2] ?? '--demo'
assert.ok(['--demo', '--record', '--check', '--preview'].includes(mode), 'Unknown mode')
const evidence = join(root, 'evidence')
const parent = realpathSync(root)
const scratch = []
function space() {
  const dir = mkdtempSync(join(parent, '.local-'))
  scratch.push(dir)
  return dir
}
try {
  // Recording is a one-time author operation, never an overwrite.
  if (mode === '--record') assert(!existsSync(evidence), 'A release already exists')
  let fresh
  if (mode === '--demo' || mode === '--record') {
    const dir = space()
    fresh = await replay(dir, dir, true)
    console.log('Rebuilt 3 images, exported 7 fresh receipts and verified each citation.')
    if (mode === '--record') {
      mkdirSync(evidence)
      for (const file of publicFiles) copyFileSync(join(dir, file), join(evidence, file))
    }
  }

  const current = await replay(space(), evidence, false)
  if (fresh) {
    assert.deepEqual(fresh.pins, current.pins)
    assert.deepEqual(fresh.facts, current.facts)
    for (const key of Object.keys(current.evidence)) {
      assert.equal(fresh.evidence[key].objectId, current.evidence[key].objectId)
    }
  }
  console.log('All 7 published receipts replay. All 7 citations match checks.json.')
  const html = render(viewModel(current, lots))
  const preview = join(root, 'check.html')
  if (mode === '--preview' || mode === '--record') writeFileSync(preview, html)
  else assert.ok(html === readFileSync(preview, 'utf8').replaceAll('\r\n', '\n'),
    'The offline worksheet differs from this replay. Rebuild it with npm run preview.')
  const { facts } = current
  const order = { part: 'JIG8', revision: 'B', lot: 'P17' }
  assert.throws(() => assess(order, facts.A, facts.P17), /revision/)
  console.log('A genuine revision A lookup was refused for the revision B order.')
  console.log('\nLot   Revision A (um)      Revision B (um)')
  for (const lot of lots) {
    const cells = ['A', 'B'].map(revision => {
      const result = assess({ ...order, lot, revision }, facts[revision], facts[lot])
      return ((result.gap?.join('..') ?? 'unknown') + ' ' + result.verdict).padEnd(21)
    })
    console.log(lot.padEnd(6) + cells.join('').trimEnd())
  }
  console.log('\nThis replay checks the retrieved records. Dimensions and acceptance limits are fictional.')
} finally {
  for (const dir of scratch) {
    const actual = realpathSync(dir)
    if (dirname(actual) === parent && /^\.local-[A-Za-z0-9]{6}$/.test(basename(actual))) {
      rmSync(actual, { recursive: true, maxRetries: 3 })
    }
  }
}
