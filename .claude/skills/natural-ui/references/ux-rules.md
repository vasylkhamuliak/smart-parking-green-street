# UX behavior rules

Check each applicable rule against the [screen brief](../../spec/SKILL.md#template). Cite its U number and the failing case.
For administration, account for each list and detail function in the brief or **Left out**. Do not infer new rights.
If unresolved, ask which row action leads, which filters matter and whether bulk work is needed.

## Controls and forms

- U1. Use radio or segmented controls for 2–5 single choices, a select for more, a switch for immediate yes/no and a checkbox on submit.
- U2. Use native inputs or verify equivalent keyboard behavior, accessible name, role, value and state.
- U3. Put the section action by its heading and submit with the form. At most one filled primary action per view. Repeated row actions are not filled. Its verb names the result.
- U4. Labels remain visible above filled fields. Explain blank values that mean “keep” and changes that affect sign-in before submission.
- U5. Match `type`, `inputmode` and `autocomplete` to the field and the person whose data is being edited.
- U6. Validate on submit and on blur after failure. Put a correction under each invalid field and focus the first.
- U7. A server error preserves the entered values and the target. Correct and resubmit without retyping valid fields.
- U8. Delay the response and submit twice. Show progress, send once and ensure a late response cannot close or overwrite another draft.
- U9. Try Close, Escape, backdrop and navigation with a dirty draft. Each preserves it or offers a choice before discarding it.

## Dialogs, feedback and recovery

- U10. Offer undo for a reversible deletion or decision. Before any action that cannot be taken back, including approve,
  reject and delete, confirm the target, what changes, what stays and that it is final.
  Distinguish two records with the same name inside the dialog. Use the action verb on confirm, focus a safe control and verify Cancel makes no write.
- U11. Within one second show progress or a result in view. Announce the outcome. Reopen the record and verify values, counts and affected views agree.
- U12. Show loading in the affected region, with text after three seconds. Never show an empty result while loading or after a failed read.
- U13. Distinguish no records from no matches. Offer the permitted first step for an empty list and a way to clear a search or filter for no matches.
- U14. Keep errors visible until resolved. Name the failed operation and the next step without exposing internal details. Retry repeats that operation safely.
  Label a refresh as a refresh. Check current state before retrying a write with an unknown outcome.

## Administration lists and details

- U15. Find a known record beyond page one by a distinguishing field. Put search and any agreed filters above results with reset.
  The default order is stable and means something to the person, such as newest or by name, never an internal ID.
  Verify current scope, result count or end, and access to later pages. Restore non-sensitive filters on reload. Keep private queries out of URLs.
- U16. Each row shows identity, distinguishing data and relevant status. Full text is reachable by touch and keyboard.
  Align comparable numbers and dates. Distinct records must remain distinguishable when truncated.
- U17. Keep one frequent action beside its record. Put secondary actions in a menu and deletion last, without stronger emphasis.
  Show permitted creation at list level and when empty. If bulk work is in scope, show selected count, scope, result and failures per record.
- U18. Mark the current section. Links with the same name open the same page. A permitted deep link restores the same view after sign-in. Detail or edit shows identity, status,
  relevant relationships, permitted actions and a way back. Editing offers Save and Cancel. Return to the same results and position,
  focusing the changed row or its neighbor. Explain if the record left the results.

## Navigation, touch and accessibility

- U19. Reach every core action without hover. Switching language or mode keeps shared controls in place.
- U20. At 320 px no page or list requires horizontal scrolling. Check nested containers and the last row. Touch targets measure at least 44 × 44 CSS px.
- U21. Tab reaches every action with visible focus. A modal has a title and visible Close, contains focus and supports Escape under U9.
  Return focus to the opener or follow U18 when it disappears.
- U22. Icon-only buttons have a localized `aria-label`. Every status and selection remains identifiable without color.
- U23. Ukrainian values use a decimal comma, metric units and day.month.year dates. Show observation age beside its status.
