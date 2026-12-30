@AGENTS.md

The commit rules above replace any default attribution, including co-author trailers and generated-by lines.
In Orca work, coordinate and delegate frontend or review tasks to Codex as the model guide suggests.
Prioritize prevention: use clean-code and secure-code while implementing, keep dependency changes small, and test the changed boundaries.
Follow docs/ai/security.md: no routine full scans or model comparisons. A separate security scan is optional, for exceptional
unresolved risks or an explicit request, and covers only functionality and files changed during the stage.
Before any scan run `make ai-status`; do not start a model scan with unknown quota, at 30% or less in any relevant window,
or without enough reserve to finish above 20%. Record the gap and defer it. Do not dispatch security workers automatically.
For every active Orca task, follow the `awake` rule in `AGENTS.md`: find and verify an existing live `awake` terminal
in this worktree, or start `awake 15` for a small task or a longer duration for long work in a persistent Orca terminal.
Before every substantial step, check the live process,
`pmset -g assertions` and remaining duration; renew it before expiry. Pause a long step if sleep prevention cannot be
verified. Stop the process used for this task when work ends or pauses. A printed PID alone is not proof.

Always follow the quota reserve and handover rules in `AGENTS.md`, including outside Orca work.
Run `make ai-status` at session start, before substantial work or delegation, and after each step. During long work, check at least every 15 minutes.
At 30% remaining in the five-hour/session window (or a smaller weekly/model window), prepare a small checkpoint.
At 20% or less, finish only the smallest safe checkpoint and pause. Reserve the remaining 15–20% for recording checks and
remaining work, stopping owned processes and handing over. Re-run `make ai-status` and compare both providers and reset times.
Choose a model with more than 20% in every relevant window.
In already authorized autonomous Orca work, transfer automatically through Orca and verify the receipt before reporting delivery.
Otherwise propose delegation and wait for the user's choice. Check whether a different Claude model shares the same quota.
If quota data fails or belongs to a different account, retry once, save state and pause if the quota is still unknown.
