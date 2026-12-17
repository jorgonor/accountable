# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: what Accountable is today — read this first.
- `docs/changes/<branch name>/intent.md` and `docs/changes/<branch name>/plan.md`: each change's intent and plan — only the current change's folder gets read.
- `docs/TECH_STACK.md`: the stack
- `docs/BRAND.md`: the look, for UI work
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work.

## Testing

Run all unit and end-to-end tests:
```bash
npm test
```
This runs backend tests (`pytest`), frontend tests (`vitest`), and Playwright E2E tests (`playwright`), failing if any suite fails.

## Line endings

CRLF is the repo standard line end for all text files
Do not reformat files to LF, and do not commit mixed line endings.
