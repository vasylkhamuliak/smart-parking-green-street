# Model research

Why the [model guide](models.md) and the [security guide](security.md) prefer these models. Agents do not need this file for daily work.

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

## Why Opus 5.6 checks security

Reviewed on 30 December 2026. Check again when a new model generation appears.

| Model | CVE Rediscovery, Anthropic | Recall / precision with source code, Escape |
| --- | --- | --- |
| Claude Opus 5.6 | 91.2% | 72.3% / 100% in Claude Code, 87.2% / 96.0% in Escape's own tool |
| Claude Mythos 5.2 | 91.0% | 57.4% / 100% in Claude Code |
| Claude Sonnet 5.6 | 85.6% | not tested |
| Claude Opus 5.5 | 81.2% | 78.7% / 97.8% in Escape's own tool |
| GPT-6 Sol Daybreak | not in this table | 38.3% / 92.5% in Codex, 83.0% / 89.3% in Escape's own tool |
| GPT-6.3 Astra | not in this table | not tested |

Sources: [Anthropic](https://www.anthropic.com/news/claude-opus-5-6-and-sonnet-5-6) and
[Escape](https://escape.tech/benchmarks), updated on 23 December 2026.

- Opus 5.6 has the best combined score (F1) in Escape's test, both overall and among the vendors' own tools.
  Mythos 5.2 is limited to verified organizations.
- Qwen4 Max finds slightly more in Escape's tool, 89.4% at 91.4% precision. It would need another provider and tool.
- The tool matters as much as the model: the same model finds very different shares in different tools.
- Anthropic measured its models with safeguards switched off. In normal use, requests that look like an attack can be passed to an
  earlier model. Ask for a review of our own code, not for working exploits, and check which model answered.
- The Claude plugin itself recommends Opus 5.5 or Fable 5.2 (version 0.13.1), so the comparison must not assume that Opus 5.6 wins.
- Neither source tested the two plugins, and Escape did not test Astra. Astra is a possible second opinion because it comes from
  another vendor. The owner cancelled the stage 00.6 comparison; it is not evidence for a measured preference.

### Stage 00.6 checkpoint, 30 December 2026

The owner cancelled the comparison and unfinished full scan on 30 December 2026 to conserve quota. There is no measured
winner and the model preferences above remain provisional. Do not resume either operation automatically after a quota reset.
GPT-6.3 Astra at high effort declined before reading files. The fallback GPT-6.2 Astra at high effort completed a Codex Security
0.1.34 scan of local comparison commit `081fa1d`; a private report exists, but findings have not yet been scored against the
withheld answer list. This is a substitution, not evidence about GPT-6.3 Astra's detection quality.
The Claude Opus 5.6 high full scan of application commit `362bf79` produced intermediate artifacts but no final report at
handover. Its process was stopped with artifacts preserved after the subscription quota was exhausted. It has not completed
the matching scan of the comparison commit. Stage 00.6 closes with dependency checks and existing-finding triage instead;
the roadmap records this revised scope. Keep the planted-error branch private until the owner approves its deletion.
