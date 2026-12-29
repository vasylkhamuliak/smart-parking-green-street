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
| Security check at the end of a stage | claude | claude-opus-5-6 | high |
| Second opinion on security | codex | gpt-6.3-astra | high |

The [security guide](security.md) explains the last two rows and when the second opinion is required.

## Decision order

1. Follow the [workflow](workflow.md) for quota checks, recovery and checkpoints.
   Run `make ai-status` before significant stages. Use the smallest relevant remaining
   percentage. A provider below 20% is ineligible for new implementation work.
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
4. Use the installed orchestration skill. When the user authorizes the named models,
   pass the exact ID with `--model` and supported level with `--effort` to
   `orca orchestration worker-start`. Omit effort for default. If the skill requires
   an explicit user selection and none was given, retain the configured defaults.
   Give each worker a bounded task, paths, write permissions and acceptance criteria.
5. Record run, task and dispatch IDs, requested and effective model and effort
   from the launch receipt when available, and the completion report. Mark missing
   evidence unknown. Verify files and checks. A simulated quota decision does
   not prove automatic recovery from a real provider limit.

## Why Opus coordinates

Reviewed on 29 December 2026. Check again when a new model generation appears.

A coordinator reads reports, splits work, writes shared contracts and judges findings. A mistake there spreads to every worker,
while its share of the tokens stays small if workers do the implementation.

| Model | FrontierCode 2.0, highest effort | Terminal-Bench 4.1 | API price per 1M tokens, input / output |
| --- | --- | --- | --- |
| Claude Opus 5.6 | 57.6% | 73.0% | $4 / $20 |
| Claude Sonnet 5.6 | 52.1% | 67.9% | $2 / $10 |
| Claude Fable 5.2 | 50.2% | 68.0% | $8 / $40 |
| GPT-6.3 Astra | not in this table | 67.3% | $8 / $40 |

The Claude rows come from [Anthropic](https://www.anthropic.com/news/claude-opus-5-6-and-sonnet-5-6) and the Astra row from
[OpenAI](https://openai.com/index/introducing-gpt-6-3-astra/). Vendors run their own setups, so compare them with care.
At medium effort Anthropic reports 56% for Opus and 47% for Sonnet on FrontierCode, so medium is enough to start.

- None of these benchmarks measures coordination directly. The choice is an inference from long-running coding results,
  Anthropic's [advice](https://code.claude.com/docs/en/model-config) to start complex, multi-step work with Opus, and its
  [research system](https://www.anthropic.com/engineering/multi-agent-research-system), where an Opus lead with Sonnet workers did better
  than a single Opus agent.
- The same article warns that multi-agent systems use many more tokens and that most coding tasks split less well than research.
  Small tasks stay in one chat.
- Fable 5.2 costs twice as much as Opus and is not ahead of it in these tests. Its use can be billed outside a plan's limits.
- Astra stays the independent reviewer and the specialist for geometry and complex frontend work.

Use Sonnet 5.6 at medium effort as the coordinator when Claude's smallest remaining window is 20-39%, or for a stage with
one worker and a clear specification.
