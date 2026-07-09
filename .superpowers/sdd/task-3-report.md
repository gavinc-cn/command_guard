## Task 3 Report: 命令解析器

**Status:** DONE

### Files created/modified

- Created `/opt/win/opencode_plugins/src/parser.ts`
  - Exports `parseCommand(command: string): SubCommand[]`
  - Splits bash command strings by `&&`, `||`, `|`, `;` while preserving quoted substrings.
  - Returns `SubCommand` objects with `command`, `args`, and `raw`.
- Created `/opt/win/opencode_plugins/src/utils.ts`
  - Exports `extractCommandName(args: string[]): string`
  - Skips common prefixes (`sudo`, `env`, `time`, `nice`) and returns the actual command name.
  - Exports `SKIP_PREFIXES` so `parser.ts` can reuse the same prefix set.
- Created `/opt/win/opencode_plugins/tests/parser.test.ts`
  - Six tests covering simple commands, `&&`, `|`, quoted strings, empty input, and whitespace trimming.

### Test commands run and results

```bash
npx vitest run tests/parser.test.ts
```

Result: **PASS** (6/6)

```bash
npx vitest run
```

Result: **PASS** (11/11, including Task 2 config tests)

```bash
npx tsc --noEmit
```

Result: **PASS** (no type errors)

### Concerns and notes

- The implementation sample in the brief had a mismatch with its own tests: it set `args` to the full token list, but the tests expect `args` to exclude the command name (e.g., `['host', 'cat', 'file']` instead of `['ssh', 'host', 'cat', 'file']`). I adjusted `parser.ts` so `args` is everything after the actual command token, preserving the prefix-skipping behavior.
- Small code-quality improvements made over the brief sample:
  - Removed the unused and incorrect `COMMAND_SEPARATORS` regex.
  - Moved the `SKIP_PREFIXES` set into `utils.ts` and imported it in `parser.ts` to avoid duplication.
  - Optimized `splitBySeparators` so it no longer calls `input.slice(i)` on every character.
- Review notes: because this is a security-focused command guard, the reviewer flagged that the tokenizer is very naive (no backslash escapes, command substitution, redirections, etc.). Those limitations are inherent to the brief's simple specification; documenting them and using fail-closed behavior in the guard layer would be appropriate next steps.
