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
 * @returns 当前子命令的静态判定结果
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
 * 1. 包含重定向视为写操作
 * 2. 无远程命令的交互式登录视为写操作
 * 3. 提取远程命令并匹配白名单
 * @param sub 解析后的 ssh 子命令
 * @param config 插件配置
 * @returns 当前 ssh 子命令的判定结果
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

// 已知会带参数的 SSH 短选项
const SSH_OPTIONS_WITH_VALUE = new Set(['i', 'p', 'l', 'o', 'F', 'D', 'L', 'R', 'W'])

/**
 * 在 ssh 参数数组中找到远程命令名。
 * 跳过以 - 开头的选项；对已知带参数的选项（如 -i key、-p 2222、-o Opt=Value），
 * 同时跳过该选项及其参数。支持 -p2222 这类内联值形式。
 * 跳过 target 后，返回 target 后面的第一个非选项词。
 * @param args ssh 子命令的参数数组
 * @returns 远程命令名；若找不到则返回 null
 */
function findRemoteCommand(args: string[]): string | null {
  let sawTarget = false
  let skipNext = false
  for (const arg of args) {
    if (skipNext) {
      skipNext = false
      continue
    }
    if (arg.startsWith('-')) {
      const option = arg.slice(1)
      // 短选项且已知带参数：-i key、-p 2222 等（参数在下一个 token）
      if (SSH_OPTIONS_WITH_VALUE.has(option)) {
        skipNext = true
      } else if (SSH_OPTIONS_WITH_VALUE.has(option[0]) && option.length > 1) {
        // 内联值：-p2222、-oOpt=Value、-ikey 等，只需跳过当前 token
      }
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
 * 依次检查：重定向、--version/--help、-m pip install/uninstall、-c 表达式。
 * @param sub 解析后的 python 子命令
 * @param config 插件配置
 * @returns 当前 python 子命令的判定结果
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
 * @param expression python -c 后面的表达式字符串
 * @returns 当前表达式的判定结果
 */
function analyzePythonExpression(expression: string): GuardDecision {
  const code = expression.trim()
  if (PYTHON_WRITE_PATTERNS.some((pattern) => pattern.test(code))) {
    return 'writable'
  }
  // 未命中任何已知写模式时，保守地标记为 unknown，交给 LLM 兜底
  return 'unknown'
}

/**
 * 检查参数中是否包含输出重定向符号。
 * @param args 子命令的参数数组
 * @returns 若包含重定向符号则返回 true
 */
function hasRedirect(args: string[]): boolean {
  return args.some((arg) => REDIRECT_TOKENS.has(arg))
}
