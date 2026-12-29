# 0005: Keep the interface language in client state

Status: accepted

## Context

The interface has a Ukrainian and an English version. Switching must not lose unsaved edits, an unfinished drawing or undo history.
The editor changes its address with `history.replaceState`, for example from `/` to `/yards/<id>` after the first save.

## Decision

The first response picks the language on the server from the `spgs-locale` cookie, then from `Accept-Language`. After that the language is
React state in [Language.tsx](../../../apps/web/src/i18n/Language.tsx). A switch writes the cookie and swaps the next-intl messages in place.
The API stays neutral: it returns codes, and the web app translates them.

## Alternatives

- `router.refresh()` after a cookie change is the usual way with next-intl. Here it would load the route of the changed address,
  mount the editor again and drop unsaved edits.
- A language prefix in the URL suits public pages with search traffic. It would give one yard two addresses.

## Consequences

- Both message files are part of the client bundle. Switching needs no request.
- Pages are rendered per request, because they depend on a cookie and a header.
- `next-intl/server` and its build plugin are not used.
- A missing key, different parameters, a missing plural form or text outside the message files fails `make check`.
