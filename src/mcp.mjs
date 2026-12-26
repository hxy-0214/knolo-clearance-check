import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const server = fileURLToPath(new URL('../node_modules/@knolo/mcp/bin/knolo-mcp.mjs', import.meta.url))

// The server and CLI see an isolated home. Only the three local images are mounted.
export function localEnv(home) {
  const env = { HOME: home, USERPROFILE: home, TMP: home, TEMP: home, TMPDIR: home }
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot
  return env
}

// One request at a time. Wait for a response before closing stdin.
export async function withReader(config, home, read) {
  const child = spawn(process.execPath, [server, '--config', config], {
    cwd: home, env: localEnv(home), windowsHide: true, timeout: 30000
  })
  const closed = once(child, 'close')
  let stderr = ''
  child.stderr.setEncoding('utf8').on('data', x => { stderr += x })
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  let nextId = 1
  async function request(method, params) {
    const id = nextId++
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    for (;;) {
      const { done, value } = await lines.next()
      if (done) throw Error('MCP closed before replying to ' + method + '\n' + stderr)
      const msg = JSON.parse(value)
      if (msg.id === undefined) continue
      assert.equal(msg.id, id)
      if (msg.error) throw Error(msg.error.message)
      if (msg.result.isError) throw Error(msg.result.content[0].text)
      return msg.result
    }
  }
  try {
    const hello = await request('initialize', {
      protocolVersion: '2025-06-18', capabilities: {},
      clientInfo: { name: 'clearance-check', version: '1.0.0' }
    })
    assert.equal(hello.serverInfo.name, 'knolo')
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
    const result = await read(async (name, args) =>
      (await request('tools/call', { name, arguments: args })).structuredContent)
    child.stdin.end()
    const [exit] = await closed
    assert.equal(exit, 0, stderr)
    return result
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill()
    await closed
  }
}
