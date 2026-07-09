import { describe, it, expect } from 'vitest'
import { evaluateSubCommand } from '../src/rules.js'
import { defaultConfig } from '../src/config.js'
import type { SubCommand } from '../src/types.js'

const config = defaultConfig()

function makeSub(raw: string, command: string, args: string[]): SubCommand {
  return { raw, command, args }
}

describe('evaluateSubCommand for ssh', () => {
  it('allows ssh with whitelisted read-only command', () => {
    const sub = makeSub('ssh host cat file', 'ssh', ['host', 'cat', 'file'])
    expect(evaluateSubCommand(sub, config)).toBe('readonly')
  })

  it('asks when ssh has no remote command (interactive login)', () => {
    const sub = makeSub('ssh host', 'ssh', ['host'])
    expect(evaluateSubCommand(sub, config)).toBe('writable')
  })

  it('asks when ssh runs non-whitelisted command', () => {
    const sub = makeSub('ssh host rm file', 'ssh', ['host', 'rm', 'file'])
    expect(evaluateSubCommand(sub, config)).toBe('writable')
  })

  it('allows ssh with option that takes an argument before host', () => {
    const sub = makeSub('ssh -i key host cat file', 'ssh', ['-i', 'key', 'host', 'cat', 'file'])
    expect(evaluateSubCommand(sub, config)).toBe('readonly')
  })

  it('asks when ssh command contains redirection', () => {
    const sub = makeSub('ssh host cat file > local', 'ssh', ['host', 'cat', 'file', '>', 'local'])
    expect(evaluateSubCommand(sub, config)).toBe('writable')
  })
})

describe('evaluateSubCommand for python', () => {
  it('allows python --version', () => {
    const sub = makeSub('python --version', 'python', ['--version'])
    expect(evaluateSubCommand(sub, config)).toBe('readonly')
  })

  it('marks python -c read-only expression as unknown for LLM fallback', () => {
    const sub = makeSub('python -c "print(1+1)"', 'python', ['-c', 'print(1+1)'])
    expect(evaluateSubCommand(sub, config)).toBe('unknown')
  })

  it('asks python -c with file write', () => {
    const sub = makeSub('python -c "open(\'f\', \'w\')"', 'python', ['-c', "open('f','w')"])
    expect(evaluateSubCommand(sub, config)).toBe('writable')
  })

  it('marks python script.py as unknown for LLM', () => {
    const sub = makeSub('python script.py', 'python', ['script.py'])
    expect(evaluateSubCommand(sub, config)).toBe('unknown')
  })

  it('asks python -m pip install', () => {
    const sub = makeSub('python -m pip install requests', 'python', ['-m', 'pip', 'install', 'requests'])
    expect(evaluateSubCommand(sub, config)).toBe('writable')
  })
})

describe('evaluateSubCommand for other commands', () => {
  it('skips non-ssh/python commands', () => {
    const sub = makeSub('git status', 'git', ['status'])
    expect(evaluateSubCommand(sub, config)).toBe('readonly')
  })
})
