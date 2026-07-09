## Task 6: 插件入口和 hook 注册

**Files:**
- Create: `src/index.ts`
- Create: `tests/plugin.test.ts`

**Interfaces:**
- Produces: 默认导出 Plugin 函数
- Consumes: `parseCommand` from `src/parser.ts`, `evaluateSubCommand` from `src/rules.ts`, `evaluateWithLlm` from `src/llm-judge.ts`, `loadConfig` from `src/config.ts`

- [ ] **Step 1: 写失败测试 tests/plugin.test.ts**

```typescript
import { describe, it, expect, vi } from 'vitest'
import plugin from '../src/index.js'
import type { GuardConfig } from '../src/types.js'

const config: GuardConfig = {
  hook: 'permission.ask',
  ssh: { readOnlyCommands: ['cat', 'ls'] },
  python: { allowVersionAndHelp: true, analyzeExpressionAst: true },
  llm: { enabled: false, model: 'test', timeoutMs: 100 },
  fallback: { onParseError: 'ask', onLlmError: 'ask' }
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/plugin.test.ts`
Expected: FAIL，提示默认导出未定义。

- [ ] **Step 3: 实现 src/index.ts**

```typescript
import type { Plugin } from '@opencode-ai/plugin'
import type { GuardConfig, GuardDecision } from './types.js'
import { loadConfig } from './config.js'
import { parseCommand } from './parser.js'
import { evaluateSubCommand } from './rules.js'
import { evaluateWithLlm } from './llm-judge.js'

/**
 * OpenCode Command Guard 插件入口。
 * @param ctx OpenCode 插件上下文
 * @param userConfig 可选的用户配置（测试时注入）
 */
const commandGuardPlugin: Plugin = async (ctx, userConfig?: Partial<GuardConfig>) => {
  const config = loadConfig(userConfig)

  const permissionAskHook = async (input: Record<string, unknown>, output: { status: string }) => {
    if (input.permission !== 'bash') {
      return
    }

    const command = extractCommand(input)
    if (!command) {
      output.status = 'ask'
      return
    }

    try {
      const subCommands = parseCommand(command)
      const decision = await evaluateCommandChain(subCommands, config, ctx.client)
      if (decision === 'readonly') {
        output.status = 'allow'
      } else {
        output.status = 'ask'
      }
    } catch {
      // 解析或判断过程中出现任何异常，保守 ask
      output.status = config.fallback.onParseError === 'ask' ? 'ask' : output.status
    }
  }

  const toolExecuteBeforeHook = async (input: Record<string, unknown>, output: { args: { command: string } }) => {
    if (input.tool !== 'bash') {
      return
    }

    const args = output.args || (input.args as { command?: string })
    const command = args?.command || ''

    try {
      const subCommands = parseCommand(command)
      const decision = await evaluateCommandChain(subCommands, config, ctx.client)
      if (decision !== 'readonly') {
        throw new Error(`Command guard blocked non-readonly command: ${command}`)
      }
    } catch {
      throw new Error(`Command guard failed to validate command: ${command}`)
    }
  }

  if (config.hook === 'tool.execute.before') {
    return { 'tool.execute.before': toolExecuteBeforeHook }
  }

  return { 'permission.ask': permissionAskHook }
}

/**
 * 从 permission.ask 输入中提取命令字符串。
 */
function extractCommand(input: Record<string, unknown>): string {
  const metadata = input.metadata as Record<string, unknown> | undefined
  if (metadata && typeof metadata.command === 'string') {
    return metadata.command
  }
  const patterns = input.patterns
  if (Array.isArray(patterns) && patterns.length > 0 && typeof patterns[0] === 'string') {
    return patterns[0]
  }
  return ''
}

/**
 * 对一串子命令进行综合判断。
 * 只要有一个子命令不是 readonly，整体就不是 readonly。
 */
async function evaluateCommandChain(
  subCommands: Array<{ command: string; args: string[]; raw: string }>,
  config: GuardConfig,
  client: unknown
): Promise<GuardDecision> {
  for (const sub of subCommands) {
    const staticDecision = evaluateSubCommand(sub, config)

    if (staticDecision === 'writable') {
      return 'writable'
    }

    if (staticDecision === 'unknown') {
      const llmDecision = await evaluateWithLlm(sub.raw, config, client)
      if (llmDecision !== 'readonly') {
        return llmDecision === 'writable' ? 'writable' : 'unknown'
      }
    }
  }
  return 'readonly'
}

export default commandGuardPlugin
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/plugin.test.ts`
Expected: PASS

---

