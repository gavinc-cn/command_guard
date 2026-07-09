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
  }
}
