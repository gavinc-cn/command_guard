# Task 4 静态规则引擎设计文档

## 目标
为 OpenCode Command Guard 插件实现静态规则引擎，对解析后的单条子命令进行 `readonly` / `writable` / `unknown` 判定。

## 核心设计
- 入口：`evaluateSubCommand(sub, config)` 根据 `sub.command` 分发到 `evaluateSsh` 或 `evaluatePython`，其它命令默认返回 `readonly`。
- SSH 判定：
  1. 出现重定向符号视为 `writable`。
  2. 无远程命令的交互式登录视为 `writable`。
  3. 通过 `findRemoteCommand` 提取远程命令，命中白名单则 `readonly`，否则 `writable`。
- Python 判定：
  1. 出现重定向符号视为 `writable`。
  2. `--version` / `--help` / `-V` / `-h` 返回 `readonly`。
  3. `-m pip install/uninstall` 返回 `writable`。
  4. `-c` 表达式在开启 `analyzeExpressionAst` 时进行正则静态分析，命中写操作模式返回 `writable`，否则 `readonly`。
  5. 其他无法静态判断的场景返回 `unknown`。
- 写操作模式：通过正则列表检测 `open(...,'w')`、`os.remove`、`shutil.rmtree`、`subprocess.run`、`requests.*` 等常见写/执行调用。
- 重定向检测：检测 `>`、`>>`、`<>`、`>|` 等 token。

## 文件
- `src/rules.ts`：规则引擎实现。
- `tests/rules.test.ts`：10 条测试用例，覆盖 ssh、python 与其他命令。

## 风险与后续改进
- 当前正则分析无法覆盖所有写操作，未命中时默认 `readonly`，存在漏判。
- SSH 选项解析未处理带参数选项。
- 后续可引入真正的 AST 分析或 LLM 兜底来增强安全性。
