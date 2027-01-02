# Before the first $(shell): Make 4.4 gives it the exported variables, and exporting `file='$(shell ...)'` would run it.
unexport file confirm

COMPOSE := docker compose
# Images are per working directory, so another worktree never runs this code.
TEST_ID := $(shell printf '%s' "$(CURDIR)" | cksum | cut -d' ' -f1)
# One project per run ($$$$ is the shell of the recipe), so parallel runs share no container, network or database.
# -p wins over COMPOSE_PROJECT_NAME, which could point the tests at the development stack.
TEST_COMPOSE = SPGS_TEST_IMAGE=spgs-test-$(TEST_ID) docker compose -p spgs-test-$(TEST_ID)-$$$$ -f compose.test.yaml

# A throwaway web stack on a free port, removed when the recipe ends.
define with_web_stack
export SPGS_TEST_PORT=$$(node scripts/free-port.mjs); export E2E_BASE_URL=http://127.0.0.1:$$SPGS_TEST_PORT; \
trap '$(TEST_COMPOSE) --profile tools down' EXIT; trap 'exit 130' INT TERM; \
$(TEST_COMPOSE) --profile tools build migrate api web analytics && \
$(TEST_COMPOSE) run --rm migrate && \
$(TEST_COMPOSE) up --wait web
endef

.PHONY: ai-status
ai-status:
	@./scripts/ai-status.sh

.PHONY: ai-brief
ai-brief:
	@./scripts/ai-status.sh --brief

# Manual full diagnostic, only on an explicit request; not a routine stage check. Reports stay ignored.
.PHONY: security-scan
security-scan:
	node scripts/security-scan.mjs

# CodeGraph index in .codegraph/. The first run builds it, later runs sync changed files.
.PHONY: codegraph reindex codegraph-install
codegraph: codegraph-install
	@if [ -d .codegraph ]; then codegraph sync; else codegraph init --yes; fi

reindex: codegraph-install
	@if [ -d .codegraph ]; then codegraph index; else codegraph init --yes; fi

codegraph-install:
	@command -v codegraph >/dev/null || npm install -g @colbymchenry/codegraph@1.6.2

.PHONY: install test typecheck lint format format-check validate-yard validate-pilot check test-analytics
install:
	npm ci
	npm ci --prefix tools/lint
	npm run generate -w @spgs/api

test:
	npm test

typecheck:
	npm run typecheck
	npm run typecheck:e2e

lint:
	npm run lint

format:
	npm run format

format-check:
	npm run format:check

validate-yard:
	node packages/yard/src/cli.ts packages/yard/fixtures/valid

validate-pilot:
	node packages/yard/src/cli.ts --draft --optional private-yard/pilot-v1.json

check:
	@$(MAKE) -j5 typecheck test validate-yard lint format-check

test-analytics:
	cd services/analytics && uv run --locked python -m pytest -q

# In a linked worktree these targets need its own stack, or Compose would fall back to the main one.
.PHONY: own-stack
own-stack:
	@[ "$$(git rev-parse --path-format=absolute --git-dir 2>/dev/null)" = "$$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" ] || \
	case "$${COMPOSE_PROJECT_NAME:-$$(sed -n 's/^COMPOSE_PROJECT_NAME=//p' .env 2>/dev/null)}" in \
	spgs-wt-*) ;; \
	*) echo "This worktree has no stack of its own. Run \`make wt-up\` first." >&2; exit 1 ;; \
	esac

.PHONY: up down restart logs migrate migrate-rollback migrate-status migration
up down restart logs migrate migrate-rollback migrate-status app-admin seed preview-up phone-up phone-down: own-stack

up:
	$(COMPOSE) up --build --wait web
	@echo "http://localhost:$$($(COMPOSE) port web 3080 | sed 's/.*://')"

down:
	$(COMPOSE) --profile preview --profile phone down

restart:
	$(COMPOSE) restart

logs:
	$(COMPOSE) logs --follow --tail=100

migrate:
	$(COMPOSE) run --rm --build api npm run migrate

# Undoes the last batch. `force=1` is needed to drop the first tables with their data.
migrate-rollback:
	$(COMPOSE) run --rm --build api npm run migrate:rollback -- $(if $(filter 1,$(force)),--force)

migrate-status:
	$(COMPOSE) run --rm --build api npm run migrate:status

# make migration name=add_color_to_cars
migration:
	@npm run --silent migrate:make -w @spgs/api -- '$(name)'

# The first application administrator. An existing account is promoted and keeps its password.
.PHONY: app-admin
app-admin:
	@test -n "$(NAME)" || { echo "Usage: make app-admin NAME=<username>"; exit 2; }
	@printf 'Password, at least 12 characters (empty for an existing account): '; \
	stty -echo; read -r password; stty echo; echo; \
	printf '%s' "$$password" | $(COMPOSE) exec -T api node dist/src/members/provision.js --admin "$(NAME)"

# Fictional users, requests, yards and parking history in the development database.
.PHONY: seed
seed:
	$(COMPOSE) exec -T -e SPGS_SEED_PASSWORD="$(PASSWORD)" api node dist/src/members/seed.js

# Backups go to ~/spgs-backups/<project>, outside every checkout. They hold real data: never commit or send them.
.PHONY: db-backup db-verify db-restore
db-backup db-verify db-restore: own-stack
# The values reach the script as they are: neither Make nor the shell may run what is in them, see the first lines.
db-verify db-restore: export SPGS_BACKUP_FILE = $(value file)
db-restore: export SPGS_BACKUP_CONFIRM = $(value confirm)

db-backup:
	@node scripts/database-backup.mjs backup

# Restores the latest backup, or `file=`, into a throwaway database. The working one is not touched.
db-verify:
	@node scripts/database-backup.mjs verify -- "$$SPGS_BACKUP_FILE"

# Replaces the working database after saving it: make db-restore file=<backup> confirm=<project>
# The backup runs as the database administrator, so only files from the folder of this project are accepted.
db-restore:
	@node scripts/database-backup.mjs restore --confirm="$$SPGS_BACKUP_CONFIRM" -- "$$SPGS_BACKUP_FILE"

.PHONY: test-all test-api test-e2e test-phone-entry test-phones screenshot video docker-check
# Both stacks at once. Each run is its own project, so they share nothing.
test-all:
	@$(MAKE) -j2 test-api test-e2e

test-api:
	@trap '$(TEST_COMPOSE) --profile tools down' EXIT; trap 'exit 130' INT TERM; \
	$(TEST_COMPOSE) run --rm --build integration

# One file or test: make test-e2e ARGS='e2e/access.spec.ts:154'. Without ARGS, the whole suite and the phone entry.
test-e2e: $(if $(ARGS),,test-phone-entry)
	@$(with_web_stack) && E2E_OUTPUT=test-results/$$SPGS_TEST_PORT npx playwright test $(ARGS)

# The HTTPS entry of `phone-up` in a throwaway container, only on this computer.
test-phone-entry:
	@node --test scripts/phone-entry.docker.mjs

# The phone tests in emulated iPhone and Android browsers. Needs `npx playwright install webkit chromium` once.
test-phones:
	@$(with_web_stack) && E2E_PHONES=1 E2E_OUTPUT=test-results/$$SPGS_TEST_PORT npx playwright test $(ARGS)

# Update the README screenshot and video with fictional yards from the test stack.
screenshot video:
	@$(with_web_stack) && node scripts/$@.mjs

docker-check:
	@trap '$(TEST_COMPOSE) --profile tools down' EXIT; trap 'exit 130' INT TERM; \
	$(TEST_COMPOSE) run --rm --build integration sh -ec 'cd /app && npm run typecheck && npm test && node packages/yard/src/cli.ts packages/yard/fixtures/valid && cd apps/api && npm run migrate && npm run build && npm run test:integration'

.PHONY: preview preview-up
preview:
	node preview/server.mjs

preview-up:
	$(COMPOSE) --profile preview up --build --wait preview
	@echo "http://localhost:3081"

# HTTPS for a test on a phone in the home network. The application is open to that network until `phone-down`,
# and meanwhile accepts writes only through the HTTPS address.
PHONE_HOST = $(shell scutil --get LocalHostName | tr 'A-Z' 'a-z').local
.PHONY: phone-up phone-down
phone-up:
	@./tools/phone/cert.sh $(PHONE_HOST)
	SPGS_PHONE_HOST=$(PHONE_HOST) SPGS_ORIGIN=https://$(PHONE_HOST):3443 $(COMPOSE) --profile phone up --build --wait phone
	@echo "https://$(PHONE_HOST):3443"

phone-down:
	$(COMPOSE) --profile phone rm --stop --force phone
	$(COMPOSE) up --wait web

# A separate stack for a Git worktree, see docs/ai/workflow.md. `copy=1` copies the main database.
.PHONY: wt-up wt-stop wt-down
# The seed password only from the command line: a PASSWORD that happens to be in the environment stays out.
wt-up: export SPGS_SEED_PASSWORD = $(if $(filter command line,$(origin PASSWORD)),$(PASSWORD))
wt-up:
	@node scripts/worktree.mjs up $(if $(filter 1,$(copy)),--copy) $(if $(filter 1,$(force)),--force)

wt-stop:
	@node scripts/worktree.mjs stop

wt-down:
	@node scripts/worktree.mjs down
