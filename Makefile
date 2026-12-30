COMPOSE := docker compose
# -p wins over COMPOSE_PROJECT_NAME, which could point the tests at the development stack.
TEST_COMPOSE := docker compose -p spgs-test -f compose.test.yaml
# A separate project, so API and browser tests can run at the same time.
API_TEST_COMPOSE := docker compose -p spgs-test-api -f compose.test.yaml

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

.PHONY: install test typecheck lint format format-check validate-yard validate-pilot check
install:
	npm ci
	npm ci --prefix tools/lint
	npm run generate -w @spgs/api

test:
	npm test

typecheck:
	npm run typecheck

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

.PHONY: up down restart logs migrate
up:
	$(COMPOSE) up --build --wait web
	@echo "http://localhost:$$($(COMPOSE) port web 3080 | sed 's/.*://')"

down:
	$(COMPOSE) --profile preview down

restart:
	$(COMPOSE) restart

logs:
	$(COMPOSE) logs --follow --tail=100

migrate:
	$(COMPOSE) run --rm --build api npm run migrate

.PHONY: test-api test-e2e screenshot video docker-check
test-api:
	@trap '$(API_TEST_COMPOSE) --profile tools down' EXIT; trap 'exit 130' INT TERM; \
	$(API_TEST_COMPOSE) run --rm --build integration

test-e2e:
	@trap '$(TEST_COMPOSE) --profile tools down' EXIT; trap 'exit 130' INT TERM; \
	$(TEST_COMPOSE) --profile tools build migrate api web && \
	$(TEST_COMPOSE) run --rm migrate && \
	$(TEST_COMPOSE) up --wait web && \
	E2E_BASE_URL=http://127.0.0.1:3090 npx playwright test

# Update the README screenshot and video with fictional yards from the test stack.
screenshot video:
	@trap '$(TEST_COMPOSE) --profile tools down' EXIT; trap 'exit 130' INT TERM; \
	$(TEST_COMPOSE) --profile tools build migrate api web && \
	$(TEST_COMPOSE) run --rm migrate && \
	$(TEST_COMPOSE) up --wait web && \
	node scripts/$@.mjs

docker-check:
	@trap '$(API_TEST_COMPOSE) --profile tools down' EXIT; trap 'exit 130' INT TERM; \
	$(API_TEST_COMPOSE) run --rm --build integration sh -ec 'cd /app && npm run typecheck && npm test && node packages/yard/src/cli.ts packages/yard/fixtures/valid && cd apps/api && npm run migrate && npm run build && npm run test:integration'

.PHONY: preview preview-up
preview:
	node preview/server.mjs

preview-up:
	$(COMPOSE) --profile preview up --build --wait preview
	@echo "http://localhost:3081"
