# Дизайн: референси та скіли

Мета: інтерфейс, який виглядає як справжній продукт, а не як типова AI-сторінка. Правила проєкту лежать у скілі
[natural-ui](../../.claude/skills/natural-ui/SKILL.md).

## Як почати

Приклад запиту для Codex або Claude Code

> Створи три інтерактивні варіанти карти на спільному прикладі двору. Порівняй архітектурний план,
> ілюстрований двір та вигляд з акцентом на маневр. Збережи вибрану зону при перемиканні.
> Покажи, як знайти підтверджене вільне місце, стати й виїхати. Перевір кожен варіант і поясни компроміси.

[Сцена і контрольні стани](../../.claude/skills/natural-ui/references/yard.md) спільні для всіх концепцій.
Після вибору збережи рішення в кореневому `DESIGN.md`. До вибору палітри варіантів тимчасові.

## Як працюють навички

Claude Code читає `.claude/skills/`. Для Codex `.agents/skills` посилається на ту саму папку.
Якщо клієнт не показує навички, відкрий відповідний SKILL.md за посиланням у [правилах проєкту](../../AGENTS.md).

- `ui-research` досліджує конкретне питання. Для орієнтирів і щільності підписів порівняй Apple Maps та Google Maps,
  для нижньої панелі — Uber, для характеру силуетів — Waze. Це кандидати для дослідження.
- `frontend-design` допомагає знайти характер карти. [prototype](../../.claude/skills/prototype/SKILL.md)
  дає порівняти варіанти в браузері. Вибір концепції й інтеграція в застосунок є окремими кроками.
- `mobile-native` відповідає за поведінку на телефоні, `apple-design` за жести, `emil-design-eng` за реакції елементів.
- `break-ui` перевіряє крайні дані. [map-critique](../../.claude/skills/map-critique/SKILL.md) перевіряє карту
  й використовує окрему рубрику Impeccable. Команди повного пакета Impeccable тут не встановлені.
- [learn-taste](../../.claude/skills/learn-taste/SKILL.md) за прямим запитом пропонує правила з твоїх виправлень.
  Записуй лише підтверджені рішення разом із причиною та областю застосування.

## Стилі відомих продуктів у проєкті

Файли в [references/](references/): Uber, Apple, Airbnb, Wise, Linear і Google Material 3. Це сторонні аналізи, а не
офіційні документи компаній. З них беруть принципи; логотипи, фірмові шрифти та ілюстрації не копіюють.

## Сайти

| Сайт | Для чого |
|---|---|
| [getdesign.md](https://getdesign.md) | готові DESIGN.md відомих брендів, з переглядом |
| [Refero Styles](https://styles.refero.design) | бібліотека стилів сайтів і DESIGN.md |
| [Mobbin](https://mobbin.com) | екрани справжніх застосунків; MCP лише на платних планах |
| [Refero](https://refero.design) | екрани й сценарії справжніх продуктів, є MCP |
| [Page Flows](https://pageflows.com) | сценарії користувача у відомих застосунках |
| [Nicelydone](https://nicelydone.club) | інтерфейси вебзастосунків |
| [Component Gallery](https://component.gallery) | як різні дизайн-системи роблять той самий компонент |
| [Apple HIG: Maps](https://developer.apple.com/design/human-interface-guidelines/maps) | офіційні поради Apple щодо карт |
| [Material Design 3](https://m3.material.io) | офіційна дизайн-система Google |
| [Uber Base](https://base.uber.com) | офіційна дизайн-система Uber |
| [Radix Colors](https://www.radix-ui.com/colors) | палітри для світлої й темної теми |

## Звідки взято

| Що | Джерело | Коміт | Ліцензія |
|---|---|---|---|
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) | 719bc4d | Apache-2.0 |
| `emil-design-eng`, `apple-design`, `ui-research`, `mobile-native`, `break-ui` | [emilkowalski/skills](https://github.com/emilkowalski/skills) | 3ee2f06 | MIT |
| Uber, Apple, Airbnb, Wise, Linear | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | 990a5dc | MIT |
| Google Material 3 | [hamen/material-3-skill](https://github.com/hamen/material-3-skill) | 14385f2 | MIT |
| `natural-ui` | написано для цього проєкту | | |
| `prototype`, `learn-taste` | [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/3ee2f065beba5b627beba0217d79d17b9c2a8423/skills), адаптовано виклик, збереження прототипів і межі контексту | 3ee2f06 | MIT |
| Рубрика в `map-critique` | [Impeccable](https://github.com/pbakaus/impeccable/blob/98b3a9d307d5e2477bac5fba66b557c8728bf3ad/.agents/skills/impeccable/reference/critique-rubric.md), змінено вступ | 98b3a9d | [Apache-2.0](../../.claude/skills/map-critique/references/LICENSE) |
| `map-critique` (процедура рев’ю) | написано для цього проєкту | | |
