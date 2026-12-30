# Orca model selection for Smart Parking

Use these preferences for autonomous Orca tasks. Explicit user choices take priority.
The chat that starts the run coordinates it. Prefer Claude Opus 5.6 at medium effort for that chat.
Worker settings do not change the coordinator's model.

| Work | Agent | Preferred model ID | Effort |
| --- | --- | --- | --- |
| Coordination: planning, shared contracts, delegation, final integration | claude | claude-opus-5-6 | medium |
| Backend, NestJS, database, tests | claude | claude-sonnet-5-6 | medium |
| Difficult debugging, refactoring, concurrency | claude | claude-sonnet-5-6 | high |
| Small documentation edits and synthetic fixtures | claude | claude-haiku-5-5 | default |
| Unresolved architecture tradeoffs or critical algorithms | claude | claude-opus-5-6 | high |
| Ideas, alternative approaches, React, CSS, accessibility | codex | gpt-6-sol | medium |
| Three.js, geometry, complex frontend work | codex | gpt-6.3-astra | medium |
| Independent review of significant implementation changes | codex | gpt-6.3-astra | medium |
| Independent review of Codex implementation | claude | claude-sonnet-5-6 | medium |
| Exceptional, explicitly scoped security diff | claude | claude-sonnet-5-6 | medium |
| Unresolved serious risk in the changed functionality | claude | claude-opus-5-6 | high |
| Second opinion, only when justified or requested | codex | gpt-6.3-astra | high |

The [security guide](security.md) makes scans optional and limits them to changed functionality and files.
Do not start a model scan unless every relevant quota window exceeds 30% and the planned work can finish above 20%.

## Decision order

1. Follow the [workflow](workflow.md) for quota checks, recovery and checkpoints.
   Run `make ai-status` before significant stages. Use the smallest relevant remaining
   percentage. A provider at or below 20% is ineligible for new implementation work or scans.
   Switching models within the same subscription may share the same limit.
   If Claude is low, use Codex Sol medium for routine implementation. If Codex
   is low, use Sonnet medium for frontend or high for difficult tasks. When
   independent review is unavailable, report that and run local checks.
2. Use local commands for search, formatting and tests. Handle small tasks directly
   when delegation overhead outweighs the benefit. Prefer one active worker at a time.
   Raise the coordinator to high effort only for a specific unresolved problem. Stay within subscriptions.
3. Check `orca agent models --worktree current` once per run and refresh on mismatch.
   IDs above were listed locally. Verify effort support before requesting it.
   If a model is missing, prefer Sonnet 5.6 or GPT-6 Sol on an eligible provider.
   Report substitutions. If an explicit model test cannot run, report it as blocked.
   If a model refuses, fails or gives a poor result, try other versions, one at a time: first the nearest
   version of the same family, then another family of the same provider, then the other provider.
   Give each the same honest task. Never hide its purpose or reword it to get past a refusal.
   Stop after three models. Record for each the exact ID, the effort and why it did not work.
4. Use the installed orchestration skill. When the user authorizes the named models,
   pass the exact ID with `--model` and supported level with `--effort` to
   `orca orchestration worker-start`. Omit effort for default. If the skill requires
   an explicit user selection and none was given, retain the configured defaults.
   Give each worker a bounded task, paths, write permissions and acceptance criteria.
5. Record run, task and dispatch IDs, requested and effective model and effort
   from the launch receipt when available, and the completion report. Mark missing
   evidence unknown. Verify files and checks. A simulated quota decision does
   not prove automatic recovery from a real provider limit.

Use Sonnet 5.6 at medium effort as the coordinator when Claude's smallest remaining window is 21-39%, or for a stage with
one worker and a clear specification. The reasons and benchmarks are in [model research](model-research.md).
