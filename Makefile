# Raccourcis de dev, À LANCER SUR LE MAC (le .env de dev active docker-compose.dev.yml).
# L'agent Claude Code conteneurisé n'a pas accès à `make` ni à `docker compose` : voir CLAUDE.local.md.
.PHONY: up down logs migrate makemigrations test shell lint agent-up agent-down agent-claude agent-check

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f --tail=100

migrate:
	docker compose exec api python manage.py migrate

makemigrations:
	docker compose exec api python manage.py makemigrations

test:
	docker compose exec api pytest

shell:
	docker compose exec api python manage.py shell

lint:
	docker compose exec api ruff check .
	docker compose exec front npm run lint

# --- Agent Claude Code en conteneur (voir agent-README.md) ---
agent-up:
	docker compose -f agent.docker-compose.yml up -d --build

agent-down:
	docker compose -f agent.docker-compose.yml down

agent-claude:
	docker compose -f agent.docker-compose.yml exec claude claude

agent-check:
	docker compose -f agent.docker-compose.yml exec claude sh /workspace/agent-verifier.sh
