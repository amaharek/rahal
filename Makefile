# Rahal. Only Docker is needed for `make up`.
# The other commands also need uv (Python) and Node 24. Works with macOS's Make 3.81.

COMPOSE := docker compose
DEV     := docker compose -f compose.yaml -f compose.dev.yaml
TESTDB  := docker compose -f compose.test.yaml
API     := cd backend &&
WEB     := cd frontend &&
WORKERS ?= 6
# The server the phone apps play on.
SITE    ?= http://localhost:8088
APPS    := NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_RAHAL_SITE=$(SITE)

.DEFAULT_GOAL := help
.PHONY: help up down dev logs ps migrate migration data install lint format typecheck \
        android ios app-pages e2e-android reported hide show test test-engine test-api test-web test-db e2e check load reset

help: ## Show this list
	@awk -F':.*## ' '/^[a-z0-9-]+:.*## / {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

.env: .env.example
	@./infra/make-env.sh && touch .env

# --- Run ---------------------------------------------------------------------

up: .env ## Build and start everything, then wait until it is ready
	$(COMPOSE) up --build --detach --wait --remove-orphans
	@echo "Rahal:  http://localhost:$$(sed -n 's/^RAHAL_PORT=//p' .env)"
	@echo "Emails: http://localhost:$$(sed -n 's/^RAHAL_MAIL_PORT=//p' .env)"

dev: .env ## Start everything with hot reload
	$(DEV) up --build

down: ## Stop everything and keep the data
	$(DEV) down --remove-orphans

logs: ## Follow the logs
	$(COMPOSE) logs -f --tail=100

ps: ## Show what is running
	$(COMPOSE) ps

reset: ## Stop everything and delete the local database (asks first)
	@printf "This deletes the local Rahal database. Type yes to go on: "; \
	read answer; [ "$$answer" = yes ] && $(DEV) down --volumes --remove-orphans || echo "Nothing deleted."

# --- Phone apps --------------------------------------------------------------

android: app-pages ## Build the Android app and open it on a phone or emulator (make up first)
	$(APPS) ./infra/android.sh

ios: app-pages ## Build the iPhone app and open it in the Simulator (make up first)
	$(APPS) ./infra/iphone.sh

app-pages:
	$(WEB) $(APPS) npm run build:apps

e2e-android: ## Test the Android app on the phone or emulator it is open on (make android first)
	cd e2e && npx playwright test --config android.config.ts

# --- Moderation ---------------------------------------------------------------

reported: ## List the players others have reported
	@$(COMPOSE) exec api python -m app.admin reported

hide: ## Hide a player from every ranking: make hide player=ID
	@$(COMPOSE) exec api python -m app.admin hide $(player)

show: ## Bring a hidden player back: make show player=ID
	@$(COMPOSE) exec api python -m app.admin show $(player)

# --- Data --------------------------------------------------------------------

migrate: ## Apply database changes
	$(COMPOSE) run --rm migrate

migration: test-db ## Write a migration from the models: make migration name=add_x
	$(API) export RAHAL_DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5434/rahal && \
	  uv run alembic upgrade head && uv run alembic revision --autogenerate -m "$(name)"

data: ## Rebuild the map packs from the pinned sources
	uv run --script data/build.py

# --- Checks ------------------------------------------------------------------

install: ## Install tools for local checks
	$(API) uv sync
	$(WEB) npm ci

check: test-db ## Run every check except the browser tests, side by side
	$(MAKE) -j5 lint typecheck test-engine test-api test-web

test: test-db ## Run every test except the browser tests, side by side
	$(MAKE) -j3 test-engine test-api test-web

test-engine:
	$(API) uv run pytest tests/test_engine.py -n $(WORKERS)

test-api:
	$(API) uv run pytest --ignore tests/test_engine.py -n $(WORKERS)

test-web:
	$(WEB) npm test

test-db:
	@$(TESTDB) up --detach --wait --quiet-pull

e2e: ## Run the browser tests against the running app (make up first)
	cd e2e && npx playwright test

load: test-db ## Check speed with 100,000 players and 200 live rooms (about a minute)
	$(API) uv run pytest -m load

lint: ## Check style
	$(API) uv run ruff check . && uv run ruff format --check .
	$(WEB) npm run lint

format: ## Fix style
	$(API) uv run ruff check --fix . && uv run ruff format .
	$(WEB) npm run format

typecheck: ## Check types
	$(API) uv run mypy
	$(WEB) npm run typecheck
