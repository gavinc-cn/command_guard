import type { SubCommand } from './types.js'
import { extractCommandName, SKIP_PREFIXES } from './utils.js'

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
      const tokens = tokenize(raw)
      const command = extractCommandName(tokens)
      const args = tokens.slice(commandIndex(tokens) + 1)
      return {
        command,
        args,
        raw
      }
    })
}

/**
 * 定位实际命令 token 在参数数组中的索引。
 * 会跳过常见前缀（sudo/env/time/nice），与 extractCommandName 保持一致。
 * @param tokens 已解析的 token 数组
 * @returns 命令 token 的索引；若找不到返回 -1
 */
function commandIndex(tokens: string[]): number {
  for (let i = 0; i < tokens.length; i++) {
    if (!SKIP_PREFIXES.has(tokens[i])) {
      return i
    }
  }
  return -1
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

    const matched = matchSeparator(input, i)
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
 * 尝试匹配字符串指定位置开头的命令分隔符。
 * @param input 原始命令字符串
 * @param index 当前检查的起始位置
 * @returns 匹配到的分隔符，未匹配返回 null
 */
function matchSeparator(input: string, index: number): string | null {
  const separators = ['&&', '||', '|', ';']
  for (const sep of separators) {
    if (input.startsWith(sep, index)) {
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
