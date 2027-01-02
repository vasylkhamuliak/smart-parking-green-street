# Design

The only source of colors, type, radii and spacing for the interface. The tokens live in
[style.css](apps/web/src/app/style.css) as CSS variables on `:root`. Change a value there and here together.

## Character

The owner chose the «Address» look: a white page, large serif headings, black actions, hairlines and square corners.
The yard itself carries the colour, in 3D and on the plan. The panels around it stay quiet.

The plan keeps exact geometry and works outdoors on its light ground. Its known risk is thin lines in bright light, so
the boundary is 2 px, other shapes at least 1.5 px, and a line is never the only signal. The editor canvas keeps a blue
selection, because a black outline would not stand out among black lines.

## Colors

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--paper` | `#ffffff` | `#10141b` | Around the yard |
| `--surface` | `#ffffff` | `#10141b` | Header, panels, dialogs |
| `--soft` | `#eff1f2` | `#1c222c` | Field background, selected tab |
| `--hover` | `#e6e9eb` | `#252c37` | Button under the pointer |
| `--rule` | `#dcdfe2` | `#2b323d` | Hairlines and borders |
| `--edge` | `#858c94` | `#6f7987` | Outline of a button, at least 3:1 on the surface |
| `--ink` | `#15181c` | `#f3f0ea` | Main text, at least 9:1 on every surface above |
| `--muted` | `#565d65` | `#a9b0ba` | Secondary text, at least 4.5:1 on every surface above |
| `--accent` | `#15181c` | `#f3f0ea` | Main action, selection, focus. At least 4.5:1 on a surface |
| `--on` | `#ffffff` | `#10141b` | Text on the accent |
| `--tint` | `#eff1f2` | `#252c37` | Active tool |
| `--scrim` | `#101821` at 30% | black at 50% | Behind dialogs and while a yard loads |
| `--shadow` | `#1a2430` at 5% | black at 25% | Under elements that float over the map |
| `--error` | `#a3161c` | `#ff9d97` | Errors and deletion, always with text or an icon |

Map only:

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--ground` | `#fdfefe` | `#23282d` | Inside the boundary |
| `--grid` | `#c8cdd3` | `#444c55` | Grid dots, decoration without meaning |
| `--line` | `#444e57` | `#a9b4be` | Outlines, dimensions, hatching |
| `--mass` | `#d4d9de` | `#3a424a` | Buildings, trees and other obstacles |
| `--zone` | `#647788` at 9% | `#8fa6bd` at 12% | Allowed parking |
| `--paint` | `#f8fafc` | `#d5dae0` | Car body |
| `--shell` | `#3a454e` | `#0e1114` | Car outline |
| `--glass` | `#758593` | `#56636f` | Car windows |
| `--heading` | `#283135` | `#14181c` | Direction mark on a car |
| `--free` | `#1b7440` | `#5fd08c` | Outline and dot of a free space, at least 3:1 on the ground |
| `--free-fill` | `#d7f0e0` | `#1f4330` | Fill of a free space |

Live 3D yard materials and lights. Explicit scene wall and roof colors override the material defaults.

| Token | Day | Evening |
| --- | --- | --- |
| `--scene-sky` | `#e6efff` | `#9aa9d6` |
| `--scene-sun` | `#ffe5be` | `#c9b8e8` |
| `--scene-bounce` | `#ead7c3` | `#8d7a74` |
| `--scene-asphalt` | `#858991` | `#727983` |
| `--scene-paving` | `#cbc4b7` | `#b9b8b2` |
| `--scene-grass` | `#91ac62` | `#6a945f` |
| `--scene-concrete` | `#b1b2ae` | `#b1b2ae` |
| `--scene-gravel` | `#b6a891` | `#b6a891` |
| `--scene-soil` | `#937158` | `#937158` |
| `--scene-playground` | `#dfa264` | `#ce925d` |
| `--scene-brick` | `#ba7258` | `#ba7258` |
| `--scene-plaster` | `#e4d4bc` | `#e4d4bc` |
| `--scene-panel` | `#cccac2` | `#cccac2` |
| `--scene-glass` | `#475c70` | `#263345` |
| `--scene-metal` | `#505961` | `#505961` |
| `--scene-roof` | `#737881` | `#737881` |
| `--scene-trim` | `#f2eee3` | `#c9c6bf` |
| `--scene-pane` | `#536a7d` | `#17243a` |
| `--scene-lit` | `#7d98aa` | `#ffd291` |
| `--scene-lamp` | `#fff8de` | `#ffe3ae` |
| `--scene-leaf` | `#75974d` | `#61855b` |
| `--scene-pine` | `#386b51` | `#31634f` |
| `--scene-wood` | `#765138` | `#765138` |
| `--scene-tire` | `#272932` | `#242833` |
| `--scene-silver` | `#b1bcc2` | `#c1c9ce` |
| `--scene-red` | `#a7332c` | `#c04339` |
| `--scene-blue` | `#265481` | `#386593` |
| `--scene-white` | `#f6f5ef` | `#f6f5ef` |
| `--scene-shadow` | `#222733` | `#080f20` |
| `--scene-horizon` | `#cfd8df` | `#3d4a68` |
| `--scene-marking` | `#f2f2ee` | `#aab0bd` |
| `--scene-kerb` | `#b9b6ad` | `#8d8c89` |
| `--scene-tint-asphalt` | `#d4d8de` | `#aab4c8` |
| `--scene-tint-grass` | `#b9e0a4` | `#86b094` |
| `--scene-free` | `#a9d9b6` | `#3d7a58` |
| `--scene-tint-paving` | `#e6e2da` | `#b4b6bc` |

Home model only:

| Token | Light | Dark |
| --- | --- | --- |
| `--model-ground` | `#d5dee4` | `#2b333b` |
| `--model-base` | `#9fb0bd` | `#0c1013` |
| `--model-top` | `#fbfcfd` | `#6b7784` |
| `--model-lit` | `#c9d3db` | `#4c5662` |
| `--model-shade` | `#aab8c4` | `#3c444e` |
| `--model-car` | `#ffffff` | `#dde2e8` |
| `--model-car-lit` | `#b9c4ce` | `#9aa3ad` |
| `--model-car-shade` | `#98a7b5` | `#7d8792` |
| `--model-visitor` | `#2456e6` | `#6c9cf0` |
| `--model-visitor-lit` | `#1a43b8` | `#4a78c8` |
| `--model-visitor-shade` | `#143797` | `#3a62a6` |
| `--model-leaf` | `#6fae7a` | `#5b9a69` |
| `--model-leaf-lit` | `#4c8a5a` | `#3f744d` |
| `--model-leaf-shade` | `#3f764d` | `#335f3f` |
| `--model-sand` | `#e2c9a0` | `#9a845f` |
| `--model-sand-lit` | `#c4a878` | `#786747` |
| `--model-sand-shade` | `#ab9062` | `#63553a` |

Accent is the ink colour and means "selected or main action". Free, taken and unknown will get their own colors with the
residents' map in stage 02. Do not reuse the accent for them.

## Themes

Each token holds its light and dark value in `light-dark()`, so components never ask which theme is on.
Do not add fixed colors to components: `make check` fails on them, and also on a pair of tokens with too little contrast.

The dark theme is the same plan at night. The yard is lighter than its surroundings, buildings are lighter than the yard,
and cars are the brightest objects. The owner chose it from three versions on the same yard. A blue technical drawing with
an amber accent made cars less visible, and a lighter grey yard with dark buildings was too bright at night.

The page follows the system setting until the user chooses the other theme in the header. The rules are in the
[spec](docs/specs/themes.md). The browser bar has the color of `--surface`, repeated in
[theme.ts](apps/web/src/theme/theme.ts), because it cannot read a CSS variable.

## Type

Golos for text and Noto Serif Display (regular weight) for headings and the brand, both OFL and served from
`apps/web/public/fonts`. Both contain all Ukrainian letters. Numbers use `tabular-nums`.

| Size | Use |
| --- | --- |
| 38 px, 400 display | Desktop parking summary, administration and statistics |
| 56 px, 400 display | Free count of the own yard in the cabinet |
| 28 px, 400 display | Mobile administration and statistics titles |
| 28 px, 700 text | Free count on the phone |
| 23 px, 400 display | Dialog and sheet titles and headings inside an administration record |
| 18 px, 500 text | A new password |
| 16 px, 500 text | Yard links, list names, phone heading and car choices |
| 15 px | Facts of a record |
| 23 px, 600 | Heading of the start screen |
| 16 px, 620 | Panel heading. On phones also fields, lists and paragraphs |
| 15 px, 600 | Yard name |
| 14 px | Body text and buttons |
| 13 px | Labels and secondary values |
| 12 px, 550 | Text on the map, field errors |

Fields use 16 px on touch screens, otherwise iOS zooms the page.

## Shape and space

- Radius: 2 px everywhere, as in the chosen «Address» look. Avatars, dots and count pills stay round.
- Space: 4 px between buttons in a bar, 10 px between paired fields, 14 px between blocks, 18 px inside a panel, 22 px inside a dialog.
- The side panel is 292 px wide. Below 760 px it becomes a bottom sheet of up to 48% of the screen height.
- The editor uses 34 px controls with a mouse and 44 px on touch screens. Resident and administration actions
  have a 44 px minimum target. Choose a dense map feature from the free count or the parked list at the same size.
- Hairlines separate areas. Only elements over the map have a shadow: `0 2px 5px` in `--shadow`.

## Public home

The Address home presents the same invented yard from the street and above. Use the portrait WebP files below
760 px, the wide renders above it and a CSS crop of the wide street view for the example car. Day and evening
initially follow the active theme. The local switch changes the illustrations together. Reserve the image size
and defer loading below the fold. A signed-in resident can go directly to their yards.

The home page uses a 20 px gutter and 84 px between sections on phones, then 40 px and 140 px on wider screens.
Display type uses weight 340 on this page. The display heading scales from 38–54 px on phones and 48–96 px above, with 38–60 px section titles. Use 1.08
line height and -0.012em letter spacing. Body text is 18 px with 1.5 line height, 17 px for the desktop introduction.
Actions are 54 px high, 16 px, weight 600, with a 2 px radius. The light selector has 3 px inset around 44 px buttons.
Use 12–24 px for text and action gaps, 38–44 px around the wide introduction and 60–64 px between columns.
The footer sits 90 px below the last mobile section with 24 px above and 34 px below its text.

Sign-in, registration and the wait for approval retain the architectural demo model. The plan turns 30 degrees
and the buildings rise once unless reduced motion is requested. The model uses the `--model-*` colors. Put the
form first on phones and use 48 px controls with 16 px input text.

## Pages outside a yard

Use the administration menu as the reference for cabinet and yard navigation. The [header](apps/web/src/editor/PublicHeader.tsx)
keeps the brand, theme, language and sign-in or account controls at the top. It reserves the account position during loading.
The [account button](apps/web/src/editor/AccountButton.tsx) shows initials. Its menu is the same on every
page, the map and the editor included: identity, My yards, My cars, Profile, then Manage the yard for its administrator with
the count of requests, Administration for application administrators, and Sign out.

The [cabinet](apps/web/src/cabinet/Cabinet.tsx) has three sections, My yards, My cars and Profile. [Manage the
yard](apps/web/src/cabinet/Manage.tsx) has People, Invitations, Address and Statistics under the small plan and the name.

- One yard is shown large: the plan with cars beside the name, the free count at 56 px and the own car. At 860 px and below
  the plan stands above them. Other yards are rows with a small plan.
- Forms and lists take up to 860 px. A group is a heading at 24 px with at most one action, then rows divided by hairlines.
- Leaving and deletion are underlined text at the end of their record, and always ask first.
- An empty page asks one question and leads with one filled action. What happened is told in a strip above the lists.

[Administration](apps/web/src/admin/AdminFrame.tsx) puts To review, All yards and People below the header. To review shows
a pending count when positive. The current section has an accent underline. Content is up to 1280 px wide.

Every section is a [desk](apps/web/src/admin/Desk.tsx): a list of 300-430 px beside one open record, each with its own scroll.
At 860 px and below the record is a page of its own over the list, with Back above it.

- The heading, its one list action, the search, the filters and the count stand above the rows. A row is at least 72 px high:
  a plan of 68 × 50 px or an avatar, the name, then what tells equal names apart. The open row has `--soft`.
- A record starts with its name and at most one filled action. A yard shows its plan next, up to 430 px high. Facts are a
  column of labels and a column of values. Actions on a fact are underlined text under it. Deletion is last, as plain text.
- On a phone the plan stands first, and a decision stays at the bottom edge while the record scrolls.
- The last action is told in a strip above the record, with Undo when it can be taken back. A failure stays by its button.

[Dialogs](apps/web/src/editor/Dialogs.tsx) are symmetrical. The title stands in the middle. The Close icon ends at the right
edge of the actions, by the first line of the title, and short text is centered. Labels stay left above fields of full width.
Actions have equal widths, 48 px height and fill the row, or stand one above another when a label is long. A dialog about one
record names it on `--soft` with the detail that equal names do not share. A dialog with typed text asks before it closes.
The page outside an open dialog is dimmed and blurred by 6 px. Deletion says what goes, and offers Keep first and an outlined
button in `--error` second.

Buttons have a weight of 600. One is filled with the accent, the others have an `--edge` outline, and deletion has an `--error` one.
On phones the actions of a page fill its width. An empty page is centered. A form of a person puts name and email side by side.

## Reference screens

New screens are compared with these in [visual acceptance](.claude/skills/playwright-check/SKILL.md#visual-acceptance).

- Public pages: the home page. Map: the parking panel.
- Administration: To review, for its list, record, decisions and states. Cabinet and one yard: People.

## Map symbols

| Object | Drawing |
| --- | --- |
| Boundary | Solid 2 px line with round points at the vertices |
| Entrance or exit | Gap with two posts and arrows for the direction |
| Fence, barrier | Line with short or long cross strokes |
| Building | Mass with hatching |
| Allowed zone | Dashed outline with a light fill |
| Forbidden zone | Dashed outline with hatching |
| Car | Original silhouette to scale, an arrow at the front |

Labels stand in the middle of a shape. If a car is there, the label moves to a free edge or corner of the same shape. If
cars take the whole shape, the label stays above them on a white plate. A label that does not fit is hidden, and the name
stays available in the object list. The rule is in [labels.ts](apps/web/src/editor/labels.ts).

## Parking map

The owner chose the plain plan (K1) from three directions: the whole yard on the screen, turned when that makes it
larger, with a panel below. The panel holds the number of free spaces, a legend, the person's own marks and one main
action of at least 44 px. From 1200 × 620 px the panel moves to the left, with 22 px padding and state counts in
the legend. Keep the view switch in this panel so it cannot cover cars. The free count opens large numbered
targets for closely spaced bays. Each own mark has confirmation and departure
actions on the map. The parked list and the resident's cars and phone have separate entrances. Manual placement
is secondary except in an unmarked yard.

The owner chose direct taps on a space to keep the map visible and avoid a separate placement step. Parking sheets
use the surface and scrim tokens. Below 860 px they sit against the bottom safe area. The car chooser uses at most
48dvh and forms or long lists use at most 76dvh. Wider screens center the same sheet. The close action stays
at the top. Use 18 px horizontal padding, 14 px between blocks and 10 px between choices. Selected cars use
the tint and a 2 px ink border. Only the submit action uses a solid accent fill. Use text type for list entries.
Links use weight, outlines or a hover background. Only the current navigation tab has a line below it.

| State | Drawing |
| --- | --- |
| Free space | `--free` outline and dot on `--free-fill` |
| Taken | Car body with a window toward the front; an own car is `--accent` |
| Unknown | Dashed car on `--mass` without a window, with a question mark |
| Virtual space | Dash-dotted outline, always visible |
| New car | `--tint` with an accent outline; dashed `--error` where it cannot stand |

A space kept in the plan shows its kind with a sign: a wheelchair for accessible, a bolt for electric. In the editor a row
is previewed with the `--accent` outline on `--tint` and two round handles; its settings float above the zoom buttons.

Without a scene, trees use `--model-leaf` and playgrounds `--model-sand`. With a scene, use its roof colours,
kerbs and foliage. The plan mixes 75% `--scene-asphalt` with 25% `--ground`. Its `--lawn` mixes 86%
`--scene-grass` with 14% `--scene-shadow`. Crowns use `--scene-shadow` at 24% and `--scene-tint-grass` at 30% for relief.
Free spaces use 45% `--scene-free` mixed with 55% `--free-fill`, a `--scene-marking` edge and a `--free` dot.
The plan and camera share a one-metre margin. The first rendered frame fades in over 280 ms. The return reveals
the plan during the final quarter of the camera flight. Reduced motion skips both effects.

## States

- Selected: accent outline of 2.5-3.5 px, on cars a frame with a rotation handle.
- Hover: the same outline, only with a fine pointer.
- Focus: 2 px accent outline, 1 px away from the control.
- Pressed: 72% opacity. Disabled: 40% opacity.
- Errors stay visible until fixed. Unsaved changes have a dot and text, and on phones the text moves above the scale.

The only decorative animation is on the home page. Any motion must respect `prefers-reduced-motion`.
Icons come from Lucide with a 1.75 stroke. An icon without text has an `aria-label`.
