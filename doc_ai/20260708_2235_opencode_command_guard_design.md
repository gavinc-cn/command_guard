# OpenCode Command Guard 插件设计方案

**日期**: 2026-07-08  
**文档类型**: 设计规范  
**对应需求**: 开发一个 OpenCode 插件，当 OpenCode 使用 `ssh` 或 `python` 命令时，检查命令是否只读；只读则自动 `allow`，非只读或无法判断则 `ask`。

## 1. 背景与目标

在 AI 编码助手（OpenCode）自动执行 bash 命令的场景下，`ssh` 和 `python` 属于高风险命令：

- `ssh` 可以登录到远程服务器并执行任意操作；
- `python` 可以运行任意脚本，读写本地文件、网络请求、系统调用等。

本插件目标是在 OpenCode 即将执行这类命令时，自动判断其是否为**只读操作**（不会修改文件系统、不会修改远程系统状态），从而：

- **只读命令** → 自动 `allow`，减少无意义的权限弹窗；
- **非只读命令** → 触发 `ask`，让用户确认；
- **无法判断** → 保守 `ask`，不冒风险。

## 2. 核心需求

| 编号 | 需求 |
|------|------|
| R1 | 拦截 OpenCode 的 bash 权限请求 |
| R2 | 识别命令中是否包含 `ssh` 或 `python` |
| R3 | 判断命令是否为只读操作 |
| R4 | 只读则 `allow`，非只读或无法判断则 `ask` |
| R5 | 支持复杂命令结构：`&&`、`|`、`;`、`||`、重定向等 |
| R6 | 使用静态规则 + LLM 兜底的双层判断策略 |
| R7 | 提供兼容降级方案，应对 `permission.ask` hook 不触发的情况 |
| R8 | 覆盖率 80% 以上的单元测试和集成测试 |

## 3. 设计决策

### 3.1 插件名称

**`opencode-command-guard`**

相比 `opencode-readonly-guard`，该名称更具扩展性：未来如需支持其他命令（如 `node`、`ruby`、`curl` 等），无需更名。

### 3.2 实现方案

**主方案**：使用 OpenCode 标准的 `permission.ask` hook。  
**兜底方案**：预留 `tool.execute.before` hook 开关，用于在 `permission.ask` 不触发时切换。

选择理由：

- `permission.ask` 是 OpenCode 设计中的标准权限控制点，返回 `allow`/`ask` 即可自然融入权限流程；
- 部分 OpenCode 版本存在 `permission.ask` 不被触发的 bug（见 issue #7006），因此保留 `tool.execute.before` 作为兼容开关。

### 3.3 只读判定策略

**静态规则为主，LLM 兜底为辅**：

- 静态规则：快速、确定、零成本，处理常见明确场景；
- LLM 兜底：处理 `python script.py` 等需要理解脚本内容的模糊场景。

### 3.4 复杂命令处理

**深度解析模式**：将复杂命令拆分为多个子命令，分别判断，最终综合决策。只要任一子命令非只读或无法判断，整体即 `ask`。

## 4. 架构设计

插件采用 TypeScript 编写，基于 `@opencode-ai/plugin` SDK。

```
opencode-command-guard/
├── src/
│   ├── index.ts          # 插件入口，注册 hook
│   ├── parser.ts         # bash 命令解析器
│   ├── rules.ts          # 静态规则引擎
│   ├── llm-judge.ts      # LLM 兜底判断
│   ├── config.ts         # 配置读取与默认值
│   ├── types.ts          # 公共类型
│   └── utils.ts          # 工具函数
├── tests/
│   ├── parser.test.ts
│   ├── rules.test.ts
│   ├── llm-judge.test.ts
│   └── plugin.test.ts
├── package.json
├── tsconfig.json
├── README.md
└── opencode.json.example
```

### 4.1 组件职责

| 组件 | 职责 |
|------|------|
| `index.ts` | 导出 Plugin，根据配置注册 `permission.ask` 或 `tool.execute.before` hook |
| `parser.ts` | 将 bash 命令字符串拆分为子命令列表，识别命令名和参数 |
| `rules.ts` | 对单个 ssh/python 子命令应用静态规则，返回 `readonly` / `writable` / `unknown` |
| `llm-judge.ts` | 对 `unknown` 情况调用 LLM，返回是否只读及原因 |
| `config.ts` | 合并默认配置与用户配置，支持白名单扩展、LLM 开关、兜底 hook 切换 |
| `types.ts` | 定义 `GuardDecision`、`SubCommand`、`GuardConfig` 等类型 |

## 5. 数据流

```
OpenCode 触发 permission.ask
        │
        ▼
  input.permission === "bash"?
        │
        ▼
  从 input.metadata.command 或 input.patterns[0] 提取命令字符串
        │
        ▼
  parser.split(command) → SubCommand[]
        │
        ▼
  对每个 SubCommand：
    - 命令名不是 ssh/python → skip
    - 是 ssh/python → rules.evaluate(subCommand)
        │
        ▼
    决策结果：
      readonly  → 继续检查下一个
      writable  → 整体 ask，结束
      unknown   → 调用 llm-judge.evaluate(subCommand)
                  │
                  ▼
            readonly → 继续
            writable/unknown/fail → 整体 ask，结束
        │
        ▼
  全部子命令均 readonly → output.status = "allow"
```

## 6. 静态规则

### 6.1 ssh 规则

**allow 条件**：`ssh <target> <single-command>`，且 `<single-command>` 的白名单命令。

**ssh 只读白名单**：

```
cat, ls, pwd, echo, grep, find, head, tail, wc, id, whoami,
hostname, date, env, printenv, df, du, stat, file, ps, top
```

**ask 条件**：

- `ssh <target>`（交互式登录）
- `ssh <target> <非白名单命令>`（如 `rm`, `python`, `dd`, `mount` 等）
- 包含重定向、管道、命令链的 ssh 命令

### 6.2 python 规则

**allow 条件**：

- `python --version`, `python -V`, `python --help`, `python -h`
- `python -c "<expr>"` 且 AST 分析确认无写操作

**ask 条件**：

- `python -m pip install/uninstall`
- `python -c "<expr>"` 且 AST 发现写操作或无法解析
- `python script.py`（交给 LLM 兜底）
- 包含重定向、管道、命令链的 python 命令

## 7. LLM 兜底

### 7.1 触发条件

- `python script.py` 或 `python -m <module>` 等无法静态判断的命令；
- ssh 命令执行了非白名单的复杂命令；
- 静态规则返回 `unknown` 的情况。

### 7.2 调用方式

通过 OpenCode SDK client（`ctx.client`）向 LLM 发送结构化 prompt，要求返回 JSON：

```json
{
  "readonly": true,
  "reason": "该命令仅读取并打印文件内容，无写操作"
}
```

### 7.3 结果处理

- `readonly = true` → 视为 readonly；
- `readonly = false` 或解析失败 → 视为 writable/unknown，整体 `ask`；
- LLM 调用超时或异常 → 保守 `ask`。

### 7.4 配置项

```json
{
  "llm": {
    "enabled": true,
    "model": "claude-sonnet-4-6",
    "timeoutMs": 5000
  }
}
```

## 8. 配置设计

插件默认配置：

```json
{
  "hook": "permission.ask",
  "ssh": {
    "readOnlyCommands": ["cat", "ls", "pwd", "echo", "grep", "find", "head", "tail", "wc", "id", "whoami", "hostname", "date", "env", "printenv", "df", "du", "stat", "file", "ps"]
  },
  "python": {
    "allowVersionAndHelp": true,
    "analyzeExpressionAst": true
  },
  "llm": {
    "enabled": true,
    "model": "claude-sonnet-4-6",
    "timeoutMs": 5000
  },
  "fallback": {
    "onParseError": "ask",
    "onLlmError": "ask"
  }
}
```

用户可通过 `~/.config/opencode/plugin/opencode-command-guard/config.json` 覆盖。

## 9. 安装方式

全局插件目录：`~/.config/opencode/plugin/opencode-command-guard/`

```
~/.config/opencode/plugin/opencode-command-guard/
├── dist/
│   └── index.js
├── config.json        # 可选
└── package.json
```

在 `~/.config/opencode/opencode.json` 中引用：

```json
{
  "plugins": [
    "file:///Users/<name>/.config/opencode/plugin/opencode-command-guard/dist/index.js"
  ]
}
```

## 10. 测试策略

### 10.1 单元测试

- `parser.test.ts`：验证各种复杂命令的拆分结果；
- `rules.test.ts`：验证 ssh/python 静态规则的边界情况；
- `llm-judge.test.ts`：验证 LLM 调用成功/失败/超时的处理；
- `config.test.ts`：验证默认配置合并逻辑。

### 10.2 集成测试

- `plugin.test.ts`：模拟 OpenCode 的 `permission.ask` hook 调用，验证插件输出 `allow`/`ask` 的行为。

### 10.3 覆盖率目标

单元测试 + 集成测试综合覆盖率 **>= 80%**。

## 11. 风险与降级

| 风险 | 影响 | 降级措施 |
|------|------|----------|
| `permission.ask` hook 不触发 | 插件完全失效 | 配置 `hook: "tool.execute.before"` 切换为执行前拦截 |
| LLM 调用超时/失败 | 只读命令可能被误 ask | 配置 `llm.enabled: false` 禁用 LLM，全部走静态规则 |
| 命令解析错误 | 可能误判 | 解析失败默认 `ask`，保守处理 |
| 静态规则不完善 | 合法只读命令被 ask | 用户可扩展 `ssh.readOnlyCommands` 白名单 |

## 12. 后续可扩展点

- 支持 `node`、`ruby`、`perl` 等脚本语言；
- 支持基于文件路径的只读判断（如 `python read_json.py` 通过 AST 分析实际读写）；
- 支持审计日志，记录所有被 allow/ask 的命令；
- 支持缓存 LLM 判断结果，避免重复调用。
