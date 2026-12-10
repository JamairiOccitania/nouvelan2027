# Architecture VPS perso (décidée le 2026-11-16)

## Contexte
- VPS OVH, Debian 13, 2 vCPU, 4 Go RAM, 40 Go disque. Architecture CPU du VPS : x86_64 / amd64 (confirmé).
- Mac de dev : Apple M3, arm64. Dev avec Claude Code.
- Projets : site de l'asso, site de recettes, bot de trading. Stack : Python/Django + React.

## Choix retenus (option A)
- Stack infra partagée dans /srv/infra : Traefik v3 + PostgreSQL 17 + docker-socket-proxy.
- Un docker-compose par projet (/srv/asso, /srv/recettes, /srv/trading), un repo par projet.
- Réseaux Docker : `proxy` (Traefik + services exposés), `db` (Postgres + clients), `default` privé par projet. Postgres jamais publié sur l'hôte.
- PostgreSQL unique : une base + un rôle par projet (create-project-db.sh en prod, infra-dev/create-db.sh en dev).
- Un backend API Django léger PAR projet (gunicorn, 2 workers, mem_limit ~300 Mo).
- Front React : build statique servi par nginx:alpine (pas de conteneur Node en prod).
- Routage : même host, `/api` -> backend, reste -> front (pas de CORS). Traefik ne retire pas /api : Django sert sous api/ et STATIC_URL=/api/static/.
- DNS : enregistrements A (ou CNAME vers un A unique) vers l'IP du VPS ; Traefik route par Host. Pas d'AAAA tant qu'IPv6 non testé.
- SSL : Let's Encrypt via Traefik, résolveur configuré au niveau de l'entrypoint `websecure` (HTTP challenge ; DNS challenge OVH possible pour wildcards).
- Bot de trading : worker seul, réseau `db` uniquement, rôle Postgres dédié, alertes à prévoir.
- Backups : pg_dump par base + globals, cron 03:15, rétention 14 j, copie rclone optionnelle. Tester une restauration.
- Sécurité : ufw 22/80/443, fail2ban, SSH par clé (ed25519, ~/.ssh/id_ed25519_vps, Host `vps` dans ~/.ssh/config ; tester la clé avant de désactiver le mot de passe), dashboard Traefik en basicAuth, jamais de `ports:` hors Traefik.
- Swap 2 Go, rotation des logs Docker (10m x 3).
- Variable de nom de projet dans les .env : `PROJECT` (PAS COMPOSE_PROJECT_NAME, qui primerait sur le `name:` du compose de l'agent).

## Dev sur Mac (Claude Code)
- `infra-dev/` : Traefik HTTP :80 + Postgres local, mêmes réseaux et même nom de conteneur `postgres` qu'en prod.
- Domaines `<projet>.localhost` (sans SSL). Même docker-compose.yml qu'en prod ; `.env` de dev : TRAEFIK_ENTRYPOINT=web + COMPOSE_FILE=docker-compose.yml:docker-compose.dev.yml. Compose >= 2.24.
- Claude Code dans un conteneur cloisonné pour TOUS les projets (décision 2026-11-16), via `agent-kit/` adapté du kit de la VM de bureau (agent-kit TRAUC) :
  docker-proxy + filtre nginx en liste blanche (inspect/exec uniquement sur <projet>-<service>-<n>), pas de socket Docker, pas de ~/.ssh, `.env` masqué dans /workspace, agent sur le réseau privé `<projet>_default` seulement (pas sur `db`).
  Limites : pas de docker compose/build/logs/git push depuis l'agent ; `docker exec -i ... < <(sleep 600)` obligatoire ; après ajout de dépendance, l'humain relance `make up`.
  Mise en route : make up -> sh agent-kit/installer.sh . -> make agent-up -> make agent-check -> make agent-claude.

## Mac arm64 vs VPS amd64
- Les images de base (python, node, nginx, postgres, traefik) sont multi-arch : OK sur les deux.
- Le VPS construit ses propres images (git pull + compose up --build) : pas de souci d'architecture. Ne jamais copier une image construite sur le Mac vers le VPS. CI future : build `--platform linux/amd64`.
- Risque : paquets Python à code natif (numpy/pandas/TA-Lib pour le bot) différents entre arm64 et amd64 -> tests en CI sur amd64.
- À vérifier sur le Mac : `docker buildx imagetools inspect tecnativa/docker-socket-proxy:0.3.0` doit lister linux/arm64 ; sinon `platform: linux/amd64` sur le service docker-proxy de agent.docker-compose.yml.

## Livrable
- Archive vps-stack.zip (bootstrap.sh, infra/, infra-dev/, agent-kit/, template-project/, template-bot/, README.md), régénérée le 2026-11-16.
- Non testé en conditions réelles : config validée par `docker compose config` et dry-run de l'installer ; ni Traefik/Let's Encrypt, ni agent-verifier, ni le filtre nginx n'ont été exécutés.

## Questions encore ouvertes (on reprend plus tard)
- Domaines/sous-domaines exacts et DNS (OVH ?), CI (GitHub Actions + GHCR) ou déploiement manuel git pull, besoin d'un CMS (Wagtail) pour l'asso, dashboard du bot, Redis/Celery.
