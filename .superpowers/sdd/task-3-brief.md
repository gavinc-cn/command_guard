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

