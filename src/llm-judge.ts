import type { GuardConfig, GuardDecision } from './types.js'

/**
 * 使用 LLM 判断命令是否只读。
 * 当 LLM 被禁用、client 不可用、调用失败或返回无法解析的内容时，
 * 保守地返回 'writable'，避免在未经确认的情况下放行可能修改系统的命令。
 * @param command 原始命令字符串
 * @param config 插件配置
 * @param client OpenCode SDK client，可选；未提供或格式不正确时视为无法判断
 * @returns 命令的判定结果：'readonly' 表示只读，'writable' 表示可能修改系统或无法判断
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
    const response = await raceWithTimeout(
      client.messages.create({
        model: config.llm.model,
        max_tokens: 256,
        messages: [
          { role: 'user', content: buildPrompt(command) }
        ]
      }),
      config.llm.timeoutMs
    )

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
 * 要求 LLM 仅返回固定格式的 JSON，避免多余解释导致解析失败。
 * @param command 需要判断的原始命令字符串
 * @returns 发送给 LLM 的 prompt 文本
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
 * 将目标 Promise 与超时 Promise 竞速，并在竞速结束后清理定时器。
 * 无论 LLM 调用先完成还是超时先触发，都会清除 pending 的 timeout，避免资源泄漏。
 * @param promise 需要限时的目标 Promise
 * @param ms 超时毫秒数
 * @returns 目标 Promise 的解析结果
 */
function raceWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('LLM timeout')), ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }
  })
}

/**
 * 从 LLM 响应中提取文本内容。
 * 支持两种常见响应格式：
 * 1. response.content 为字符串
 * 2. response.content 为数组，数组首元素包含 text 字段
 * @param response LLM 原始响应对象
 * @returns 提取到的文本内容；无法提取时返回 null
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
 * @param client 待检查的对象
 * @returns 如果对象包含 messages.create 函数则返回 true，否则返回 false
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
