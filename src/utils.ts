/**
 * 会被 extractCommandName 跳过的常见前缀集合。
 */
export const SKIP_PREFIXES = new Set(['sudo', 'env', 'time', 'nice'])

/**
 * 从参数数组中提取命令名。
 * 会跳过常见的前缀（如 sudo、env、time）。
 * @param args 已解析的参数数组
 */
export function extractCommandName(args: string[]): string {
  for (const arg of args) {
    if (SKIP_PREFIXES.has(arg)) {
      continue
    }
    return arg
  }
  return ''
}
