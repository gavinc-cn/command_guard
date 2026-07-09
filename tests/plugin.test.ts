import { describe, it, expect, vi } from 'vitest'
import plugin from '../src/index.js'
import type { GuardConfig } from '../src/types.js'

const config: GuardConfig = {
  hook: 'permission.ask',
  ssh: { readOnlyCommands: ['cat', 'ls'] },
  python: { allowVersionAndHelp: true, analyzeExpressionAst: true },
  llm: { enabled: false, model: 'test', timeoutMs: 100 },
  fallback: { onParseError: 'ask' }
}

async function createHooks() {
  const ctx = {
    client: null,
    project: {},
    directory: '/tmp',
    worktree: '/tmp'
  }
  return plugin(ctx, config)
}

describe('permission.ask hook', () => {
  it('allows read-only ssh command', async () => {
    const hooks = await createHooks()
    const output = { status: 'ask' as const }
    await hooks['permission.ask'](
      { permission: 'bash', metadata: { command: 'ssh host cat file' }, patterns: [] },
      output
    )
    expect(output.status).toBe('allow')
  })

  it('asks for writable ssh command', async () => {
    const hooks = await createHooks()
    const output = { status: 'ask' as const }
    await hooks['permission.ask'](
      { permission: 'bash', metadata: { command: 'ssh host rm file' }, patterns: [] },
      output
    )
    expect(output.status).toBe('ask')
  })

  it('skips non-bash permissions', async () => {
    const hooks = await createHooks()
    const output = { status: 'ask' as const }
    await hooks['permission.ask'](
      { permission: 'read_file', metadata: {}, patterns: [] },
      output
    )
    expect(output.status).toBe('ask')
  })

  it('asks when parse error occurs', async () => {
    const hooks = await createHooks()
    const output = { status: 'ask' as const }
    await hooks['permission.ask'](
      { permission: 'bash', metadata: { command: "unmatched 'quote" }, patterns: [] },
      output
    )
    expect(output.status).toBe('ask')
  })
})
