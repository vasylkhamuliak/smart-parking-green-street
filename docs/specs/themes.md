# Light and dark themes

Status: done
Date: 2026-12-30

## Problem

The interface has only a light theme. In the evening it is too bright, and a phone in dark mode still gets a white page.

## Behavior

1. On the first visit the page follows the system setting, and it follows later system changes too.
2. A button in the header switches to the other theme. Its name and icon say which theme it switches to.
3. A choice that differs from the system setting is stored for a year and wins over it.
   Switching back to the theme of the system removes the stored choice, so the page follows the system again.
4. A stored choice stays when the system setting later becomes the same.
5. The first HTML response already has the chosen theme. No other theme is visible during loading.
6. Switching keeps everything: unsaved edits, undo history, selection, unfinished drawing, the map position and the address.
7. Every color comes from the tokens, also on the map, in shadows and behind dialogs. Native fields, scroll bars and
   the browser bar follow the theme.
8. Text has a contrast of at least 4.5:1 in both themes, and lines and symbols that carry meaning at least 3:1.
9. An unknown or damaged cookie value is ignored.
10. The header fits at 390 and 320 px without horizontal scrolling.

## Data and access

No change in the schema, the API or saved yards. One cookie, `spgs-theme`, holds `light` or `dark` and no personal data.

## Acceptance

- [x] Lines 1-6, 9: `e2e/themes.spec.ts`. Line 9 also `apps/web/test/themes.test.ts`
- [x] Lines 7 and 8: `apps/web/test/themes.test.ts` for the tokens, `e2e/themes.spec.ts` for the rendered text
- [x] Line 10: `e2e/languages.spec.ts`
- [x] The owner has chosen the dark version, and its values are in `DESIGN.md`
- [x] `make check` and `make test-e2e` pass

## Out of scope

A third button state for "system", a separate high contrast theme, live updates in other open tabs, a theme per yard.

## Decisions

- **Two states in the header.** The button shows the opposite of what is on the screen. The system setting stays reachable,
  because returning to its theme clears the stored choice. A third state would need text that a phone header has no room for.
- **A cookie, not `localStorage`.** The server can write the theme into the first response. That avoids a flash without
  an inline script, which a strict content security policy would have to allow.
- **`light-dark()` in the tokens.** Each token holds both values in one place, and components do not know about themes.
- **No React state.** The switch changes one attribute of `<html>`. Nothing renders again, so the editor cannot lose data.

## Open questions

None.
