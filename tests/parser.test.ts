import { describe, it, expect } from 'vitest'
import { parseCommand } from '../src/parser.js'

describe('parseCommand', () => {
  it('parses a simple ssh command', () => {
    const subs = parseCommand('ssh host cat file')
    expect(subs).toHaveLength(1)
    expect(subs[0].command).toBe('ssh')
    expect(subs[0].args).toEqual(['host', 'cat', 'file'])
  })

  it('splits commands by &&', () => {
    const subs = parseCommand('ssh host ls && python --version')
    expect(subs).toHaveLength(2)
    expect(subs[0].command).toBe('ssh')
    expect(subs[1].command).toBe('python')
  })

  it('splits commands by pipe', () => {
    const subs = parseCommand('cat file | python -c "print(len(data))"')
    expect(subs).toHaveLength(2)
    expect(subs[0].command).toBe('cat')
    expect(subs[1].command).toBe('python')
  })

  it('preserves quoted strings', () => {
    const subs = parseCommand('python -c "print(\'hello world\')"')
    expect(subs[0].args).toEqual(['-c', "print('hello world')"])
  })

  it('returns empty array for empty command', () => {
    expect(parseCommand('')).toEqual([])
  })

  it('trims whitespace around subcommands', () => {
    const subs = parseCommand('  ssh host ls  ;  python --version  ')
    expect(subs[0].raw).toBe('ssh host ls')
    expect(subs[1].raw).toBe('python --version')
  })
})
