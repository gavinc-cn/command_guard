Status: DONE

Files created/modified:
- /opt/win/opencode_plugins/src/types.ts
- /opt/win/opencode_plugins/src/config.ts
- /opt/win/opencode_plugins/tests/config.test.ts
- /opt/win/opencode_plugins/doc_ai/20260708_2258_task2_types_config.md

Test commands run and results:
- `npx vitest run tests/config.test.ts` -> 5 tests passed in 2.65s
- `npx tsc` -> no output (success), no type errors

Concerns or notes:
- None. The implementation follows the Task 2 brief exactly: `src/types.ts` defines `GuardDecision`, `SubCommand`, and `GuardConfig`; `src/config.ts` exports `defaultConfig()` and `loadConfig()` with immutable shallow-merge behavior; `tests/config.test.ts` was replaced with the specified tests and all pass.
