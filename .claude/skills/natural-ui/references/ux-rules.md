# UX behavior rules

Read when building or reviewing a form, dialog, list, navigation, or an empty, loading or error state.
Cite rules as `U<n>`. [natural-ui](../SKILL.md) and the user's request take precedence.

**Controls**
- U1: 2-5 options with one choice: radio or segmented control. 6 or more: select. Instant yes/no: switch. Yes/no on submit: checkbox.
- U2: Native inputs first. Custom widgets need keyboard and screen reader parity.
- U3: One primary button per view. Its label is a specific verb, not "OK".

**Forms**
- U4: The label stays visible above the input. A placeholder is an example, not a label.
- U5: Set the right `type`, `inputmode` and `autocomplete`.
- U6: Validate on submit, then on blur of a field that already failed. The error under the field says what to do.
- U7: Keep user input after a server error. Focus the first invalid field.
- U8: Prevent double submission and show progress.
- U9: Warn before leaving with unsaved changes.

**Destructive actions**
- U10: Prefer undo when it is cheap. Otherwise confirm in a dialog that names what is deleted, with the same verb on the button.

**Feedback**
- U11: Every action has a visible result within 1 s. Success messages may disappear; errors stay.
- U12: Show loading in the region that loads, not over the whole page. After 3 s add text.
- U13: "Nothing found" differs from "no data yet". Both offer a next step.
- U14: Errors say what happened and what to do, without stack traces or bare codes.

**Lists**
- U15: The default order is stable and meaningful. Filters survive a reload through the URL.
- U16: Truncated text remains available in full. Align numbers and use one date format.
- U17: One primary row action; the rest go in a menu, with the destructive item last.

**Navigation and touch**
- U18: Mark the current section. Detail pages have a way back. Deep links restore the same view.
- U19: Never hide a core action behind hover.
- U20: Pages work at 320 px without horizontal scrolling. Touch targets are at least 44 px.

**Accessibility and copy**
- U21: Everything is reachable by keyboard with visible focus. `Esc` closes overlays and focus returns to the opener.
- U22: Icon-only buttons have `aria-label`. Color is never the only signal.
- U23: Use Ukrainian formats: a decimal comma, metric units and day.month.year dates. State the age of an observation next to its status.
