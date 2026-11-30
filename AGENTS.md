# Agent instructions

This is the starter for a software factory built during the lean software
manufacturing course. Open the agent at the repository root. Student
factory source and fetched homework live in `factory/`. Setup creates
`bin/factory`, a symlink to the entry point in the student's chosen language.
The homework specs define how the factory runs and manages its targets.

When helping a student, use the skills below for the homework they request.
When maintaining the starter itself, work on the requested scaffolding,
skills or tooling change; homework adoption is a separate student action.
Course content is authored in the tutorial repository and fetched here.

A student's fork is their factory. Their capstone project comes later,
in a folder of its own in the fork. Tetris is the shared practice target
their factories build first, not their capstone. Explain that
distinction when introducing the course to a student.

- `factory/spec/` holds the current homework iteration, fetched from the course. Don't edit it. Its feature files are the factory's test suite.
- `factory/ITERATION` holds the student's progress, e.g. `001 WIP`.

Skills, in `.agents/skills/` at the repository's root:

- **use-reference-factory** — when the student says "use the reference factory to build tetris-000", or asks to use or try the reference factory. It comes before the first fetch.
- **fetch-iteration** — when the student says "fetch iteration", or there is no iteration in progress.
- **set-up-factory** — when there is no factory project yet: sets up a Gherkin runner for `factory/spec/features/` in the student's language.
- **coach-me** — when the student says "coach me", asks to be coached, or wants to work through their homework with guidance. Before the first homework it offers tetris-000 (use-reference-factory), and the student can skip it.
- **implement-it** — when the student wants you to build the iteration and demo it.
- **implement-fast** — when the student wants you to just build the iteration.

If your harness doesn't load skills, read the skill's `SKILL.md` and follow it.

## Machines

Each machine is a folder in `factory/machines/<name>/`: its `AGENTS.md`
holds its instructions, `machine.json` names its harness and model, and
its login sits beside them, ignored by Git. A new machine needs a login
beside it or its provider's API key in the environment, or the factory
refuses to start. For pi, link rather than copy: `ln -s ~/.pi/agent/auth.json
factory/machines/<name>/auth.json`. An Anthropic login rotates its token
every time it refreshes, so separate copies go stale and lock each other
out; one shared file stays fresh.

## Checks

The factory is Go, with godog running `factory/spec/features/` as its suite.
From `factory/`: `go test ./steps` runs it, leaving out the `@real-agent`
examples; `go test ./steps -godog.tags=@real-agent` runs those on purpose.
