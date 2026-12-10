# Agent Claude Code en conteneur

Fait tourner Claude Code dans un conteneur à part de la stack applicative, avec un accès Docker
**cloisonné** : l'agent peut lister les conteneurs du projet et y lancer des commandes (tests,
`manage.py`…), et rien d'autre. Adapté du kit en service sur la VM de bureau.

## Architecture

```
            réseau « default » de l'agent        réseau « socket » (internal)
 ┌────────┐  tcp/2375  ┌───────────────┐ tcp/2375 ┌──────────────┐  docker.sock
 │ claude │ ─────────▶ │ docker-filter │ ───────▶ │ docker-proxy │ ───────────▶ démon
 └────────┘            │    (nginx)    │          │  (tecnativa) │     (ro)
     │                 └───────────────┘          └──────────────┘
     │ réseau « <projet>_default » (privé à la stack du projet)
     ▼
  api, front (ou bot)
```

- **docker-proxy** filtre par famille de routes (conteneurs, exec) ; seul, il laisserait l'agent agir
  sur tous les conteneurs de la machine.
- **docker-filter** restreint aux conteneurs `<projet>-<service>-<n>` de la stack. Traefik,
  PostgreSQL (`infra-dev`), les autres projets et les conteneurs de l'agent sont invisibles.
- **claude** ne monte ni le socket Docker, ni `~/.ssh`, ni `~/.aws`. Son `/workspace/.env` est masqué.

Différences avec la version de la VM :
- L'agent n'est **pas** sur le réseau `db` : il n'atteint pas PostgreSQL (partagé entre projets).
  Il passe par `docker exec <projet>-api-1 python manage.py shell`. Pas de `psql` dans l'image.
- Il rejoint `<projet>_default`, réseau privé de la stack (les services des templates le déclarent).
- `API_URL` / `WEB_URL` pointent vers `api` et `front` ; plus de `DATABASE_URL` ni `REDIS_URL`.

## Installation (sur le Mac, projet déjà lancé avec `make up`)

```bash
sh vps-stack/agent-kit/installer.sh ~/dev/recettes
cd ~/dev/recettes
make agent-up       # construit l'image, démarre proxy, filtre et agent
make agent-check    # contrôle du cloisonnement (~10 s) : tout doit être « ok »
make agent-claude   # ouvre Claude Code (connexion au premier lancement)
```

Prérequis : `~/.gitconfig` existe ; le nom de projet est en `[a-z0-9-]` ; les noms de service sans
tiret (`api`, `front`, `bot`) ; `PROJECT` dans le `.env` est exactement le nom du projet Compose de la stack.
N'utilise pas `COMPOSE_PROJECT_NAME` : cette variable prime sur le `name:` du fichier de l'agent, qui
se retrouverait dans le même projet Compose que la stack (réseaux et conteneurs mélangés).
Les identifiants sont conservés dans le volume `<projet>_claude-config`.

## Limites connues

- **`docker exec` : garder l'entrée standard ouverte.** Le filtre ne transmet pas la demi-fermeture
  TCP : sans entrée standard, aucune sortie et un code de retour toujours à 0. Écrire :
  `docker exec -i <projet>-api-1 <commande> < <(sleep 600)` (déjà dans `CLAUDE.local.md`).
- **`docker logs` : 403** (le client demande les journaux par identifiant). À lire depuis le Mac.
- **`docker compose`, build, création de conteneur** : refusés par conception, à faire depuis le Mac.
  Après l'ajout d'une dépendance, c'est donc toi qui relances `make up`.
- **Le `.env` est masqué dans `/workspace`, pas dans les conteneurs** : un `docker exec … env` montre
  les variables du service. Garde donc des valeurs de dev non sensibles (base du projet uniquement,
  clés de testnet pour le bot).
- Un `exec` dans un conteneur qui tourne en root peut écrire dans le code monté : le périmètre de
  confiance reste le projet.
- L'agent ne peut pas `git push` (pas de clé) : il committe, tu pousses depuis le Mac.

## Mise à jour de Claude Code

```bash
docker compose -f agent.docker-compose.yml build --no-cache claude
docker compose -f agent.docker-compose.yml up -d claude
```
