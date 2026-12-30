# Security checks

Every stage of the [roadmap](../roadmap.html) from 00.6 ends with a security check. A stage is not complete while a confirmed
critical or high finding is open. No scan proves that vulnerabilities are absent, so the check combines several methods.

## Check at the end of a stage

1. **Threats.** Update the [threat model](../architecture/threat-model.md) with new data, roles and entry points. The last task of each stage lists what to try.
2. **Automated checks.** Run `make security-scan` locally first (see below). CI checks dependencies, code (CodeQL) and container
   images, and GitHub looks for secrets. All must pass.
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

The reasons are in [model research](model-research.md). On macOS the Claude plugin runs inside a session only. It adds about 1,900 tokens to
every session, so switch it off between scans: `claude plugin disable claude-security@claude-plugins-official`, then `enable` before the next one.
Its report goes to a `CLAUDE-SECURITY-*` directory, which Git ignores.

- The Claude plugin needs the Workflow tool. A chat inside Orca does not have it. Start a separate session there with
  `claude --model claude-opus-5-6 --effort high --settings '{"enableWorkflows":true}'`.
- Scan a clean worktree. It has no `private-yard/` and no `.env`, and work in the main directory does not disturb the scan.
- The Codex Security plugin is installed (0.1.34), but on 30 December 2026 GPT-6.3 Astra declined to scan this project before it read any
  file. Then try GPT-6.2 Astra and GPT-6.2 Sol with the same request, by the [fallback rule](models.md#decision-order).
  The plugin names [Daybreak access](https://chatgpt.com/cyber) as the official program for security work. Whether it changes the
  answer is not tested. If every version declines, report the second opinion as missing.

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
