import { describe, it, expect } from 'vitest'
import { evaluateWithLlm } from '../src/llm-judge.js'
import { defaultConfig } from '../src/config.js'

const config = defaultConfig()

describe('evaluateWithLlm', () => {
  it('returns readonly when LLM says readonly', async () => {
    const client = makeClient({ readonly: true })
    const result = await evaluateWithLlm('python script.py', config, client)
    expect(result).toBe('readonly')
  })

  it('returns writable when LLM says not readonly', async () => {
    const client = makeClient({ readonly: false })
    const result = await evaluateWithLlm('python script.py', config, client)
    expect(result).toBe('writable')
  })

  it('returns writable when LLM call times out', async () => {
    const cfg = { ...config, llm: { ...config.llm, timeoutMs: 10 } }
    const client = {
      messages: {
        create: async () => new Promise(() => { /* never resolves */ })
      }
    }
    const result = await evaluateWithLlm('python script.py', cfg, client)
    expect(result).toBe('writable')
  })

  it('returns writable on LLM error', async () => {
    const client = {
      messages: {
        create: async () => {
          throw new Error('timeout')
        }
      }
    }
    const result = await evaluateWithLlm('python script.py', config, client)
    expect(result).toBe('writable')
  })

  it('returns writable when LLM returns invalid JSON', async () => {
    const client = makeClient('not json')
    const result = await evaluateWithLlm('python script.py', config, client)
    expect(result).toBe('writable')
  })

  it('returns writable when LLM is disabled', async () => {
    const cfg = { ...config, llm: { ...config.llm, enabled: false } }
    const result = await evaluateWithLlm('python script.py', cfg, makeClient({ readonly: true }))
    expect(result).toBe('writable')
  })
})

function makeClient(response: { readonly: boolean } | string) {
  const content = typeof response === 'string' ? response : JSON.stringify(response)
  return {
    messages: {
      create: async () => ({
        content: [{ type: 'text', text: content }]
      })
    }
  }
}
