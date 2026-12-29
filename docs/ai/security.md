# Security checks

Every stage of the [roadmap](../roadmap.html) from 00.6 ends with a security check. A stage is not complete while a confirmed
critical or high finding is open. No scan proves that vulnerabilities are absent, so the check combines several methods.

## Check at the end of a stage

1. **Threats.** Update the threat model with new data, roles and entry points. The last task of each stage lists what to try.
2. **Automated checks.** Stage 00.6 adds dependency, static code, secret and container image checks to CI. All must pass.
3. **Tests.** Permission rules get API tests: another yard, another person's car, no session, a wrong role, a repeated request.
4. **Model scan.** Commit the stage in its branch and scan the diff in a new session that did not write the code. Give the
   scan the threat model. Settings are below.
5. **Second model.** Required for sign-in, permissions, uploads, deployment and secrets, and for the full scans.
   Optional for other stages.
6. **Triage.** Confirm each finding in the code or with a harmless local test. Fix critical and high ones and add a regression test.
   Fix medium and low ones, or record the reason and a target stage.
7. **Repeat** the affected checks after the fixes. Record the commit, tools, the model that actually ran, the results and gaps.

Scan the whole repository instead of the diff in stages 00.6, 08 and 09, and before the pilot opens.

The owner requested these scans for every stage, so they need no separate permission. They run several agents and use the
subscription quota. Run `make ai-status` first and follow the limits in the [workflow](workflow.md).

## Models and tools

| Role | Model and effort | Tool |
| --- | --- | --- |
| Main check | Claude Opus 5.6, high | [Claude Security plugin](https://code.claude.com/docs/en/claude-security), `/claude-security scan my branch at high` |
| Second opinion | GPT-6.3 Astra, high | [Codex Security plugin](https://learn.chatgpt.com/docs/security/plugin) |
| When Claude quota is low | Claude Sonnet 5.6, high | The same Claude plugin, chosen with `/model` |
| Small diff between stages | The current model | `/security-review` |

Neither plugin is installed yet. That is part of stage 00.6. On macOS the Claude plugin runs inside a session only.

## Why Opus 5.6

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
- Neither source tested the two plugins, and Escape did not test Astra. Astra is the second opinion because it comes from another
  vendor and already reviews this project. The comparison in stage 00.6 will confirm or change this choice.

## Rules

- Test only the local stack and, from stage 09, our own server. Never test services or accounts of other people.
- The repository is public. Keep reports out of Git, issues, pull requests and CI logs until the problem is fixed.
  For the same reason, model scans run locally and not in GitHub Actions.
- Exclude `private-yard/`, `.env` files and real data from scans and prompts. Use fictional yards and accounts.
- Review every suggested patch like any other change. Do not apply patches automatically.
- Planted mistakes for comparing models stay in a local branch that is never pushed.
