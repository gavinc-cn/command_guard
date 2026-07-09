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
        'ps',
        'top'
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
      onParseError: 'ask'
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
