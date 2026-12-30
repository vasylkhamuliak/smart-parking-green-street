---
name: secure-code
description: Prevent injection, access-control and dependency risks while implementing SPGS features. Use before changing a trust boundary, external input, permission, file or external service integration, or adding/updating a dependency. Skip pure copy, styling and documentation.
---

# Secure code for SPGS

Use the [threat model](../../../docs/architecture/threat-model.md) and the current feature's spec. Keep this pass
focused on the changed behavior; the [security policy](../../../docs/ai/security.md) prioritizes prevention and focused tests.
Separate model scans are optional and exceptional, limited to functionality and files changed in the stage. They do not
replace this implementation pass. Check `make ai-status` first; do not begin with unknown quota, 30% or less in a relevant
window, or insufficient reserve to finish above 20%. Record the gap instead of launching another scan.

## Before coding

1. Name the untrusted input, the asset it could affect, and where the trust boundary is enforced. Include indirect
   inputs from saved JSON, WebSocket messages, jobs, third-party APIs and model results. Do not trust a client check.
2. Put validation and permission checks at the receiving boundary. In `apps/api`, authorize the yard and object for
   each read and write; a valid id or logged-in user alone is insufficient. In `packages/yard`, keep geometry rules
   shared by browser and API. Return only fields the caller needs, and keep secrets and personal data out of logs.
3. Trace the value to each sensitive operation. Use Prisma's query API or parameter binding; never interpolate input
   into SQL or use `$queryRawUnsafe`/`$executeRawUnsafe` with it. Keep identifiers and sort keys on a fixed allowlist.
   Never build a shell command, HTML, URL, filesystem path or template from unchecked input. React text rendering
   escapes text; avoid raw HTML and unsafe DOM APIs. For outbound URLs, restrict hosts and block internal network
   targets before fetching. Treat cached or queued results as untrusted when read back.
4. Bound size, depth, time and rate at the earliest practical boundary. For uploads, verify file type from content,
   enforce size limits, remove metadata, avoid user-controlled storage keys and recheck access on download. For
   Python services, do not load untrusted pickle or model files. For Telegram and WebSockets, bind each message to
   an authenticated identity and the yard it may access. For AWS, scope IAM, S3 and SQS permissions to the resource.

## Before adding or updating a dependency

1. Check whether the platform or an existing package already solves the need. Verify the exact package name,
   publisher, repository, maintenance, license and release history. Review new transitive packages and install
   scripts; a clean advisory scan does not prove a package is trustworthy.
2. Pin the chosen version in the manifest and lockfile. Generate and review the lockfile without running install
   scripts, then install from that reviewed lockfile with `npm ci`. For a new package, inspect it in an isolated
   environment without install scripts first; allow required scripts only after review. Check npm advisories and
   [signatures/provenance](https://docs.npmjs.com/viewing-package-provenance/)
   where available, and the project's Dependabot, CodeQL and image-scan results. Do not use `npm audit fix --force`
   or an unpinned `npx -y` command to resolve a warning.
3. When Python arrives, choose a lockfile and hash-verified or otherwise reproducible installs, audit Python packages
   in CI, and pin base images and GitHub Actions by digest or commit. Record why a new dependency is needed and what
   was checked. Use the installed `codex-security:resolve-dependency-alert` skill for an existing alert.

## Before finishing

- Add a failing test for a concrete hostile input or forbidden cross-yard action when behavior changed. Check that
  rejected input leaves stored data unchanged and errors reveal no internals. Run the affected tests.
- Review the diff for new interpreters, raw SQL/HTML, filesystem and network sinks, permissions, secrets, logging and
  dependency changes. If one is present, name the control and the test or review that supports it.
