# Task 2: 类型定义和配置模块设计

## 实现目标

为 OpenCode Command Guard 插件定义核心类型与默认配置，并提供配置合并能力。

## 文件变更

- 新增 `src/types.ts`
  - 导出 `GuardDecision` 联合类型。
  - 导出 `SubCommand` 接口，描述解析后的子命令。
  - 导出 `GuardConfig` 接口，定义插件所需的完整配置结构。
- 新增 `src/config.ts`
  - 实现 `defaultConfig()`：返回默认配置对象，每次调用均生成新对象，避免外部修改污染。
  - 实现 `loadConfig(userOverrides)`：基于默认配置做浅合并，支持用户覆盖顶层或嵌套字段，且不修改输入对象。
- 修改 `tests/config.test.ts`
  - 替换 Task 1 的项目初始化文件校验测试，改为对 `defaultConfig()` 与 `loadConfig()` 的单元测试。

## 设计要点

1. **不可变性**：`defaultConfig()` 每次返回新对象；`loadConfig()` 通过展开运算符合并默认配置与用户覆盖，不修改输入或默认配置。
2. **类型安全**：使用 `Partial<GuardConfig>` 作为用户覆盖参数类型，允许只提供部分字段。
3. **嵌套合并**：对 `ssh`、`python`、`llm`、`fallback` 四个嵌套对象分别做浅合并，确保用户覆盖其中某个字段时不会丢失同组其它默认值。

## 测试

```bash
npx vitest run tests/config.test.ts
```

结果：5 个测试全部通过。

```bash
npx tsc
```

结果：无类型错误。

## 状态

DONE
