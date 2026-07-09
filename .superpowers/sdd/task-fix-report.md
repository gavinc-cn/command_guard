# Code Review Fixes Report

## Status

DONE

## Summary

Addressed all six issues raised in the final code review of the OpenCode Command Guard plugin. Tests were updated first, run to confirm failure, then implementation changes were applied, and all tests and the TypeScript build now pass.

## Files Modified

- `src/rules.ts`
  - `analyzePythonExpression`: fallback changed from `'readonly'` to `'unknown'` so unclassified `python -c` expressions are routed to the LLM fallback.
  - `findRemoteCommand`: now correctly skips SSH options that take arguments (`-i`, `-p`, `-l`, `-o`, `-F`, `-D`, `-L`, `-R`, `-W`) and handles inline values like `-p2222` / `-oOpt=Value`.
- `src/llm-judge.ts`
  - `evaluateWithLlm`: `client.messages.create` is now wrapped in `raceWithTimeout` using `config.llm.timeoutMs`. On timeout or any other failure, the function returns `'writable'`.
  - Added `raceWithTimeout` helper that cancels the pending `setTimeout` when the LLM call wins the race, preventing timer leaks.
- `src/config.ts`
  - Added `'top'` to the default SSH `readOnlyCommands` whitelist.
  - Removed `onLlmError` from `defaultConfig()` and `loadConfig()` (the field was unused and the behavior is always `'writable'` on LLM error).
- `src/types.ts`
  - Removed `onLlmError` from `GuardConfig.fallback`.
- `src/index.ts`
  - Imported `SubCommand` and replaced the inline `Array<{ command: string; args: string[]; raw: string }>` parameter type with `SubCommand[]`.

## Tests Added / Modified

- `tests/rules.test.ts`
  - Updated `python -c "print(1+1)"` test to expect `'unknown'` instead of `'readonly'` (LLM fallback).
  - Added `ssh -i key host cat file` test expecting `'readonly'` to verify argument-taking SSH options are parsed correctly.
- `tests/llm-judge.test.ts`
  - Added timeout test using a never-resolving client and `timeoutMs: 10`, expecting `'writable'`.
- `tests/plugin.test.ts`
  - Removed `onLlmError: 'ask'` from the test config to match the updated `GuardConfig` type.

## Commands Run and Results

```bash
npx vitest run
```

Result: all 5 test files passed, 32 tests passed.

```bash
npm run build
```

Result: `tsc` completed successfully with no type errors.

## Any Remaining Concerns

The requested fixes are complete. A follow-up TypeScript review surfaced additional items that are outside the scope of the original six issues but worth tracking for future hardening:

1. **Redirect detection is incomplete.** `REDIRECT_TOKENS` only matches exact tokens `>`, `>>`, `<>`, `>|`. It misses numbered/file-descriptor forms (`2>`, `2>>`, `1>`, `&>`, `&>>`) and no-space forms (`>local`). This is a pre-existing limitation not introduced by these changes.
2. **SSH option parsing can be expanded.** The hard-coded set of value-taking options does not cover every SSH option (e.g. `-J`, `-c`, `-E`, `-S`, `-e`). Also, after the target host is identified, tokens starting with `-` are still skipped, which differs from how SSH actually parses the remote command line. The current behavior is conservative and safe, but not perfectly accurate.
3. **LLM JSON parsing is strict.** If the model returns fenced JSON, `JSON.parse` fails and falls back to `'writable'`. Stripping markdown fences before parsing would make the guard more resilient.
