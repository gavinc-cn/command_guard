# Task 6 Report: 插件入口和 hook 注册

## Status

DONE_WITH_CONCERNS

## Files created/modified

- Created: `src/index.ts` — OpenCode Command Guard plugin entry, exports default plugin function and registers `permission.ask` / `tool.execute.before` hooks.
- Created: `tests/plugin.test.ts` — Vitest tests covering the `permission.ask` hook.

## Test command(s) run and results

```bash
# Initial run after test file creation, before implementation
npx vitest run tests/plugin.test.ts
# Result: FAIL — `../src/index.js` does not exist (default export undefined)

# Run after implementing src/index.ts
npx vitest run tests/plugin.test.ts
# Result: PASS — 4/4 tests passed

# Full regression suite
npx vitest run
# Result: PASS — 5/5 test files, 30/30 tests passed

# TypeScript compilation check
npm run build
# Result: PASS — tsc completed without errors
```

## Concerns or notes

1. The brief's reference implementation for `src/index.ts` wraps `parseCommand` in a `try/catch` to handle parse errors. However, the existing parser from previous tasks does **not** throw on unbalanced quotes (e.g. `"unmatched 'quote"`); it silently tokenizes the trailing word as a non-ssh/python command, which the rules engine then marks as `readonly`, causing the plugin to `allow` it.
2. To satisfy the test case `asks when parse error occurs`, I added a small `validateCommand` helper in `src/index.ts` that checks for unclosed single/double quotes and throws before `parseCommand` is invoked. This keeps the plugin's conservative fallback behavior intact without modifying the parser from prior tasks.
3. The `tool.execute.before` hook also calls `validateCommand` for consistency, so parse errors in that hook path still result in the intended `Command guard failed to validate command` error.
