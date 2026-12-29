# Smart Parking Green Street

Respond in Ukrainian unless the user requests another language. This is a learning project.
Briefly explain important decisions and how to verify them.

## Language conventions

- Write AGENTS.md, CLAUDE.md, all skill instructions and supporting skill materials in English.
- Write code comments and docstrings in English.
- These conventions apply to project files. Conversation and product UI language follow their own requirements.

## Project scope

- The [idea and decisions](docs/ideas/parking-map.md) describe a standalone application
  with its own data. Keep it independent of townhouse.
- The first mobile scenario is viewing the yard map and the freshness of its status,
  then recording the start and end of a parking session. Spaces are available to everyone.
  Cars may park outside marked spaces. Stale observations become unknown.
- The planned stack is TypeScript, NestJS, React and Three.js, with a separate Python
  recognition service later. Compare the [roadmap](docs/roadmap.html) with actual files.
  Use [interview mode](docs/interview.md) only when the user requests an interview.
- Use fictional yards, cars and contacts in examples, tests and model prompts.
  Do not publish real layouts, addresses, photos, license plates, phone numbers,
  secrets or residents' activity history.

## Interface

Before creating, changing or reviewing UI, apply [natural-ui](.claude/skills/natural-ui/SKILL.md).
If the agent does not support skills, read the file and follow its instructions.
Open additional skills and [references](docs/design/README.md) as needed.
For a new design, compare two or three options using the [shared example](.claude/skills/natural-ui/references/yard.md).
Wait for the user's selection before approving the style. Preserve the current style for reviews and local fixes.
Review maps using [map-critique](.claude/skills/map-critique/SKILL.md).
After approval, use the root DESIGN.md for colors, typography, radii and spacing.

## Work and verification

- When creating commits, do not mention AI, AI tools, models or agents in commit
  subjects or bodies. Do not add AI attribution, generated-by signatures or
  AI co-author trailers. Describe the actual changes and their purpose.

- Check the current worktree and git status. Preserve other people's changes.
- Start with files needed for the task. Use local tools for search and formatting.
  During ordinary work, do not start other agents without a request.
  When the user requests autonomous work through Orca, follow the
  [orchestration workflow](docs/orca-workflow.md).
- Discover available commands from project files. Run checks relevant to the changed area.
  For documentation, check local links. Report what was verified and what remains unverified.
- When handing work to another agent, briefly state the objective, changed files,
  checks and next step. Exclude secrets, private data and the full chat transcript.
