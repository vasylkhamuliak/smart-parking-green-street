# Security policy

Prevent problems while writing code. Use [clean-code](../../.claude/skills/clean-code/SKILL.md) for implementation and
[secure-code](../../.claude/skills/secure-code/SKILL.md) at trust boundaries. Validate untrusted inputs on the server, authorize
each object, use parameterized queries and escaped text, bound expensive work, keep secrets out of logs, and add focused
tests for concrete rejection and permission cases. A later scan is not a substitute for these controls.

## Finish a stage with proportionate checks

1. Inspect the stage diff, including configuration and deleted code. Record the base and head commits and the changed
   functionality. Update the relevant [threat-model](../architecture/threat-model.md) section only when its assumptions change.
2. For changed dependency manifests or lockfiles, review resolved versions, peer compatibility, origins and lifecycle scripts.
   Run `npm audit --audit-level=high` for the root or `npm audit --audit-level=high --prefix tools/lint` for the separate lint
   lockfile. An audit checks known advisories; it does not certify that a package is free of malware or defects.
3. Read relevant findings already available for this branch. Confirm them from the named code or configuration; use a small
   harmless local regression test when necessary. Do not mix planted benchmark defects into application findings.
4. Fix confirmed critical and high findings before closing a stage. Fix smaller findings when the benefit justifies the
   change; otherwise record the reason and target stage in the threat model. Rerun only affected checks after fixes.
5. Keep normal CI dependency, CodeQL and image checks and GitHub secret scanning. They cost no model tokens. Their automatic
   repository or dependency-graph coverage does not authorize a separate broad model scan.
6. Record checks, results, limitations and any decision to skip a separate scan. A stage can finish without a model scan;
   no stage finishes with a confirmed open critical or high finding.

## Exceptional model scans

A separate security scan is optional. Use one only for an unresolved serious risk in the changed functionality, a relevant
existing finding that focused checks cannot settle, or an explicit request. Do not start workers or compare models merely
because a stage ended. Full repository scans are not scheduled for stages 00.6, 08, 09 or the pilot.

- Limit each scan to functionality and files changed during that stage, using exact base/head commits and an explicit path
  list. Do not discover unrelated issues in unchanged areas. If the claim cannot be settled within that scope, record the
  missing evidence rather than expanding silently. A full scan requires a new explicit request from the owner.
- Run `make ai-status` before every scan, including a retry or second opinion. Read all relevant short, weekly and model
  windows and check that the account matches the one Orca uses. If data is unknown, retry once; do not start without reliable data.
- Do not start a model scan at 30% or less in any relevant window, or when the planned scan and checkpoint cannot reasonably
  finish above the 20% reserve. Defer it, record the reason and reset time, and offer an eligible provider if needed.
  Follow the [workflow](workflow.md) for checkpoints and handover; never spend the reserve on another scan.
- Use one bounded pass at medium effort. High effort and a second opinion need a concrete unresolved reason. Read the short
  report first; inspect full evidence only for relevant findings. Reuse evidence for the same revision. Never restart a
  cancelled full scan or comparison automatically after a quota reset.
- Use the available Claude Security change-scan or Codex Security `security-diff-scan` tools only for the selected scope.
  The [model guide](models.md) supplies preferences if a scan is justified; it is not a requirement to run one.

## Tools and privacy

`make security-scan` is a manual full diagnostic left available only for an explicit full-scan request. It starts
digest-pinned Semgrep and Gitleaks containers and audits both npm lockfiles. Do not run it as a routine stage check;
a dependency audit alone does not need Semgrep, a history scan or a model.

Semgrep downloads registry rule packs; these can change independently of the pinned engine. Metrics and version checks
are disabled. npm audit sends dependency metadata to the npm registry. Semgrep and npm use a temporary copy of tracked
working files, including uncommitted edits, excluding private-yard, environment files, untracked files and symbolic links.
Gitleaks reads the selected commit's ancestry with networking disabled and redacted output; it does not cover uncommitted
secrets or other branches.

Reports remain in ignored `security-report/`: a short summary, SARIF and npm JSON. A new full diagnostic replaces them.
Terminal output contains counts and failure status only. Exit 1 means a scanner failed or a report is incomplete; exit 0
means tools ran, including runs with findings. Parser notifications marked `scan-coverage` and default tool exclusions
limit coverage. Neither a successful command nor zero findings proves that vulnerabilities are absent.

Test only the local test stack and, from stage 09, our own server. Use fictional data. Exclude `private-yard/`, environment
files, credentials and real activity. Keep unremediated reports out of Git, PRs, issues and CI logs. Review proposed patches;
never apply them automatically. Keep the existing planted-error worktree private and delete it only after the owner's
confirmation. The cancelled benchmark is not a production security assessment.

## Stage 00.6 closeout

On 30 December 2026 the owner cancelled the unfinished full scan and model comparison to conserve quota. The final scope
is dependency health and triage of existing application-branch findings. Intermediate Claude artifacts are not a finished
assessment; the fallback report covers deliberately planted defects and supplies no measured comparison winner.

The dependency update repairs the known moderate minimatch advisory in Nest CLI without a major upgrade and pins its
schematics to the compatible 12.0 line. Official GitHub Actions are pinned to the commits resolved from their existing v7
tags. No new model scan is required for this closeout. The [threat model](../architecture/threat-model.md) records the
dependency decisions, existing warnings and accepted coverage gaps.

Local verification after the dependency changes: both npm audits report zero known vulnerabilities; the installed dependency
tree has no reported peer or missing-package problems; `make check`, 19 API tests and 69 browser tests pass. Local documentation
links and roadmap script syntax pass. CI and container vulnerability checks were not rerun for this revision, and no package
provenance or malware audit was performed. These results establish the tested behavior and known-advisory status only.

## Stage 01 closeout

Base `d21eff0`, implementation `e2dfbbe`. The scope covers yard membership and roles, local account access, invitation
redemption, layout revision persistence, session references, request handling and the editor controls for these flows.

The review checked the stage diff and existing application findings in the [threat model](../architecture/threat-model.md).
The dependency graph and lockfiles are unchanged. The root npm audit reports zero known vulnerabilities.
All 25 isolated PostgreSQL API tests and 77 browser tests pass. The request ID on a test stack response matches its
structured completion log. The migration test uses a saved fictional yard at revision 5 with its existing snapshot.

A separate model scan was skipped because the owner requested focused checks. The development database and production
deployment were outside the verification scope. The [spec](../specs/stage-01-access.md) names the local verification.
