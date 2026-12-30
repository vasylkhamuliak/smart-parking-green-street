# Security checks

Every stage of the [roadmap](../roadmap.html) from 00.6 ends with a security check of that stage's changes and affected
trust boundaries. A stage is not complete while a confirmed critical or high finding is open. No scan proves that
vulnerabilities are absent, so the check combines several methods.

## Choose the scope before starting a model scan

- **Ordinary stage:** compare the completed branch with its base. Review every changed security-relevant file, including
  configuration and deleted files, and follow affected callers, shared rules and trust boundaries far enough to judge the
  change. Use Claude Security's branch or commit change scan, or Codex Security's `security-diff-scan`. Do not request a
  whole-repository scan merely because a stage ended. Record the base and head commits and what related code was examined.
- **Full checkpoint:** scan the whole repository at stage 00.6, stage 08, stage 09 and before the pilot opens. Reuse a
  completed full scan as the baseline for later diff checks. Do not repeat it for unchanged code after every stage.
- **Expand scope:** inspect an unchanged area when the stage changes a shared validator, authentication or authorization,
  a data format, dependency, build or deployment setting, or a trust boundary that area relies on. Run another focused
  scan for that area if a diff scan cannot establish the effect. Escalate to a full scan only when affected areas cannot
  be bounded, the baseline has material coverage gaps, or the owner explicitly asks for one. State the reason first.
- **Small low-risk change:** for copy, styling or documentation with no executable behavior, inspect the diff and its
  security implications; skip the multi-agent model scan unless the change alters deployment, dependencies or exposed
  data. Review changes to security instructions for consistency with the actual tools. Record the decision. CI and
  relevant local checks still apply.
- **Quota:** run `make ai-status` before each model scan. Use medium effort for an ordinary diff scan; use high only for
  sign-in, permissions, uploads, deployment, secrets, an unresolved attack path or a full checkpoint. Start one scan at a
  time, read its coverage and findings, and decide whether a second pass is justified. Do not use the expensive
  `--change-scan-effort high` setting by default. Follow the 30% and 20% reserve rules in [workflow](workflow.md).

## Check at the end of a stage

1. **Threats.** Update the [threat model](../architecture/threat-model.md) only for new or changed data, roles, entry
   points and trust boundaries. The last task of each stage lists what to try.
2. **Automated checks.** For changed manifests or lockfiles, inspect the dependency diff and run
   `npm audit --audit-level=high` for the root lockfile or `npm audit --audit-level=high --prefix tools/lint` for its
   separate lockfile. Run the complete local `make security-scan` at full checkpoints, when a
   cross-cutting change needs it, or to investigate a relevant CI finding. CI still checks dependencies, CodeQL,
   and container images across the repository on each PR and weekly; GitHub secret scanning is separate. Inspect their
   results and failures.
3. **Tests.** Permission rules get API tests: another yard, another person's car, no session, a wrong role, a repeated request.
4. **Model scan.** Commit the stage in its branch and, when required by the scope above, scan its diff in a new session
   that did not write the code. Give it the relevant threat-model section and exact base/head commits. Settings are below.
5. **Second model.** Required for sign-in, permissions, uploads, deployment and secrets, and for the full scans.
   Optional for other stages.
6. **Triage.** Confirm each finding in the code or with a harmless local test. Fix critical and high ones and add a regression test.
   Fix medium and low ones, or record the reason and a target stage.
7. **Repeat** the affected checks after the fixes. Record the commit, tools, the model that actually ran, the results and gaps.

The owner authorized the stage security checks, including model scans when the chosen scope requires them, so they need
no separate permission. Model scans run several agents and use subscription quota. Run `make ai-status` first and follow
the limits in the [workflow](workflow.md).

## Models and tools

| Role | Model and effort | Tool |
| --- | --- | --- |
| Ordinary change scan | Claude Sonnet 5.6, medium | [Claude Security plugin](https://code.claude.com/docs/en/claude-security), `/claude-security scan my branch`, or Codex Security `security-diff-scan` when Claude is unavailable |
| Full checkpoint or high-risk change | Claude Opus 5.6, high | Claude Security plugin, with the full repository or the named high-risk diff as scope |
| Required second opinion | GPT-6.3 Astra, high | [Codex Security plugin](https://learn.chatgpt.com/docs/security/plugin), using the same scope |
| When Claude quota is low | Claude Sonnet 5.6, high only for high-risk work | The same Claude plugin, chosen with `/model` |
| Small diff between stages | The current model | `/security-review` |

The reasons are in [model research](model-research.md). On macOS the Claude plugin runs inside a session only. It adds about 1,900 tokens to
every session, so switch it off between scans: `claude plugin disable claude-security@claude-plugins-official`, then `enable` before the next one.
Its report goes to a `CLAUDE-SECURITY-*` directory, which Git ignores.

Claude Security offers branch and commit change scans and focused area scans. Check the coverage section after each
run: a diff scan may need supporting code to prove whether an issue is exploitable. The plugin's `high` effort and
`--change-scan-effort high` are different settings; the latter adds more agents and can cost several times more.

- The Claude plugin needs the Workflow tool. A chat inside Orca does not have it. Start a separate session there with
  `claude --model claude-opus-5-6 --effort high --settings '{"enableWorkflows":true}'`.
- Scan a clean worktree. It has no `private-yard/` and no `.env`, and work in the main directory does not disturb the scan.
- The Codex Security plugin is installed (0.1.34), but on 30 December 2026 GPT-6.3 Astra declined to scan this project before it read any
  file. Then try GPT-6.2 Astra and GPT-6.2 Sol with the same request, by the [fallback rule](models.md#decision-order).
  The plugin names [Daybreak access](https://chatgpt.com/cyber) as the official program for security work. Whether it changes the
  answer is not tested. If every version declines, report the second opinion as missing.

## Prevent problems while writing code

Apply [secure-code](../../.claude/skills/secure-code/SKILL.md) before changing an input, permission, output, dependency,
file or external service boundary. The existing [clean-code](../../.claude/skills/clean-code/SKILL.md) and
[feature-test](../../.claude/skills/feature-test/SKILL.md) skills cover separation of rules and behavior tests.
Claude's [security-guidance plugin](https://code.claude.com/docs/en/security-guidance) is an optional in-session layer:
its per-edit pattern check uses no model calls, while end-of-turn and commit reviews use additional Claude quota.
Do not enable its model-backed hooks automatically during a full scan. Codex Security's `security-diff-scan`,
`triage-finding` and `resolve-dependency-alert` help with review and response; they do not replace safe coding or
dependency checks before installation.

| Stack | Boundary to check while building |
| --- | --- |
| Now: Next.js, React, NestJS, Prisma, PostgreSQL, JSON yards | Client/server data exposure, HTML/SQL injection, request validation, yard ownership and concurrency |
| Stage 03–04: FastAPI, Python, Redis, WebSockets | Package provenance, service isolation, message authorization, untrusted serialized data and connection expiry |
| Stage 05–07: Three.js, forecasting, photos, local S3/SQS-compatible services | Bounded geometry and model inputs, image type/size/metadata, object access and forged queue messages |
| Stage 09–11: AWS and Telegram | IAM, buckets, secrets, signed callbacks, one-time linking codes and data sent to the right chat |

## Rules

- Test only the local stack and, from stage 09, our own server. Never test services or accounts of other people.
- The repository is public. Keep reports out of Git, issues, pull requests and CI logs until the problem is fixed.
  For the same reason, model scans run locally and not in GitHub Actions.
- Exclude `private-yard/`, `.env` files and real data from scans and prompts. Use fictional yards and accounts.
- Review every suggested patch like any other change. Do not apply patches automatically.
- Planted mistakes for comparing models stay in a local branch that is never pushed.

## Local scanners and token budget

Run `make security-scan` from the repository root with Node, npm and Docker available. It starts digest-pinned Semgrep and
Gitleaks containers and audits both npm lock files. The first run downloads the images. Semgrep downloads the registry packs
`p/typescript`, `p/react`, `p/nodejs`, `p/owasp-top-ten`, `p/dockerfile` and `p/github-actions`; these rules can change independently
of the pinned engine. Metrics and version checks are disabled. npm audit sends dependency metadata to the npm registry.

Semgrep and npm receive a temporary copy of tracked working files, including uncommitted edits; untracked files, private-yard,
environment files and symbolic links are excluded. Gitleaks reads the selected commit's ancestry from the local Git database,
with networking disabled and redacted output. It does not cover uncommitted secrets, other branches or deleted remote history.
Never run this command on the deliberately vulnerable comparison branch as evidence about the application branch.

Reports stay in ignored `security-report/`: `summary.md`, two SARIF files and two npm JSON reports. Each run replaces the previous
report. Terminal output contains counts and failure status only; do not copy detailed reports into CI or public discussions.
Exit 1 means a scanner failed or its report is incomplete; exit 0 means the scanners ran, even when findings need triage.
It does not mean the stage is secure or complete. Commands time out after ten minutes; network and Docker failures are blockers.
Parser warnings appear as `scan-coverage` entries in the summary. Check those and SARIF notifications before claiming coverage;
the scanners also skip unsupported files and Semgrep's default exclusions. Partial parser coverage is not a clean bill of health.

Read the short summary first, group duplicate findings, and open full reports and nearby code only when needed to confirm a
finding. Reuse evidence for the same commit and rerun affected tools after changes. Keep worker scopes bounded and send paths,
decisions and check results rather than whole transcripts. Token economy is secondary to coverage and confirmation: local
scanners do not replace the threat model, required independent reviews, full scans or comparison of models.
Run `make ai-status` before starting each scan and follow the 20% handover threshold in the [workflow](workflow.md).
