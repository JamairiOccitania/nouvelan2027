# Exploitation sur le VPS : à lancer depuis /srv/<projet>/deploy/vps
#   make vps-check   : vérifications en lecture seule
#   make vps-deploy  : construction + démarrage (attend que la sonde de santé passe)
#   make vps-maj     : git pull --ff-only puis vps-deploy (si le code a été cloné sur le VPS)
SHELL := /bin/bash
COMPOSE := docker compose
SERVICE ?= web

.DEFAULT_GOAL := help
.PHONY: help vps-check vps-build vps-up vps-deploy vps-maj vps-ps vps-logs vps-down

help:
	@echo "Cibles : vps-check vps-build vps-up vps-deploy vps-maj vps-ps vps-logs [SERVICE=web] vps-down"

vps-check:
	@test -f .env || { echo "✗ deploy/vps/.env absent : cp .env.exemple .env && chmod 600 .env, puis le remplir"; exit 1; }
	@[ "$$(stat -c %a .env)" = "600" ] || { echo "✗ .env doit être en mode 600 : chmod 600 .env"; exit 1; }
	@set -a; . ./.env; set +a; \
	  for v in PROJECT DOMAIN ADMIN_TOKEN; do \
	    [ -n "$${!v}" ] || { echo "✗ $$v est vide dans .env"; exit 1; }; \
	  done; \
	  [[ "$$PROJECT" =~ ^[a-z0-9]+$$ ]] || { echo "✗ PROJECT : minuscules et chiffres uniquement, sans tiret"; exit 1; }; \
	  case "$$DOMAIN" in *exemple.fr) echo "✗ DOMAIN contient encore la valeur factice"; exit 1;; esac; \
	  { [ "$${#ADMIN_TOKEN}" -ge 24 ] && [ "$$ADMIN_TOKEN" != "a-remplacer" ]; } || { echo "✗ ADMIN_TOKEN : 24 caractères minimum (openssl rand -base64 24)"; exit 1; }; \
	  echo "✓ .env : PROJECT=$$PROJECT DOMAIN=$$DOMAIN ADMIN_TOKEN=(renseigné)"
	@docker network inspect proxy >/dev/null 2>&1 || { echo "✗ réseau Docker « proxy » absent : cd /srv/infra && docker compose up -d"; exit 1; }
	@echo "✓ réseau proxy présent"
	@if docker ps --format '{{.Names}} {{.Status}}' | grep -E '^traefik ' | grep -q 'Up'; then echo "✓ traefik démarré"; \
	  else echo "! conteneur « traefik » introuvable ou arrêté (à vérifier dans /srv/infra)"; fi
	@$(COMPOSE) config --quiet && echo "✓ docker compose config OK"

vps-build:
	$(COMPOSE) build --pull

vps-up:
	$(COMPOSE) up -d --wait --wait-timeout 180 --remove-orphans

vps-deploy: vps-check vps-build vps-up
	@$(COMPOSE) ps

vps-maj:
	git -C ../.. pull --ff-only
	$(MAKE) vps-deploy

vps-ps:
	$(COMPOSE) ps

vps-logs:
	$(COMPOSE) logs --tail=200 -f $(SERVICE)

vps-down:
	$(COMPOSE) down
