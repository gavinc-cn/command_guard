# Task 4 报告

## Status
DONE_WITH_CONCERNS

## 完成内容
- 按照 TDD 步骤先编写了 `tests/rules.test.ts`（10 个测试），运行确认失败（缺少 `src/rules.js`）。
- 实现了 `src/rules.ts`：提供 `evaluateSubCommand(sub, config)`，对 `ssh` 与 `python` 子命令进行静态规则判定。
- 再次运行测试全部通过。

## 创建/修改文件
- `/opt/win/opencode_plugins/src/rules.ts`（新建）
- `/opt/win/opencode_plugins/tests/rules.test.ts`（新建）
- `/opt/win/opencode_plugins/.superpowers/sdd/task-4-report.md`（本报告）
- `/opt/win/opencode_plugins/doc_ai/20260708_2308_task4_rules_engine.md`（AI 设计文档）

## 测试命令与结果
```bash
npx vitest run tests/rules.test.ts
```
结果：10 tests passed。

完整回归测试：
```bash
npx vitest run
```
结果：3 test files passed, 21 tests passed。

TypeScript 类型检查：
```bash
npx tsc --noEmit
```
结果：无错误。

## 需要关注的风险
代码审查（code-reviewer）发现以下问题，但它们是当前 brief 给出的静态规则设计本身的取舍：
1. **CRITICAL**: 对 `python -c` 无法匹配写操作模式时默认返回 `readonly`，存在漏判风险（例如 `__import__('os').system(...)`）。按 brief 设计，未匹配即视为安全；若要加强安全，应改为返回 `unknown` 并交给 LLM 兜底。
2. **HIGH**: SSH 远程命令提取只跳过 `-` 开头的选项，不处理带参数选项（如 `-i key`），可能导致目标主机与远程命令错位。改进 `findRemoteCommand` 可修复，但会超出 brief 提供的参考实现。
3. **MEDIUM**: `open` 写模式正则未覆盖 `wb`、`w+` 等变体；`python -c` 的测试用例不够全面。
4. **LOW**: `analyzeExpressionAst` 命名暗示 AST 解析，实际为正则匹配，建议后续改名为静态分析。

由于任务要求严格按 brief 实现并确保给定测试通过，未对上述行为做修改。后续任务可在此基础上改进规则引擎。
