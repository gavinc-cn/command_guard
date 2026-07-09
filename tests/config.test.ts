import { describe, it, expect } from 'vitest'
import { defaultConfig, loadConfig } from '../src/config.js'

describe('defaultConfig', () => {
  it('returns a config with permission.ask as default hook', () => {
    const config = defaultConfig()
    expect(config.hook).toBe('permission.ask')
  })

  it('includes ssh readOnlyCommands whitelist', () => {
    const config = defaultConfig()
    expect(config.ssh.readOnlyCommands).toContain('cat')
    expect(config.ssh.readOnlyCommands).toContain('ls')
  })

  it('has llm enabled by default', () => {
    const config = defaultConfig()
    expect(config.llm.enabled).toBe(true)
  })
})

describe('loadConfig', () => {
  it('merges user overrides on top of defaults', () => {
    const user = { llm: { enabled: false } }
    const config = loadConfig(user)
    expect(config.llm.enabled).toBe(false)
    expect(config.hook).toBe('permission.ask')
  })

  it('does not mutate the default config', () => {
    const before = defaultConfig()
    loadConfig({ hook: 'tool.execute.before' })
    const after = defaultConfig()
    expect(after.hook).toBe('permission.ask')
  })
})
