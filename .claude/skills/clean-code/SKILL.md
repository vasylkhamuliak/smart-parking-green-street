---
name: clean-code
description: Design rules for code in this project - SOLID, DRY, KISS, YAGNI, clear boundaries, types, errors and names. Use before writing or refactoring a module, service, component or shared function, and when reviewing its structure. Skip copy, styling, configuration and one-line fixes.
---

# Clean code

Principles serve one goal: the next change is easy and safe. When two of them conflict, choose the version that is
easier to read and to delete.

## Before writing

1. Find the code that already does this, with [codegraph](../codegraph/SKILL.md). Extend it instead of adding a second version.
2. Put the change where its rule lives:
   - geometry and validation in `packages/yard`, without Node, React or network imports (`cli.ts` is the only exception);
   - the HTTP contract in `packages/shared`, types only;
   - HTTP, permissions and storage in `apps/api`; screens and editor state in `apps/web`.
3. For a new module, route, table or format write a [spec](../spec/SKILL.md) first.

## Principles

| Principle | Here it means |
| --- | --- |
| Single responsibility | A controller maps HTTP, an envelope checks input, a service applies the rule, Prisma stores. A component draws, a reducer decides. If a description needs "and", consider a split |
| Open/closed | Add a kind of object as one more entry in a typed map or union, not as another `if` in five files |
| Liskov substitution | Every variant of a union or interface keeps the same promises. No variant throws "not supported" |
| Interface segregation | Pass the two fields a function needs, not the whole state or document. Use `Pick` when it helps |
| Dependency inversion | Rules do not import frameworks. Pass the clock, random ids and the database in from the edge, so tests need no mocks of modules |
| DRY | One rule has one home. Repeated knowledge is a defect, but similar-looking lines are not. Extract at the third use, or at the second if the copies must always agree |
| KISS | A function before a class, a plain object before a pattern, the platform before a dependency |
| YAGNI | No options, layers, or hooks for a future that the roadmap does not schedule next |
| Composition over inheritance | Combine functions and components. Extend a class only when a library requires it, or for errors |
| Least surprise | A name tells what happens. A function that reads does not write |

## Code

- **Types.** Make wrong states impossible: discriminated unions instead of several booleans. Treat outside data as `unknown` and
  check it once at the boundary. No `any`, and no `as` to silence the compiler.
- **Functions.** Prefer pure ones and keep side effects at the edge. Return early instead of nesting. Replace a boolean argument with two
  functions or a named option.
- **State.** Do not mutate arguments. Do not store what can be computed. In React, derive during render and use an effect only to
  synchronize with something outside React.
- **Errors.** Expected failures are values or a `RequestError`. Catch only what you can handle, and never hide the rest.
  Clients get codes, not internal details.
- **Concurrency.** Check and write in one database statement. Make repeated requests harmless, and cancel outdated ones.
- **Names.** Use the words of the domain: yard, zone, barrier, snapshot. No `data`, `helper`, `manager` or `utils`.
- **Comments.** Explain why, or a limit that the code cannot show. Delete comments that repeat the code, and dead code.
- **Dependencies.** Add one only if writing it ourselves would be riskier. Check its license, size and maintenance.
- **Security.** Pass parameters, never build SQL, HTML, paths or addresses from input. Allow known values instead of blocking bad ones.
  Apply [secure-code](../secure-code/SKILL.md) when changing a trust boundary or dependency. Prevent problems in the changed code;
  do not rely on a later full scan to find them.

## Tests

Test behavior through the public function or route, not private steps. A bug gets a failing test first.
If a test needs many mocks, fix the design. See [feature-test](../feature-test/SKILL.md) and
[test-edge-cases](../test-edge-cases/SKILL.md).

## Before finishing

- Read the diff once as a reviewer. Remove what the task did not need.
- Refactor only what the task touches. Report other problems instead of fixing them on the way.
- Do not split code only to make it shorter. A file or function is too long when it mixes reasons to change.
- Run `make check`.
