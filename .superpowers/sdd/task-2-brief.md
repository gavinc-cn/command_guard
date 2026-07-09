## Task 2: 类型定义和配置模块

**Files:**
- Create: `src/types.ts`
- Create: `src/config.ts`
- Create: `tests/config.test.ts`

**Interfaces:**
- Produces: `GuardDecision`, `SubCommand`, `GuardConfig`, `defaultConfig()`, `loadConfig()`
- Consumes: 无

- [ ] **Step 1: 写失败测试 tests/config.test.ts**

```typescript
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/config.test.ts`
Expected: FAIL，提示 `defaultConfig` / `loadConfig` 未定义。

- [ ] **Step 3: 实现 src/types.ts**

```typescript
/**
 * 单个命令的判定结果。
 * - readonly: 确认只读，可 allow
 * - writable: 确认会修改，必须 ask
 * - unknown:  无法静态判断，需 LLM 兜底或 ask
 */
export type GuardDecision = 'readonly' | 'writable' | 'unknown'

/**
 * 解析后的子命令。
 */
export interface SubCommand {
  /** 命令名，例如 "ssh" / "python" */
  command: string
  /** 参数数组 */
  args: string[]
  /** 原始子命令字符串 */
  raw: string
}

/**
 * 插件配置。
 */
export interface GuardConfig {
  /** 主 hook 名称 */
  hook: 'permission.ask' | 'tool.execute.before'
  ssh: {
    /** 白名单：ssh 远程执行的只读命令 */
    readOnlyCommands: string[]
  }
  python: {
    /** 是否允许 --version/--help */
    allowVersionAndHelp: boolean
    /** 是否对 python -c 表达式做 AST 分析 */
    analyzeExpressionAst: boolean
  }
  llm: {
    /** 是否启用 LLM 兜底 */
    enabled: boolean
    /** LLM 模型名称 */
    model: string
    /** LLM 调用超时毫秒 */
    timeoutMs: number
  }
  fallback: {
    /** 解析失败时的默认行为 */
    onParseError: 'ask'
    /** LLM 调用失败时的默认行为 */
    onLlmError: 'ask'
  }
}
```

- [ ] **Step 4: 实现 src/config.ts**

```typescript
import type { GuardConfig } from './types.js'

/**
 * 返回默认配置。每次调用都返回新对象，避免被外部修改污染。
 */
export function defaultConfig(): GuardConfig {
  return {
    hook: 'permission.ask',
    ssh: {
      readOnlyCommands: [
        'cat',
        'ls',
        'pwd',
        'echo',
        'grep',
        'find',
        'head',
        'tail',
        'wc',
        'id',
        'whoami',
        'hostname',
        'date',
        'env',
        'printenv',
        'df',
        'du',
        'stat',
        'file',
        'ps'
      ]
    },
    python: {
      allowVersionAndHelp: true,
      analyzeExpressionAst: true
    },
    llm: {
      enabled: true,
      model: 'claude-sonnet-4-6',
      timeoutMs: 5000
    },
    fallback: {
      onParseError: 'ask',
      onLlmError: 'ask'
    }
  }
}

/**
 * 合并用户配置与默认配置。采用浅合并，不修改输入对象。
 * @param userOverrides 用户提供的部分配置
 */
export function loadConfig(userOverrides: Partial<GuardConfig> = {}): GuardConfig {
  const defaults = defaultConfig()
  return {
    ...defaults,
    ...userOverrides,
    ssh: {
      ...defaults.ssh,
      ...userOverrides.ssh
    },
    python: {
      ...defaults.python,
      ...userOverrides.python
    },
    llm: {
      ...defaults.llm,
      ...userOverrides.llm
    },
    fallback: {
      ...defaults.fallback,
      ...userOverrides.fallback
    }
  }
}
```

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/config.test.ts`
Expected: PASS

---

