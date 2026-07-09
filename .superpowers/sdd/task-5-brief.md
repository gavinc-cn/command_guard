## Task 5: LLM 兜底判断器

**Files:**
- Create: `src/llm-judge.ts`
- Create: `tests/llm-judge.test.ts`

**Interfaces:**
- Produces: `evaluateWithLlm(command: string, config: GuardConfig, client?: unknown): Promise<GuardDecision>`
- Consumes: `GuardConfig`, `GuardDecision` from `src/types.ts`

- [ ] **Step 1: 写失败测试 tests/llm-judge.test.ts**

```typescript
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/llm-judge.test.ts`
Expected: FAIL，提示 `evaluateWithLlm` 未定义。

- [ ] **Step 3: 实现 src/llm-judge.ts**

```typescript
import type { GuardConfig, GuardDecision } from './types.js'

/**
 * 使用 LLM 判断命令是否只读。
 * @param command 原始命令字符串
 * @param config 插件配置
 * @param client OpenCode SDK client，可选；未提供时视为无法判断
 */
export async function evaluateWithLlm(
  command: string,
  config: GuardConfig,
  client?: unknown
): Promise<GuardDecision> {
  if (!config.llm.enabled) {
    return 'writable'
  }

  if (!isLlmClient(client)) {
    return 'writable'
  }

  try {
    const response = await client.messages.create({
      model: config.llm.model,
      max_tokens: 256,
      messages: [
        { role: 'user', content: buildPrompt(command) }
      ]
    })

    const text = extractText(response)
    if (!text) {
      return 'writable'
    }

    const parsed = JSON.parse(text)
    if (parsed.readonly === true) {
      return 'readonly'
    }
    return 'writable'
  } catch {
    // 任何异常都保守 ask
    return 'writable'
  }
}

/**
 * 构建发送给 LLM 的 prompt。
 */
function buildPrompt(command: string): string {
  return `请判断以下 bash 命令是否为只读操作（不会修改文件系统、不会修改远程系统状态、不会安装/卸载/删除任何内容）。

命令：${command}

请只返回 JSON，格式如下：
{"readonly": true, "reason": "简短原因"}
或
{"readonly": false, "reason": "简短原因"}`
}

/**
 * 从 LLM 响应中提取文本内容。
 */
function extractText(response: unknown): string | null {
  if (!response || typeof response !== 'object') {
    return null
  }
  const r = response as Record<string, unknown>
  if (typeof r.content === 'string') {
    return r.content
  }
  if (Array.isArray(r.content)) {
    const first = r.content[0]
    if (first && typeof first === 'object' && typeof (first as Record<string, unknown>).text === 'string') {
      return (first as Record<string, unknown>).text as string
    }
  }
  return null
}

/**
 * 类型守卫：检查对象是否为可调用 messages.create 的 client。
 */
function isLlmClient(client: unknown): client is {
  messages: { create: (params: Record<string, unknown>) => Promise<unknown> }
} {
  if (!client || typeof client !== 'object') {
    return false
  }
  const c = client as Record<string, unknown>
  const messages = c.messages
  if (!messages || typeof messages !== 'object') {
    return false
  }
  const create = (messages as Record<string, unknown>).create
  return typeof create === 'function'
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/llm-judge.test.ts`
Expected: PASS

---

