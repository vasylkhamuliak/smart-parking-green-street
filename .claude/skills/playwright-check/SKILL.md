---
name: playwright-check
description: Verify SPGS screens in the browser, collect visual acceptance evidence or write Playwright tests. Use the same criteria for independent acceptance.
---

# Browser checks

Follow the [gates](../../../docs/ai/workflow.md#gates) for timing and scope. Run one file with
`make test-e2e ARGS='e2e/access.spec.ts'`. Use a fictional worktree stack or the throwaway stack below.
Never browse or capture the development stack, its yards or lists. Keep acceptance images outside Git.

## Visual acceptance

For a Small visible change, look at the affected screen once and report the observed result.
For Standard or Large UI changes capture each distinct layout in Ukrainian at two viewport sizes, **390 × 844 light** and **1440 × 900 dark**.
Allow one additional crop for a risky dialog. For a changed 3D scene or map drawing also capture that view at both sizes
in the opposite theme, because the DOM cannot show a canvas, color over the map or drawing order.
Capture the reference screen in the same run. It does not count toward the limit. Check other states, English, the opposite themes and 320 px
by DOM. Reuse the same images for independent acceptance.

The author runs the path, inspects the images and records pass or fail per [acceptance table](../spec/SKILL.md#template)
line with route, state, observed result and image paths or test evidence. For [independent acceptance](../../../docs/ai/workflow.md#review-before-a-pr)
the reviewer judges the same images against the owner's words and screen brief before reading the author's verdict.
Both use these checks and verify behavior against the recorded evidence. Name what the person will look for and fail to find.

| Check | Pass only if |
| --- | --- |
| First look | Identify the current section, target, main action and way back without the author's explanation. The action matches the brief. A destructive row action is visibly weaker than the main action and has no larger target. |
| Character | Put the image beside its [reference screen](../../../DESIGN.md#reference-screens) at the same size and theme. Type, spacing and color roles follow DESIGN.md. After the title, the strongest element serves the main job in the brief. Name one element shaped by this yard, person or task that a generic list would not have. List up to three places where the reference looks more finished. Each is fixed or waived by the owner. |
| Layout | Long and duplicate records stay distinguishable. No overlap, clipped text or lost actions, including in nested containers and the last row. Shared controls stay put across modes and languages. Edges meet: the menu, heading, content and actions share the same left and right edges, and a centered block has equal space on both sides. Measure them with `getBoundingClientRect` on the laptop size. A difference above 2 px passes only if the brief gives the reason. |
| Access | Verify [contrast](../../../DESIGN.md#colors) on actual backgrounds including selection, and measure [targets](../../../DESIGN.md#shape-and-space). Keyboard focus, touch, reduced motion and non-color cues work. |
| Task | Real input reaches the promised outcome and next step within the brief's tap and click counts. Related views, focus and values agree after save and return. |
| Recovery | Applicable [UX rules](../natural-ui/references/ux-rules.md) pass with empty and long lists, slow and failed requests, retry, repeated input and dismissal. |

Fail a line on any mismatch or missing proof. A screenshot proves appearance only. Distinguish browser emulation
from hardware. Record the failed state and repeat affected checks after a fix.

## Taking the pair on a throwaway stack

From the repository root with Docker running, dependencies and Playwright Chromium installed, paste this command.
It reuses the Makefile's free port and cleanup trap. Adapt the fixture, route and readiness check together.
This example opens Users with equal and long fictional names. It prints the image directory before the teardown log.

```sh
make -f Makefile -f - capture <<'MAKE'
capture: ; @$(with_web_stack) && node --input-type=module -e "$$code"
define shots
import { chromium } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { requireTestStack, testAccount } from './e2e/test-stack.ts'
const baseURL = process.env.E2E_BASE_URL
await requireTestStack(baseURL)
const browser = await chromium.launch()
try {
  const dir = await mkdtemp('/tmp/spgs-shots-')
  const post = (ctx, path, data) => ctx.request.post('/api/auth/' + path,
    { headers: { Origin: baseURL }, data, failOnStatusCode: true })
  const names = ['Лада Приклад', 'Лада Приклад', 'Дослідна Адміністраторка Довгого Вигаданого Подвір’я']
  for (const [i, name] of names.entries()) {
    const guest = await browser.newContext({ baseURL })
    await post(guest, 'register', { name, email: 'lada' + i + '@example.test', password: 'fictional-user-password' })
    await guest.close()
  }
  const page = await browser.newPage({ baseURL, locale: 'uk-UA' })
  await post(page, 'sign-in', testAccount)
  for (const [width, height, colorScheme] of [[390, 844, 'light'], [1440, 900, 'dark']]) {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme })
    await page.goto('/admin/users')
    await page.getByRole('button', { name: 'Редагувати: Лада Приклад' }).first().waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: dir + '/users-' + width + '.png', animations: 'disabled' })
  }
  console.log(dir)
} finally { await browser.close() }
endef
export code = $(value shots)
MAKE
```

## DOM and E2E

- Reuse one browser. Check console errors and failed requests. Inspect roles, names, states, computed styles,
  bounds and scroll widths. Return only failures and counts. Use real pointer input for map gestures.
- Prefer role and accessible name, then label, then test ID. Use web-first assertions and [localized labels](../../../docs/ai/tasks.md#language).
- Cover key paths with DOM assertions. Leave geometry and state logic to unit tests. Keep automated traces and captures for failures only.
