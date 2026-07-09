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

