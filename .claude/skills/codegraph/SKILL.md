---
name: codegraph
description: Find code through the local CodeGraph index of symbols, calls and files. Use before Grep or reading whole files to locate a function, trace callers, judge the impact of a change or find affected tests, and when the index is missing or stale.
---

# CodeGraph

Prefer the MCP tools when they are available. Otherwise use the CLI from the project root.

| Need | CLI |
| --- | --- |
| How something works, or where to start | `codegraph explore "<question or symbols>"` |
| One symbol with its source, callers and callees | `codegraph node <symbol>` |
| Find a symbol by name | `codegraph query <name>` |
| Who calls it, before changing a shared function | `codegraph callers <symbol>` |
| What a change can break | `codegraph impact <symbol>` |
| Tests related to changed files | `codegraph affected <files>` |

## Keep the index fresh

- Claude Code syncs at session start. The MCP server also watches files while it runs.
- Run `make codegraph` after a branch switch, a rebase or large edits, and before the first search
  in an agent without the hook. It creates a missing index, so use it in a new worktree too.
- Check with `codegraph status`. If results still look wrong, run `make reindex`.

## Limits

- Use text search for UI copy, Markdown, JSON, CSS values and configuration.
- Dynamic calls, such as NestJS injection or HTTP requests from web to API, may be missing.
  No callers in the index does not prove that code is unused.
- The index follows `.gitignore`. Never add `private-yard/` to it.
