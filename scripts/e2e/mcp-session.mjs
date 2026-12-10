/**
 * Minimal MCP stdio client session for the e2e smoke suite: JSON-RPC
 * request/response correlation over the child process pipes, with the
 * pending-request rejection on stderr-bounded exit diagnostics.
 */
export async function waitForExit(child, timeoutMs) {
  if (child.exitCode !== null) return true
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.off('exit', onExit)
      resolve(false)
    }, timeoutMs)
    const onExit = () => {
      clearTimeout(timer)
      resolve(true)
    }
    child.once('exit', onExit)
  })
}

export class McpSession {
  constructor(child) {
    this.child = child
    this.buffer = ''
    this.nextId = 1
    this.pending = new Map()
    this.stderr = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => this.onData(chunk))
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      this.stderr = `${this.stderr}${chunk}`.slice(-4_000)
    })
    child.once('exit', (code) => {
      for (const { reject, timer } of this.pending.values()) {
        clearTimeout(timer)
        reject(new Error(`MCP server exited with code ${code}\n${this.stderr}`))
      }
      this.pending.clear()
    })
  }

  onData(chunk) {
    this.buffer += chunk
    let newline = this.buffer.indexOf('\n')
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).trim()
      this.buffer = this.buffer.slice(newline + 1)
      if (line !== '') this.onMessage(line)
      newline = this.buffer.indexOf('\n')
    }
  }

  onMessage(line) {
    let message
    try {
      message = JSON.parse(line)
    } catch {
      return
    }
    const entry = this.pending.get(message.id)
    if (!entry) return
    this.pending.delete(message.id)
    clearTimeout(entry.timer)
    if (message.error) {
      entry.reject(
        new Error(`MCP error ${message.error.code}: ${message.error.message}`),
      )
    } else {
      entry.resolve(message.result)
    }
  }

  send(message) {
    this.child.stdin.write(`${JSON.stringify(message)}\n`)
  }

  request(method, params) {
    const id = this.nextId
    this.nextId += 1
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`MCP request ${method} timed out\n${this.stderr}`))
      }, 15_000)
      this.pending.set(id, { resolve, reject, timer })
      try {
        this.send({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) })
      } catch (error) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error)
      }
    })
  }

  async close() {
    this.child.stdin.end()
    const exited = await waitForExit(this.child, 500)
    if (!exited) {
      this.child.kill('SIGTERM')
      if (!(await waitForExit(this.child, 2_000))) this.child.kill('SIGKILL')
    }
  }
}
