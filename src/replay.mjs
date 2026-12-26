import { buildBox } from '@knolo/box'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withReader, localEnv } from './mcp.mjs'

export const root = fileURLToPath(new URL('../', import.meta.url))
const cli = join(root, 'node_modules/@knolo/cli/bin/knolo.mjs')
const load = file => JSON.parse(readFileSync(file, 'utf8'))
const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex')
export const lots = ['P17', 'P23', 'P31', 'P44', 'P52']
const queries = [
  ['A', 'drawing-a', 'JIG8'], ['B', 'drawing-b', 'JIG8'],
  ...lots.map(id => [id, 'lots', id])
]
const images = [...new Set(queries.map(([, id]) => id))]
const principal = 'box:reader'

function receipt(home, ...args) {
  return JSON.parse(execFileSync(process.execPath, [cli, 'receipt', ...args], {
    cwd: home, env: localEnv(home), timeout: 15000, windowsHide: true, encoding: 'utf8'
  }))
}

// Only copy the seven named records. Never scan a user's home or index a whole checkout.
async function build(home) {
  const inputs = join(home, 'inputs')
  const pins = {}
  for (const id of images) {
    const dir = join(inputs, id)
    mkdirSync(dir, { recursive: true })
    for (const [, pack, query] of queries) {
      if (pack !== id) continue
      const filename = query.toLowerCase() + '.txt'
      const text = readFileSync(join(root, 'sources', id, filename), 'utf8').replace(/\r\n/g, '\n')
      writeFileSync(join(dir, filename), text, { flag: 'wx' })
    }
    const output = join(home, id)
    const result = await buildBox({
      output, grokHome: inputs, agents: ['reader'], agentId: 'reader',
      scopes: { files: { roots: [dir] }, skills: { roots: [] }, memory: { roots: [] }, transcripts: { roots: [] } }
    })
    assert.deepEqual(result.skipped, [])
    assert.deepEqual(Object.keys(result.scopes), ['files'])
    const { sha256, stateRoot } = result.scopes.files
    pins[id] = { sha256, stateRoot }
    copyFileSync(join(output, 'files.v5'), join(home, id + '.v5'))
    if (id === images[0]) copyFileSync(join(output, 'policy.json'), join(home, 'policy.json'))
    assert.deepEqual(load(join(output, 'policy.json')), load(join(home, 'policy.json')))
  }
  save(join(home, 'pins.json'), pins)
}

async function retrieve(home, folder, pins) {
  const cfg = join(home, 'reader.json')
  save(cfg, {
    agentId: 'reader', sessionId: 'clearance-check', auditDir: join(home, 'audit'),
    mounts: images.map(id => ({
      id, ...pins[id], path: join(folder, id + '.v5'),
      policyPath: join(folder, 'policy.json'), agents: ['reader'], principal
    }))
  })
  return withReader(cfg, home, async call => {
    const { results } = await call('knolo_verify', {})
    assert.equal(results.length, images.length)
    for (const { imageId, byteSha256, stateRoot, valid } of results) {
      assert.equal(valid, true)
      assert.deepEqual(pins[imageId], { sha256: byteSha256, stateRoot })
    }
    const answers = {}
    for (const [key, imageId, query] of queries) {
      const { hits } = await call('knolo_search', { query, imageIds: [imageId], limit: 3 })
      assert.equal(hits.length, 1, 'Expected one record for ' + key)
      const hit = hits[0]
      assert.equal(hit.imageId, imageId)
      assert.equal(hit.stateRoot, pins[imageId].stateRoot)
      const { objectId, stateRoot, receiptId } = hit
      const got = await call('knolo_get', { imageId, objectId, stateRoot })
      assert.equal(got.stateRoot, stateRoot)
      assert.equal(got.objectId, objectId)
      assert.equal(got.content, hit.excerpt, 'Need the complete object in the returned span')
      const body = got.content.split('\n\n').slice(1).join('\n\n')
      const fact = JSON.parse(body)
      assert.equal(fact.part, 'JIG8')
      assert.equal(imageId === 'lots' ? fact.lot : fact.revision, key)
      answers[key] = { imageId, query, objectId, receiptId, fact }
    }
    return answers
  })
}

// A valid receipt for a different query against the same image is still the wrong evidence.
export function bind(bundle, answer, pin) {
  const r = bundle.receipt
  assert.equal(r.imageId, answer.imageId)
  assert.equal(r.query, answer.query)
  assert.equal(r.byteSha256, pin.sha256)
  assert.equal(r.stateRoot, pin.stateRoot)
  assert.equal(r.authorization.decision, 'allow')
  assert.equal(bundle.principal, principal)
  assert.equal(r.returned.length, 1)
  assert.equal(r.returned[0].objectId, answer.objectId)
}

export async function replay(home, folder, fresh) {
  if (fresh) await build(home)
  const pins = load(join(folder, 'pins.json'))
  for (const id of images) assert.equal(hash(join(folder, id + '.v5')), pins[id].sha256)
  const answers = await retrieve(home, folder, pins)
  const output = {}
  for (const [key, id] of queries) {
    const image = join(folder, id + '.v5')
    const bundlePath = join(folder, key + '.receipt.json')
    if (fresh) {
      const result = receipt(home, 'export', answers[key].receiptId,
        '--config', join(home, 'reader.json'), '--out', bundlePath)
      assert.equal(result.ok, true)
    }
    const verify = receipt(home, 'verify', bundlePath, '--pack', image)
    const cite = receipt(home, 'cite', bundlePath, '--pack', image)
    assert.equal(verify.ok, true)
    assert.equal(verify.decision, 'allow')
    assert.equal(verify.integrity, 'record-and-replay')
    assert.equal(cite.bundleSha256, 'sha256-' + hash(bundlePath))
    assert.deepEqual(cite.pack, { byteSha256: pins[id].sha256, stateRoot: pins[id].stateRoot })
    const bundle = load(bundlePath)
    bind(bundle, answers[key], pins[id])
    assert.equal(bundle.receipt.receiptId, verify.receiptId)
    if (fresh) assert.equal(verify.receiptId, answers[key].receiptId)
    output[key] = { verify, cite }
  }
  if (fresh) save(join(folder, 'checks.json'), output)
  else assert.deepEqual(output, load(join(folder, 'checks.json')), 'Published CLI output has drifted')
  return {
    pins,
    facts: Object.fromEntries(queries.map(([k]) => [k, answers[k].fact])),
    evidence: Object.fromEntries(queries.map(([k]) => [k, {
      image: answers[k].imageId, query: answers[k].query, objectId: answers[k].objectId,
      receiptId: output[k].verify.receiptId, bundle: output[k].cite.bundleSha256
    }]))
  }
}

export const publicFiles = ['pins.json', 'policy.json', 'checks.json',
  ...images.map(id => id + '.v5'), ...queries.map(([key]) => key + '.receipt.json')]
