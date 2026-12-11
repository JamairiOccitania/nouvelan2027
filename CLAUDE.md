# Projet : nouvelan2027 — « Pour le Nouvel An 2026 → 2027 »

Mini escape game du Nouvel An (site statique, sans framework) + petit service Node sans dépendance
qui enregistre les réponses oui/non et l'avancement des invités. Pas de Django, pas de base PostgreSQL.
Dev sur Mac (Docker via OrbStack) derrière Traefik local ; prod sur le VPS Debian multi-projets (Traefik partagé).
Claude Code tourne dans un conteneur cloisonné (agent-kit) : lire `CLAUDE.local.md` pour savoir comment exécuter les commandes.

## Structure
- `frontend/site/` : le site servi tel quel — `index.html`, `style.css`, `script.js` (le `CONFIG` des invités est en haut),
  `img/accueil.jpg`, `generer-qr.html` (QR codes), `organisation.html` (page cachée de l'organisateur).
- `frontend/api/serveur.js` : l'API (`/api/reponse`, `/api/progression`, `/api/orga`, `/api/sante`). Elle lit le `CONFIG`
  dans `frontend/site/script.js` au démarrage. Données : un fichier JSON (`DATA_DIR/reponses.json`).
- `frontend/outils/` : `serveur-dev.js` (sert le site **et** l'API en dev), `build.js`, `verifier.js` (`npm run lint`).
- `deploy/vps/` : production (compose `web` nginx + `api`, Dockerfiles, nginx.conf, Makefile `vps-*`, README).
- `.github/workflows/deploy.yml` : contrôles puis déploiement continu vers le VPS (rsync + `make vps-deploy`).

## Environnement de dev
- Prérequis : le stack `infra-dev` tourne (Traefik sur :80), réseau Docker `proxy`.
- URL : http://nouvelan2027.localhost (site, ex. `/?c=gilles`) ; API sur http://nouvelan2027.localhost/api/ ;
  page d'organisation http://nouvelan2027.localhost/organisation.html (code d'accès de dev : `jeton-de-dev-local`).
- Le conteneur `front` exécute `frontend/outils/serveur-dev.js` (site + API dans le même processus) ; données de dev
  dans `frontend/api/donnees/` (non versionné).
- `serveur-dev.js` et l'API ne se rechargent pas tout seuls : après une modification de `frontend/api/`,
  de `frontend/outils/serveur-dev.js` ou du `CONFIG`, l'humain lance `docker restart nouvelan2027-front-1`
  (`make up` ne suffit pas, le conteneur n'est pas recréé). Le site statique, lui, est relu à chaque requête.
- `.env` = copie de `.env.dev.example` (jamais committé, masqué pour l'agent).

## Commandes
- Depuis le Mac (humain) : `make up`, `make down`, `make logs`, `docker restart nouvelan2027-front-1`.
- Depuis le conteneur agent : `make` et `docker compose` sont indisponibles ; utiliser
  `docker exec -i nouvelan2027-front-1 <commande> < <(sleep 600)` (voir `CLAUDE.local.md`).
- Vérifications (site + tests de l'API) : `docker exec -i nouvelan2027-front-1 npm run lint < <(sleep 600)`

## Conventions
- L'API est servie sous `/api/` (le préfixe n'est pas retiré) ; le site l'appelle en chemin relatif (`/api/...`),
  jamais d'URL absolue ni de CORS. Un échec d'envoi ne doit jamais bloquer le jeu.
- Textes des invités insérés avec `textContent`, jamais `innerHTML` (vérifié par `npm run lint`).
- Tous les textes du jeu existent en tutoiement et en vouvoiement (`t(tu, vous)`).
- Réglages dépendants de l'environnement uniquement via variables d'environnement (`ADMIN_TOKEN`, `DATA_DIR`, `PORT`…).
- Aucune dépendance npm : le site et l'API n'utilisent que la bibliothèque standard.

## Production (VPS) — voir `deploy/vps/README.md`
- Conventions du VPS multi-projets : `/srv/nouvelan2027`, aucun port publié, un seul routeur Traefik `nouvelan2027`
  (`traefik.docker.network=proxy`), `mem_limit` sur chaque service (web 32 Mo + api 96 Mo), journaux bornés, sondes de santé.
- Secrets dans `deploy/vps/.env` (mode 600, jamais versionné) : `PROJECT`, `DOMAIN`, `ADMIN_TOKEN`.
- Déploiement : `git push` sur `main` (par moi) → GitHub Actions (contrôles, rsync, `make vps-deploy`, sonde HTTPS).
  À la main sur le VPS : `cd /srv/nouvelan2027/deploy/vps && make vps-check && make vps-deploy`.
- Les réponses des invités sont dans le volume `nouvelan2027_donnees` : sauvegarde par crontab (voir le README).

## Règles pour l'agent
- Ne jamais lire, afficher ni committer de secrets ; ne pas toucher à `.env` ni à `deploy/vps/.env`.
- Pas d'accès SSH ni de commande vers le serveur de production : le déploiement passe par `git push` (par moi)
  puis le workflow GitHub Actions, ou `make vps-deploy` lancé par moi sur le VPS.
- Ne pas modifier `docker-compose.yml` (dev) ni `deploy/vps/docker-compose.yml` (prod) sans me le signaler ;
  les besoins de dev vont dans `docker-compose.dev.yml`.
- Pas d'ajout de dépendance sans me le demander ; si j'accepte, me demander de relancer `make up`, ne pas improviser.
- Après une modification de l'API ou du serveur de dev : me demander de redémarrer le conteneur `front`.
- Avant de conclure : lancer `npm run lint` et rendre compte du résultat réel.
