# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: what Accountable is today — read this first. It is a short summary of the whole product, with an index of the area files.
- `docs/specs/<area>.md`: the detail for one product area. Read only the area files the current change touches, and keep the files a change affects up to date in the same change.
- `docs/changes/<branch name>/intent.md` and `docs/changes/<branch name>/plan.md`: each change's intent and plan — only the current change's folder gets read.
- `docs/TECH_STACK.md`: the stack
- `docs/BRAND.md`: the look, for UI work
- `docs/STATUS.md`: what's done so far
- `docs/STANDARDS.md`: code and style standards
- `docs/IMPROVE.md`: harness improvements to follow at Deploy, after the review fixes and before the merge.

Update `docs/STATUS.md` when you finish a piece of work.

- Ideas for later are always added at the bottom of `docs/STATUS.md`.

## Python

For python use `uv run python3`

## Testing

Run all unit and end-to-end tests:

```bash
npm test
```

This runs backend tests (`pytest`), frontend tests (`vitest`), and Playwright E2E tests (`playwright`), failing if any suite fails.

Run all checks (lint, type-check, secrets, formatting, tests):

```bash
npm run check
```

There is also `npm run check:quick` (same checks without the end-to-end tests) and `npm run format` to fix formatting.
