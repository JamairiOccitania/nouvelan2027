# Projet : <NOM>

Application web : API Django (`backend/`) + front React/Vite (`frontend/`), exécutés dans Docker.
Dev sur Mac (Docker via OrbStack) derrière Traefik local ; prod sur un VPS Debian (Traefik + PostgreSQL partagé).
Claude Code tourne dans un conteneur cloisonné (agent-kit) : lire `CLAUDE.local.md` pour savoir comment exécuter les commandes.

## Environnement de dev
- Prérequis : le stack `infra-dev` tourne (Traefik sur :80, PostgreSQL), réseaux Docker `proxy` et `db`.
- URL : http://<projet>.localhost (front) et http://<projet>.localhost/api/ (API). Dashboard Traefik : http://localhost:8080
- `.env` = copie de `.env.dev.example` (jamais committé, masqué pour l'agent).

## Commandes
- Depuis le Mac (humain) : `make up`, `make down`, `make logs`, `make migrate`, `make test`, `make lint`.
- Depuis le conteneur agent : `make` et `docker compose` sont indisponibles ; utiliser
  `docker exec -i <projet>-api-1 <commande> < <(sleep 600)` (voir `CLAUDE.local.md`).
- Tests ciblés : `docker exec -i <projet>-api-1 pytest chemin/test_x.py -k nom < <(sleep 600)`

## Conventions
- L'API est servie sous `/api/` (Traefik ne retire pas le préfixe) ; `STATIC_URL = "/api/static/"`.
- Le front appelle l'API en chemin relatif (`/api/...`), jamais d'URL absolue ni de CORS.
- Réglages dépendants de l'environnement uniquement via variables d'environnement (`DEBUG`, `DATABASE_URL`, `ALLOWED_HOSTS`…).
- `SECURE_SSL_REDIRECT` et cookies « secure » uniquement quand `DEBUG` est faux (le dev est en HTTP).
- Toute modification de modèle = une migration committée.

## Règles pour l'agent
- Ne jamais lire, afficher ni committer de secrets ; ne pas toucher à `.env`.
- Pas d'accès SSH ni de commande vers le serveur de production : le déploiement se fait par `git push` (par moi) puis `git pull && docker compose up -d --build` côté VPS.
- Ne pas modifier `docker-compose.yml` (partagé dev/prod) sans me le signaler ; les besoins de dev vont dans `docker-compose.dev.yml`.
- Après l'ajout d'une dépendance (requirements.txt, package.json) : me demander de relancer `make up`, ne pas improviser.
- Avant de conclure : lancer les tests et le lint, et rendre compte du résultat réel.
