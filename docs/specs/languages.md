# Two interface languages

Status: done
Date: 2026-12-30

## Problem

The interface exists only in Ukrainian. Residents need Ukrainian, and visitors of the public repository need English.

## Behavior

1. On the first visit the page opens in the browser language: Ukrainian or English, by the order of preference.
   Any other language gives English.
2. The header button shows the current language code. Its menu lists each language by its native name and
   marks the current one. Arrow keys move focus, Enter selects, and Escape or a click outside dismisses the menu.
3. The choice is stored for a year and wins over the browser language, also in the first HTML response.
4. Switching keeps everything: unsaved edits, undo history, selection, unfinished drawing, the map position and the address.
5. All interface text changes, including labels for screen readers, tooltips, the page title and the `lang` attribute.
   Visible errors change too.
6. Numbers, units, dates and plurals follow the language. Size fields accept `2,5` and `2.5` in both.
   In English `1,200` is rejected, because there it means 1200.
7. Names and labels entered by users never change. The demo yard gets its names in the language in which it was opened.
8. The API returns codes, and the web app translates them. The `message` field is English text for developers.
9. An unknown or damaged cookie value is ignored.
10. Labels fit at 390 and 320 px without horizontal scrolling.

## Data and access

No change in the schema, the API or saved yards. One cookie, `spgs-locale`, holds `uk` or `en` and no personal data.

## Acceptance

- [x] Lines 1-5, 9 and 10: `e2e/languages.spec.ts`. Lines 1, 6, 7 and 9 also `apps/web/test/messages.test.ts` and `demo.test.ts`.
  Line 8: `apps/api/test`, and the type of the message keys covers every code
- [x] A missing key, different parameters, a missing plural form or text in the code fails `make check`
- [x] `make check` and `make test-e2e` pass, and the browser tests run in both languages

## Out of scope

Translation of user content, a language in the URL, more languages, the `preview/` viewer.

## Decisions

- **next-intl.** Version 4 supports Next.js 16 and React 19. It has ICU plurals and typed keys.
- **Cookie, no URL prefix.** The address of a yard is the same for everyone, and the language is a personal setting.
- **The language is client state.** Usually next-intl changes it with a cookie and `router.refresh()`. The editor changes its
  address with `history.replaceState`, for example after the first save. A refresh would then load another route, mount
  the editor again and lose unsaved edits. So the client holds both message files and switches between them.
  This costs a few kilobytes and also works without a connection. The server reads the cookie for the first response only.
- **English for other browser languages.** Residents who need Ukrainian can choose it once.

To add a language, put a complete JSON catalog in `apps/web/src/messages` with its native `app.languageName`
and short `app.languageCode`. Export it under its language tag in `apps/web/src/i18n/messages.ts`.
The menu, allowed cookie values and initial browser selection use the same registry.

## Open questions

None.
