#!/usr/bin/env bash

set -u

exit_code=0

has_command() {
    command -v "$1" >/dev/null 2>&1
}

find_codex() {
    local extension_root candidate candidates last_index

    if has_command codex; then
        command -v codex
        return
    fi

    shopt -s nullglob
    for extension_root in \
        "$HOME/.vscode/extensions" \
        "$HOME/.vscode-insiders/extensions" \
        "$HOME/.cursor/extensions" \
        "$HOME/.windsurf/extensions"; do
        candidates=("$extension_root"/openai.chatgpt-*/bin/*/codex)
        if ((${#candidates[@]} > 0)); then
            last_index=$((${#candidates[@]} - 1))
            candidate="${candidates[$last_index]}"
            if [[ -x "$candidate" ]]; then
                shopt -u nullglob
                printf '%s\n' "$candidate"
                return
            fi
        fi
    done
    shopt -u nullglob

    return 1
}

format_epoch() {
    local epoch="$1"

    if date -r "$epoch" '+%d %b %Y, %H:%M %Z' 2>/dev/null; then
        return
    fi

    date -d "@$epoch" '+%d %b %Y, %H:%M %Z' 2>/dev/null || printf '%s' "$epoch"
}

print_codex_status() {
    local codex_bin missing response plan window used duration reset label left

    printf 'Codex\n'

    missing=''
    if ! codex_bin="$(find_codex)"; then
        missing='codex (CLI or VS Code extension)'
    fi
    if ! has_command expect; then
        missing="${missing:+$missing, }expect"
    fi
    if ! has_command jq; then
        missing="${missing:+$missing, }jq"
    fi

    if [[ -n "$missing" ]]; then
        printf '  Unavailable: missing %s.\n' "$missing"
        return 1
    fi

    if ! response="$(AI_STATUS_CODEX_BIN="$codex_bin" expect <<'EXPECT'
log_user 0
match_max 1000000
set timeout 30

set codex_bin $env(AI_STATUS_CODEX_BIN)
spawn $codex_bin app-server --listen stdio://
send -- "{\"id\":1,\"method\":\"initialize\",\"params\":{\"clientInfo\":{\"name\":\"ai-status\",\"version\":\"1.0\"},\"capabilities\":{\"experimentalApi\":true}}}\r"

expect {
    -re {(\{[^\r\n]*\"id\":1[^\r\n]*\"result\"[^\r\n]*\})\r?\n} {}
    timeout { puts stderr "Codex initialization timed out."; exit 1 }
    eof { puts stderr "Codex exited during initialization."; exit 1 }
}

send -- "{\"method\":\"initialized\",\"params\":{}}\r"
send -- "{\"id\":2,\"method\":\"account/rateLimits/read\",\"params\":null}\r"

expect {
    -re {(\{[^\r\n]*\"id\":2[^\r\n]*\"result\"[^\r\n]*\})\r?\n} {
        puts $expect_out(1,string)
    }
    timeout { puts stderr "Codex rate-limit request timed out."; exit 1 }
    eof { puts stderr "Codex exited before returning rate limits."; exit 1 }
}

close
wait
EXPECT
    )" || ! jq -e '.result.rateLimits' >/dev/null 2>&1 <<<"$response"; then
        printf '  Unavailable: could not read rate limits. Try Codex CLI /status.\n'
        return 1
    fi

    plan="$(jq -r '.result.rateLimits.planType // "unknown"' <<<"$response")"
    printf '  Plan: %s\n' "$plan"

    for window in primary secondary; do
        used="$(jq -r ".result.rateLimits.$window.usedPercent // empty" <<<"$response")"
        duration="$(jq -r ".result.rateLimits.$window.windowDurationMins // empty" <<<"$response")"
        reset="$(jq -r ".result.rateLimits.$window.resetsAt // empty" <<<"$response")"

        if [[ -z "$used" ]]; then
            continue
        fi

        case "$duration" in
            300) label='5-hour' ;;
            10080) label='Weekly' ;;
            *) label="${duration:-Unknown-minute} window" ;;
        esac

        left=$((100 - used))
        if [[ -n "$reset" ]]; then
            printf '  %-9s %3d%% left — resets %s\n' "$label:" "$left" "$(format_epoch "$reset")"
        else
            printf '  %-9s %3d%% left\n' "$label:" "$left"
        fi
    done
}

format_age() {
    local seconds="$1"

    if ((seconds < 60)); then
        printf '%ds' "$seconds"
    else
        printf '%dm' "$((seconds / 60))"
    fi
}

# Written by ai-claude-statusline.sh from the statusLine rate_limits payload (no TUI, no tokens).
print_claude_from_cache() {
    local cache_file max_age now updated age rows key used reset label

    cache_file="${XDG_CACHE_HOME:-$HOME/.cache}/ai-status/claude-rate-limits.json"
    max_age="${AI_CLAUDE_MAX_AGE:-600}"

    has_command jq || return 1
    [[ -r "$cache_file" ]] || return 1

    now="$(date +%s)"
    updated="$(jq -r '.updated_at // empty' "$cache_file" 2>/dev/null)"
    [[ "$updated" =~ ^[0-9]+$ ]] || return 1

    age=$((now - updated))
    ((age <= max_age)) || return 1

    # A window whose resets_at has passed is stale even if the cache itself is fresh.
    rows="$(jq -r --argjson now "$now" '
        .rate_limits
        | to_entries[]
        | select(.key == "five_hour" or .key == "seven_day")
        | select((.value.resets_at // 0) > $now)
        | [.key, (.value.used_percentage | floor), .value.resets_at]
        | @tsv
    ' "$cache_file" 2>/dev/null)"
    [[ -n "$rows" ]] || return 1

    printf '  Source: statusline cache (%s ago)\n' "$(format_age "$age")"

    while IFS=$'\t' read -r key used reset; do
        case "$key" in
            five_hour) label='Current session:' ;;
            seven_day) label='Weekly:' ;;
        esac
        printf '  %-16s %3d%% left — resets %s\n' "$label" "$((100 - used))" "$(format_epoch "$reset")"
    done <<<"$rows"
}

# Live read: `claude -p /usage` is a local command (no model call, no TUI, no onboarding wizard).
print_claude_live() {
    local out line label used reset found=1

    has_command claude || return 1
    has_command perl || return 1

    out="$(perl -e 'alarm 60; exec @ARGV' claude -p '/usage' 2>/dev/null)" || return 1

    while IFS= read -r line; do
        [[ "$line" =~ ^Current\ (session|week\ \(([^\)]+)\)):\ ([0-9]+)%\ used\ ·\ (.*\ ·\ )?resets\ (.+)$ ]] || continue
        case "${BASH_REMATCH[1]}" in
            session) label='Current session:' ;;
            "week (all models)") label='Weekly:' ;;
            *) label="Weekly ${BASH_REMATCH[2]}:" ;;
        esac
        used="${BASH_REMATCH[3]}"
        reset="${BASH_REMATCH[5]}"
        printf '  %-16s %3d%% left — resets %s\n' "$label" "$((100 - used))" "$reset"
        found=0
    done <<<"$out"

    return "$found"
}

print_claude_status() {
    printf '\nClaude\n'

    print_claude_live && return 0
    printf '  Live /usage failed, trying the statusline cache.\n'
    print_claude_from_cache && return 0
    printf '  Unavailable: run `claude -p /usage` by hand to see the error.\n'
    return 1
}

# Match the recorded wrapper, its timed child and that child's sleep assertion.
print_awake_status() {
    local owner="${AWAKE_PID:-}" child pid remaining
    [[ "$owner" =~ ^[1-9][0-9]*$ ]] || return 1
    ps -p "$owner" -o command= | grep -E '(^|[ /])awake [0-9]+$' >/dev/null || return 1
    child="$(ps -axo pid=,ppid=,etime=,command= | awk -v parent="$owner" '
        $2 == parent && $4 ~ /(^|\/)caffeinate$/ && $5 == "-dims" && $6 == "-t" && $7 ~ /^[0-9]+$/ {
            if ($3 !~ /^[0-9:]+$/) next
            n = split($3, t, ":")
            elapsed = t[n] + 60*t[n-1] + (n == 3 ? 3600*t[1] : 0)
            if ($7 > elapsed) print $1, $7 - elapsed
        }')"
    read -r pid remaining <<<"$child"
    [[ -n "$pid" ]] || return 1
    pmset -g assertions | grep -E "pid $pid[(]caffeinate[)].*Prevent(UserIdle)?SystemSleep" >/dev/null || return 1
    printf 'awake %s / caffeinate %s: %ss left\n' "$owner" "$pid" "$remaining"
}

if [[ "${1:-}" == --brief ]]; then
    set -o pipefail
    for provider in codex claude; do
        "print_${provider}_status" | awk -v name="$provider" '
            /% left/ {
                sub(/ left.*/, "")
                $1 = $1
                summary = summary " " $0
                if (/^(5-hour|Current session):/) session = 1
                if (/^Weekly:/) weekly = 1
            }
            /Source: statusline cache/ { summary = " " $0 }
            END {
                printf "%s%s", name, summary
                if (!session || !weekly) { print " incomplete"; exit 1 }
                print ""
            }' || exit_code=1
    done
    if ! print_awake_status; then
        echo 'awake unverified (set AWAKE_PID to the recorded wrapper PID)'
        exit_code=1
    fi
    exit "$exit_code"
fi

print_codex_status || exit_code=1
print_claude_status || exit_code=1

exit "$exit_code"
