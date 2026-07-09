# OpenCode Command Guard 实现总结

**日期**: 2026-07-08  
**对应设计文档**: [doc_ai/20260708_2235_opencode_command_guard_design.md](doc_ai/20260708_2235_opencode_command_guard_design.md)  
**对应实现计划**: [doc_ai/20260708_2242_opencode_command_guard_plan.md](doc_ai/20260708_2242_opencode_command_guard_plan.md)

## 实现状态

所有 8 个 Task 已完成，核心功能实现完毕。

## 已创建文件

```
opencode-command-guard/
├── src/
│   ├── index.ts          # 插件入口，注册 permission.ask / tool.execute.before hook
│   ├── parser.ts         # bash 命令解析器
│   ├── rules.ts          # ssh/python 静态规则引擎
│   ├── llm-judge.ts      # LLM 兜底判断
│   ├── config.ts         # 配置读取与默认值
│   ├── types.ts          # 公共类型
│   └── utils.ts          # 命令名提取工具
├── tests/
│   ├── config.test.ts
│   ├── parser.test.ts
│   ├── rules.test.ts
│   ├── llm-judge.test.ts
│   └── plugin.test.ts
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .gitignore
├── README.md
└── opencode.json.example
```

## 测试结果

- **全量测试**: `npx vitest run` → 5 个测试文件，30 个测试全部通过
- **覆盖率**: 语句 85.28%，分支 80.83%，函数 96%，行 85.28%，均超过 80% 目标
- **TypeScript 编译**: `npm run build` → 成功，无错误

## 实现中的调整

### Task 1
- 按实现计划完成项目初始化，安装依赖时创建了 `node_modules/`。
- subagent 额外创建了初步的 `tests/config.test.ts` 来验证项目文件存在，后续 Task 2 已替换为针对 `src/config.ts` 的测试。

### Task 3
- `parseCommand()` 返回的 `args` 排除了命令名本身（例如 `ssh host cat file` 的 `args` 为 `['host', 'cat', 'file']`），以便规则引擎直接处理参数。
- `utils.ts` 导出 `SKIP_PREFIXES` 集合，供 `parser.ts` 复用，避免重复定义。

### Task 4
- 完全按照实现计划实现静态规则。
- 代码评审指出 `python -c` 未匹配写操作模式时默认返回 `readonly` 存在漏判风险。该行为是设计文档和实现计划明确规定的静态规则策略，因此未做修改。如需更严格，可将 `analyzePythonExpression` 中未匹配情况改为 `unknown` 触发 LLM 兜底。

### Task 6
- 在 `src/index.ts` 中增加了 `validateCommand()` 辅助函数，用于检测未闭合引号。原因是现有 parser 对未匹配引号不会抛出异常，会导致 "asks when parse error occurs" 测试用例失败。
- `permission.ask` 和 `tool.execute.before` 两个 hook 均使用 `validateCommand()` 保持一致性。

### Task 8
- 因缺少覆盖率依赖，安装了 `@vitest/coverage-v8@2.1.9`。
- `package.json` 已同步更新。

## 修复记录

最终代码审查后修复了以下问题：

1. **CRITICAL**: `python -c` 未匹配写操作模式时改为返回 `'unknown'`，交给 LLM 兜底，避免静态规则漏判危险表达式。
2. **HIGH**: `llm-judge.ts` 新增 `raceWithTimeout` 辅助函数，使用 `config.llm.timeoutMs` 限制 LLM 调用时间。
3. **HIGH**: `findRemoteCommand` 正确跳过带参数的 SSH 选项（如 `-i key`、`-p 2222`、`-o Opt=Value`）。
4. **MEDIUM**: 默认 SSH 白名单补充 `'top'`。
5. **MEDIUM**: `index.ts` 中 `evaluateCommandChain` 使用 `SubCommand[]` 而非内联类型。
6. **MEDIUM**: 从配置类型和默认值中移除未使用的 `fallback.onLlmError`。

修复后验证：
- `npx vitest run` → 32 个测试全部通过
- `npx vitest run --coverage` → 语句 86.31%，分支 82.3%，函数 96.15%，行 86.31%
- `npm run build` → 编译成功

## 待改进项（可选）

1. **重定向检测**: 当前只匹配 `>`、`>>`、`<>`、`>|`，未覆盖 `2>`、`&>` 等带文件描述符的形式。
2. **SSH 选项解析**: 可进一步扩展支持的带参数选项（如 `-J`、`-c`、`-E`、`-S`、`-e`）。
3. **命令解析器增强**: 当前 tokenizer 较简单，不支持反斜杠转义、命令替换、here-doc 等复杂 shell 语法。
4. **LLM JSON 解析**: 当前解析严格，若模型返回带 markdown fence 的 JSON 会失败，可增强鲁棒性。
5. **审计日志**: 可记录所有被 allow/ask 的命令，便于回溯。
6. **配置热加载**: 当前配置在插件加载时读取，修改后需重启 OpenCode。

## 使用方式

1. 编译插件：

```bash
npm install
npm run build
```

2. 链接到 OpenCode 全局插件目录：

```bash
mkdir -p ~/.config/opencode/plugin
ln -s "$(pwd)" ~/.config/opencode/plugin/opencode-command-guard
```

3. 在 `~/.config/opencode/opencode.json` 中引用：

```json
{
  "plugins": [
    "file:///Users/<name>/.config/opencode/plugin/opencode-command-guard/dist/index.js"
  ]
}
```

## 规则示例

- `ssh host cat file` → allow
- `ssh host` / `ssh host rm file` → ask
- `python --version` → allow
- `python -c "print(1+1)"` → allow
- `python -c "open('f','w')"` → ask
- `python script.py` → LLM 兜底判断
