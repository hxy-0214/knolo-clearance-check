import { readFileSync } from 'node:fs'
import { assess } from './clearance.mjs'

// The browser gets a snapshot. Only the Node replay runs the Knolo verifier.
export function viewModel(replay, lots) {
  const { facts } = replay
  const drawings = ['A', 'B']
  const rows = lots.map(lot => ({
    lot,
    results: Object.fromEntries(drawings.map(revision => [
      revision, assess({ part: 'JIG8', revision, lot }, facts[revision], facts[lot])
    ]))
  }))
  const bundles = Object.fromEntries(Object.keys(replay.evidence).map(key => [
    key, readFileSync(new URL('../evidence/' + key + '.receipt.json', import.meta.url), 'utf8')
  ]))
  return { ...replay, rows, bundles }
}

export function render(model) {
  const file = new URL('./preview.html', import.meta.url)
  const escaped = JSON.stringify(model).replaceAll('<', '\\u003c')
  return readFileSync(file, 'utf8').replaceAll('\r\n', '\n').replace('/* __DATA__ */', () => escaped)
}
