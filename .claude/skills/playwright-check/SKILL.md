---
name: playwright-check
description: Token-saving browser checks with Playwright, DOM first and screenshots only for visual doubts. Use at the end of a stage with major or important frontend changes, before handing over such work, when the user asks to check the UI in a browser, or when writing Playwright E2E tests. Skip after small edits and for backend, docs or copy changes.
---

# Playwright check

Browser output is expensive in tokens. Check rarely, read little, look at images last.

## When to run

Run one pass at the end of a stage that made major or important frontend changes:
a new screen or flow, changed layout or navigation, map drawing or gestures, saving and loading,
or shared styles and components. Also run it when the user asks.

Between steps use unit tests and `make typecheck`. Do not open the browser after each edit,
or for copy, small style, refactoring, backend or documentation changes.
A bug that reproduces only in the browser is an exception: check that one case.

After fixing a finding, repeat only the failed check. In Orca work, one agent runs the pass
and reports the results; the others do not repeat it.

## Which tool

- **E2E tests** (`make test-e2e`, `@playwright/test`) for flows that must keep working.
  They run on a throwaway stack at port 3090 and cost few tokens. Read only the failures.
- **Playwright MCP** (`browser_*` tools) for exploring a new or changed screen
  on the development stack, `make up`, http://127.0.0.1:3080.

If the MCP tools are unavailable, use E2E tests and report what was not explored. Do not install another browser tool.

## Order of an MCP pass

1. List the changed screens and the expected result for each. Check only those.
2. Open one browser and keep the same tab for the whole pass. Change the width with `browser_resize`.
3. Read `browser_console_messages` at level `error`, then `browser_network_requests` for failed requests.
4. Check the DOM with the narrowest tool that answers the question:
   - `browser_find` for a text or control;
   - `browser_evaluate` returning compact JSON: text, roles, `aria-*`, disabled state, computed styles,
     and `getBoundingClientRect` for overlap, overflow and touch target size;
   - `browser_snapshot` with `target` or `depth` for structure. Avoid a full-page snapshot.
5. Perform the main action with real input (`browser_click`, `browser_drag`, `browser_press_key`),
   then check the resulting DOM state. Map gestures need real pointer input, not synthetic events.
6. For several widths, use one `browser_run_code_unsafe` loop over 390 and 1440 px, plus 320 px
   for the map, that returns only the problems. Do not take a snapshot per width.

The map is SVG, so its objects, coordinates and labels are also in the DOM
(`data-testid` such as `object-*`, `vertex-*`, `edge-*`, `vehicle-*`).

## When a screenshot is justified

- The DOM cannot answer: a canvas or Three.js scene, colors and contrast over the map, drawing order, icon shape.
- A visual doubt remains after the geometry check.
- The task is about appearance: comparing design options, or a visual review with
  [map-critique](../map-critique/SKILL.md).
- The user asks for one.

Take one screenshot per question and relevant width. Capture an element with `target`
rather than the full page. Look at it once and do not reopen the file.

## Data and files

- Use fictional yards. The development database may contain the real pilot yard: do not open, snapshot
  or capture it. Create a synthetic yard, and do not change or delete existing ones.
- MCP output belongs in `.playwright-mcp/`, which is ignored by Git.

## E2E tests

- Cover a few key user flows. Leave geometry and state logic to unit tests.
- Locate by role and accessible name, then label, then `data-testid`. Avoid CSS classes.
- Use web-first assertions such as `await expect(locator).toBeVisible()`. Do not use fixed timeouts.
- Assert DOM state, not pixels. Keep traces and screenshots for failures only.
- While working, run the affected file or test; run the whole suite at the end of the stage.

## Report

State what was checked, at which widths, what failed and what remains unverified.
Say whether each result came from the DOM, a screenshot or an E2E test. Do not paste snapshots or logs.
