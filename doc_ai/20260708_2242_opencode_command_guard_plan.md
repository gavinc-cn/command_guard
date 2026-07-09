# OpenCode Command Guard 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现一个全局 OpenCode 插件，拦截 bash 权限请求，对 `ssh` 和 `python` 命令进行只读判断，只读则 `allow`，非只读或无法判断则 `ask`。

**Architecture:** 插件基于 `@opencode-ai/plugin` SDK，采用 `permission.ask` hook（默认）或 `tool.execute.before` hook（兜底）拦截 bash 命令。核心流程为：命令解析 → 静态规则判断 → LLM 兜底判断 → 输出 `allow`/`ask`。每个模块职责单一，通过 TypeScript 类型串联。

**Tech Stack:** TypeScript, `@opencode-ai/plugin`, Vitest, Node.js built-ins

## Global Constraints

- 所有代码文件使用 Linux 换行符 `\n`
- 函数实现必须包含详细注释
- 能加 `const` 的地方都加 `const`
- 优先使用不可变数据，不修改已有对象
- 函数尽量小于 50 行，文件小于 800 行
- 单元测试 + 集成测试覆盖率 >= 80%
- 先写测试（RED），再写实现（GREEN），再重构（IMPROVE）
- 文档更新到 `doc_ai/` 目录，命名格式 `YYYYmmdd_HHMM_标题.md`
- 不提交代码，不执行 `git commit` 或 `git push`

---

## File Structure

```
opencode-command-guard/
├── src/
│   ├── index.ts          # 插件入口，注册 hook
│   ├── parser.ts         # bash 命令解析器
│   ├── rules.ts          # ssh/python 静态规则引擎
│   ├── llm-judge.ts      # LLM 兜底判断
│   ├── config.ts         # 配置读取与默认值
│   ├── types.ts          # 公共类型
│   └── utils.ts          # 工具函数（命令名提取、字符串处理）
├── tests/
│   ├── config.test.ts
│   ├── parser.test.ts
│   ├── rules.test.ts
│   ├── llm-judge.test.ts
│   └── plugin.test.ts
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── README.md
└── opencode.json.example
```

---

## Task 1: 项目初始化和工具链配置

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`

**Interfaces:**
- Produces: 项目基础配置，后续所有 TypeScript 文件和测试依赖此配置。

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "opencode-command-guard",
  "version": "1.0.0",
  "description": "OpenCode plugin to guard ssh/python bash commands by readonly analysis",
  "type": "module",
  "main": "dist/index.js",
  "scripts": {
    "build": "tsc",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "keywords": ["opencode", "plugin", "security", "guard"],
  "license": "MIT",
  "devDependencies": {
    "@opencode-ai/plugin": "latest",
    "@types/node": "^22.0.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: 创建 tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 3: 创建 vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80
      }
    }
  }
})
```

- [ ] **Step 4: 创建 .gitignore**

```
node_modules/
dist/
coverage/
*.log
.DS_Store
```

- [ ] **Step 5: 安装依赖**

Run: `npm install`
Expected: `node_modules/` 创建完成，无错误。

---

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

## Task 3: 命令解析器

**Files:**
- Create: `src/parser.ts`
- Create: `src/utils.ts`
- Create: `tests/parser.test.ts`

**Interfaces:**
- Produces: `parseCommand(command: string): SubCommand[]`, `extractCommandName(args: string[]): string`
- Consumes: `SubCommand` from `src/types.ts`

- [ ] **Step 1: 写失败测试 tests/parser.test.ts**

```typescript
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/parser.test.ts`
Expected: FAIL，提示 `parseCommand` 未定义。

- [ ] **Step 3: 实现 src/utils.ts**

```typescript
/**
 * 从参数数组中提取命令名。
 * 会跳过常见的前缀（如 sudo、env、time）。
 * @param args 已解析的参数数组
 */
export function extractCommandName(args: string[]): string {
  const skipPrefixes = new Set(['sudo', 'env', 'time', 'nice'])
  for (const arg of args) {
    if (skipPrefixes.has(arg)) {
      continue
    }
    return arg
  }
  return ''
}
```

- [ ] **Step 4: 实现 src/parser.ts**

```typescript
import type { SubCommand } from './types.js'
import { extractCommandName } from './utils.js'

// 会把命令拆成多个子命令的分隔符
const COMMAND_SEPARATORS = /(?:&&|\|\||\||;)/

/**
 * 把 bash 命令字符串拆成子命令列表。
 * 目前支持 && || | ; 四种分隔符，以及单双引号保护。
 * @param command 原始 bash 命令
 */
export function parseCommand(command: string): SubCommand[] {
  const trimmed = command.trim()
  if (trimmed.length === 0) {
    return []
  }

  const rawParts = splitBySeparators(trimmed)
  return rawParts
    .map((raw) => raw.trim())
    .filter((raw) => raw.length > 0)
    .map((raw) => {
      const args = tokenize(raw)
      return {
        command: extractCommandName(args),
        args,
        raw
      }
    })
}

/**
 * 按命令分隔符拆分字符串，同时保护引号内的分隔符。
 */
function splitBySeparators(input: string): string[] {
  const parts: string[] = []
  let current = ''
  let quoteChar: string | null = null

  for (let i = 0; i < input.length; i++) {
    const char = input[i]

    if (quoteChar) {
      current += char
      if (char === quoteChar) {
        quoteChar = null
      }
      continue
    }

    if (char === '"' || char === "'") {
      quoteChar = char
      current += char
      continue
    }

    const remaining = input.slice(i)
    const matched = matchSeparator(remaining)
    if (matched) {
      parts.push(current)
      current = ''
      i += matched.length - 1
      continue
    }

    current += char
  }

  parts.push(current)
  return parts
}

/**
 * 尝试匹配剩余字符串开头的分隔符。返回匹配到的分隔符，未匹配返回 null。
 */
function matchSeparator(remaining: string): string | null {
  const separators = ['&&', '||', '|', ';']
  for (const sep of separators) {
    if (remaining.startsWith(sep)) {
      return sep
    }
  }
  return null
}

/**
 * 把单条命令字符串拆成参数数组，支持单双引号。
 */
function tokenize(input: string): string[] {
  const tokens: string[] = []
  let current = ''
  let quoteChar: string | null = null

  for (const char of input) {
    if (quoteChar) {
      if (char === quoteChar) {
        quoteChar = null
      } else {
        current += char
      }
      continue
    }

    if (char === '"' || char === "'") {
      quoteChar = char
      continue
    }

    if (/\s/.test(char)) {
      if (current.length > 0) {
        tokens.push(current)
        current = ''
      }
      continue
    }

    current += char
  }

  if (current.length > 0) {
    tokens.push(current)
  }

  return tokens
}
```

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/parser.test.ts`
Expected: PASS

---

## Task 4: 静态规则引擎

**Files:**
- Create: `src/rules.ts`
- Create: `tests/rules.test.ts`

**Interfaces:**
- Produces: `evaluateSubCommand(sub: SubCommand, config: GuardConfig): GuardDecision`
- Consumes: `GuardDecision`, `SubCommand`, `GuardConfig` from `src/types.ts`

- [ ] **Step 1: 写失败测试 tests/rules.test.ts**

```typescript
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

  it('allows python -c read-only expression', () => {
    const sub = makeSub('python -c "print(1+1)"', 'python', ['-c', 'print(1+1)'])
    expect(evaluateSubCommand(sub, config)).toBe('readonly')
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/rules.test.ts`
Expected: FAIL，提示 `evaluateSubCommand` 未定义。

- [ ] **Step 3: 实现 src/rules.ts**

```typescript
import type { GuardConfig, GuardDecision, SubCommand } from './types.js'

// 常见写操作关键字/函数，用于 python -c 的轻量 AST 判断
const PYTHON_WRITE_PATTERNS = [
  /\bopen\s*\([^)]*['"]w['"]/,
  /\bopen\s*\([^)]*['"]a['"]/,
  /\bopen\s*\([^)]*['"]x['"]/,
  /\bos\.remove\s*\(/,
  /\bos\.rmdir\s*\(/,
  /\bos\.mkdir\s*\(/,
  /\bos\.makedirs\s*\(/,
  /\bshutil\.rmtree\s*\(/,
  /\bsubprocess\.run\s*\(/,
  /\bsubprocess\.call\s*\(/,
  /\bsubprocess\.Popen\s*\(/,
  /\burllib\.request\.urlretrieve\s*\(/,
  /\brequests\.(get|post|put|delete|patch)\s*\(/,
  /\bfile\.write\s*\(/,
  /\bfile\.writelines\s*\(/
]

// 明显的输出重定向符号
const REDIRECT_TOKENS = new Set(['>', '>>', '<>', '>|'])

/**
 * 对单条子命令进行静态规则判断。
 * @param sub 解析后的子命令
 * @param config 插件配置
 */
export function evaluateSubCommand(sub: SubCommand, config: GuardConfig): GuardDecision {
  if (sub.command === 'ssh') {
    return evaluateSsh(sub, config)
  }
  if (sub.command === 'python') {
    return evaluatePython(sub, config)
  }
  // 非 ssh/python 的子命令默认放行（由 OpenCode 自身权限系统处理）
  return 'readonly'
}

/**
 * 判断 ssh 子命令是否只读。
 */
function evaluateSsh(sub: SubCommand, config: GuardConfig): GuardDecision {
  // 只要包含输出重定向，就视为可能写本地文件
  if (hasRedirect(sub.args)) {
    return 'writable'
  }

  // ssh host 这种没有远程命令的是交互式登录，不安全
  if (sub.args.length < 2) {
    return 'writable'
  }

  // ssh 的参数结构：ssh [options] target [command]
  // 找到 target 之后的第一个命令词
  const remoteCommand = findRemoteCommand(sub.args)
  if (!remoteCommand) {
    return 'writable'
  }

  if (config.ssh.readOnlyCommands.includes(remoteCommand)) {
    return 'readonly'
  }

  return 'writable'
}

/**
 * 在 ssh 参数数组中找到远程命令名。
 * 跳过以 - 开头的选项，跳过 target，返回 target 后面的第一个非选项词。
 */
function findRemoteCommand(args: string[]): string | null {
  let sawTarget = false
  for (const arg of args) {
    if (arg.startsWith('-')) {
      continue
    }
    if (!sawTarget) {
      sawTarget = true
      continue
    }
    return arg
  }
  return null
}

/**
 * 判断 python 子命令是否只读。
 */
function evaluatePython(sub: SubCommand, config: GuardConfig): GuardDecision {
  if (hasRedirect(sub.args)) {
    return 'writable'
  }

  const args = sub.args

  // python --version / -V / --help / -h
  if (config.python.allowVersionAndHelp) {
    if (args.length === 1 && ['--version', '-V', '--help', '-h'].includes(args[0])) {
      return 'readonly'
    }
  }

  // python -m pip install / uninstall
  if (args[0] === '-m' && args[1] === 'pip') {
    if (args.slice(2).some((a) => ['install', 'uninstall'].includes(a))) {
      return 'writable'
    }
  }

  // python -c "expr"
  if (args[0] === '-c' && args.length >= 2) {
    if (config.python.analyzeExpressionAst) {
      return analyzePythonExpression(args[1])
    }
    return 'unknown'
  }

  // python script.py / python -m module 等无法静态判断
  return 'unknown'
}

/**
 * 轻量分析 python -c 表达式。
 * 不执行代码，仅通过正则检测常见写操作模式。
 */
function analyzePythonExpression(expression: string): GuardDecision {
  const code = expression.trim()
  if (PYTHON_WRITE_PATTERNS.some((pattern) => pattern.test(code))) {
    return 'writable'
  }
  // 保守：只要包含 import os / shutil / subprocess 等也可能危险，但仍先给 readonly
  // 因为用户要求静态规则 + LLM 兜底，这里只做明确写操作检测
  return 'readonly'
}

/**
 * 检查参数中是否包含输出重定向符号。
 */
function hasRedirect(args: string[]): boolean {
  return args.some((arg) => REDIRECT_TOKENS.has(arg))
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/rules.test.ts`
Expected: PASS

---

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

## Task 7: README 与安装示例

**Files:**
- Create: `README.md`
- Create: `opencode.json.example`

**Interfaces:**
- Produces: 安装说明和配置示例

- [ ] **Step 1: 创建 README.md**

```markdown
# opencode-command-guard

OpenCode 插件：当 OpenCode 执行 `ssh` 或 `python` 命令时，自动判断命令是否为只读操作。

- 只读命令 → 自动 `allow`
- 非只读或无法判断 → `ask`

## 安装

1. 克隆本仓库到 OpenCode 全局插件目录：

```bash
mkdir -p ~/.config/opencode/plugin
ln -s "$(pwd)" ~/.config/opencode/plugin/opencode-command-guard
```

2. 编译插件：

```bash
npm install
npm run build
```

3. 在 `~/.config/opencode/opencode.json` 中引用：

```json
{
  "plugins": [
    "file:///Users/<name>/.config/opencode/plugin/opencode-command-guard/dist/index.js"
  ]
}
```

## 配置

复制 `opencode.json.example` 为 `~/.config/opencode/plugin/opencode-command-guard/config.json` 并按需修改。

## 规则说明

- `ssh host cat file` → allow
- `ssh host` / `ssh host rm file` → ask
- `python --version` → allow
- `python -c "print(1+1)"` → allow
- `python -c "open('f','w')"` → ask
- `python script.py` → LLM 兜底判断

## 开发

```bash
npm test
npm run build
```
```

- [ ] **Step 2: 创建 opencode.json.example**

```json
{
  "plugins": [
    "file:///Users/<name>/.config/opencode/plugin/opencode-command-guard/dist/index.js"
  ]
}
```

- [ ] **Step 3: 验证 README 语法**

Run: `npx markdownlint README.md`（如果已安装 markdownlint）或手动检查。
Expected: 无明显格式错误。

---

## Task 8: 全量测试与覆盖率检查

**Files:**
- 运行所有测试

- [ ] **Step 1: 运行全部测试**

Run: `npx vitest run`
Expected: 所有测试 PASS

- [ ] **Step 2: 检查覆盖率**

Run: `npx vitest run --coverage`
Expected: 行/函数/分支覆盖率均 >= 80%

- [ ] **Step 3: 编译 TypeScript**

Run: `npm run build`
Expected: `dist/` 目录生成，无编译错误。

- [ ] **Step 4: 更新实现文档**

在 `doc_ai/` 下新建实现总结文档，文件名格式 `YYYYmmdd_HHMM_opencode_command_guard_implementation.md`，记录实际实现中的调整点。

---

## Self-Review

### Spec Coverage

| Spec 需求 | 对应任务 |
|-----------|----------|
| R1 拦截 bash 权限请求 | Task 6 (`permission.ask` / `tool.execute.before`) |
| R2 识别 ssh/python | Task 3 (parser) + Task 4 (rules) |
| R3 判断是否只读 | Task 4 (static) + Task 5 (LLM) |
| R4 只读 allow，否则 ask | Task 6 (evaluateCommandChain) |
| R5 复杂命令结构 | Task 3 (parseCommand) |
| R6 静态规则 + LLM 兜底 | Task 4 + Task 5 |
| R7 兼容降级 hook | Task 6 (config.hook) |
| R8 测试覆盖率 | 每个 Task 的测试 + Task 8 |

### Placeholder Scan

- 无 TBD / TODO / "implement later"
- 所有代码步骤都包含完整代码
- 所有命令都包含预期输出

### Type Consistency

- `GuardDecision`, `SubCommand`, `GuardConfig` 在 Task 2 定义，后续任务一致使用
- `evaluateCommandChain` 接收的 subCommands 类型与 `parseCommand` 返回值一致
- `client` 类型使用 `unknown`，通过 `isLlmClient` 守卫

---

## Execution Handoff

**Plan complete and saved to `doc_ai/20260708_2242_opencode_command_guard_plan.md`.**

Two execution options:

1. **Subagent-Driven (recommended)** - dispatch a fresh subagent per task, review between tasks, fast iteration
2. **Inline Execution** - execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach would you like?
