import type { Plugin } from '@opencode-ai/plugin'
import type { GuardConfig, GuardDecision, SubCommand } from './types.js'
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
      validateCommand(command)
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
      validateCommand(command)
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
 * 检查命令字符串中引号是否成对出现。
 * 若存在未闭合的引号，则视为解析错误并抛出异常。
 * @param command 原始命令字符串
 */
function validateCommand(command: string): void {
  let quoteChar: string | null = null
  for (const char of command) {
    if (quoteChar) {
      if (char === quoteChar) {
        quoteChar = null
      }
      continue
    }
    if (char === '"' || char === "'") {
      quoteChar = char
    }
  }
  if (quoteChar) {
    throw new Error(`Unbalanced quote: ${quoteChar}`)
  }
}

/**
 * 对一串子命令进行综合判断。
 * 只要有一个子命令不是 readonly，整体就不是 readonly。
 */
async function evaluateCommandChain(
  subCommands: SubCommand[],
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
