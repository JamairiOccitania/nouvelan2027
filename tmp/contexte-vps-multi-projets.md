# Contexte de déploiement : le VPS multi-projets

> Rédigé le 10/12/2026 d'après le déploiement de Mas Recèptas (`deploy/vps/`, `.github/workflows/deploy.yml`).
> À donner tel quel à l'agent ou au développeur d'un **autre projet** qui doit être déployé sur le même VPS.
> Aucun secret, aucune adresse réelle : les domaines sont notés `<projet>.exemple.fr`.
> Ce qui n'a pas été vérifié sur le serveur lui-même est marqué **(à vérifier)**.

## 1. Le serveur

| Élément | Valeur |
|---|---|
| Système | Debian 13 |
| Ressources | 2 vCPU, **4 Go de RAM**, sans registre d'images |
| Compte de déploiement | `debian` par défaut, membre du groupe `docker` |
| Outils hôte | `docker` (avec le plugin `compose`), `git`, `make`, `rsync`, `rclone` (sauvegardes) |
| DNS | chez OVH : un enregistrement A `<projet>` vers l'IP du VPS (ou un joker `*` déjà en place **(à vérifier)**) |
| Arborescence | `/srv/infra` (partagé), `/srv/<projet>` (un dossier par projet), `/srv/backups/` (sauvegardes) |

## 2. Ce que l'infra partagée (`/srv/infra`) fournit déjà

**Ne pas le dupliquer dans un projet.**

- **Traefik v3** : TLS Let's Encrypt et redirection HTTP → HTTPS gérés **sur l'entrypoint** `websecure`
  (dans `infra/traefik/traefik.yml`). Il écoute le réseau Docker externe **`proxy`**. Un projet n'a donc qu'à
  poser des labels, sans `certresolver` ni middleware de redirection.
- **PostgreSQL 17** : un seul conteneur nommé `postgres`, sur le réseau Docker externe **`db`**. Il y a une base
  et un rôle par projet, créés par :
  ```bash
  /srv/infra/postgres/create-project-db.sh <projet>
  # affiche DATABASE_URL=postgres://<projet>_user:<MOT DE PASSE>@postgres:5432/<projet>
  ```
  Le rôle `<projet>_user` n'a accès qu'à sa propre base.
- **Sauvegarde des bases** : `/srv/infra/backup/backup.sh` sauvegarde **toutes** les bases chaque nuit, avec une
  copie distante par rclone. Restauration :
  `docker exec -i postgres pg_restore -U postgres -d <projet> --clean --if-exists < fichier.dump`.
- Ce que l'infra ne fournit **pas** : Redis, un stockage objet ou un serveur SMTP. Chaque projet amène les
  siens s'il en a besoin, dans sa propre pile.

Il faut démarrer l'infra avant tout projet : `cd /srv/infra && docker compose up -d`, puis vérifier que
`traefik` et `postgres` sont sains.

## 3. Ce qui tourne déjà : le budget mémoire

| Pile | Plafond `mem_limit` |
|---|---|
| Infra : Traefik | 128 Mo |
| Infra : PostgreSQL | 700 Mo |
| Mas Recèptas (`/srv/recettes` : web 32 + API 300 + worker 300 + MinIO 256) | ≈ 900 Mo |
| Autre projet web | ≈ 330 Mo |
| Bot | 300 Mo |
| **Total** | **≈ 2,4 Go sur 4** |

**Un nouveau projet dispose d'environ 500 à 600 Mo**, pas plus, si on veut garder une marge pour le système et
pour les constructions. Il faut donc poser un `mem_limit` sur **chaque** service et le chiffrer dans le README
du projet.

Les images sont **construites sur le VPS**. Une construction de front (Node) fait un pic de mémoire
temporaire : il faut déployer en dehors des heures d'usage, ou alléger la construction.

## 4. Conventions à respecter pour un nouveau projet

1. **Nom** : `PROJECT=<projet>`, en minuscules et **sans tiret**. Ce nom sert à la fois pour le dossier
   `/srv/<projet>`, le nom de la pile Compose (préfixe des conteneurs `<projet>-<service>-1`), le routeur
   Traefik, la base et son rôle.
2. **Aucun port publié** (`ports:` interdit). Tout passe par Traefik. Les services internes utilisent
   `expose:`.
3. **Réseaux** : `proxy` et `db` sont déclarés `external: true`. Seul le service exposé au public rejoint
   `proxy`, et seuls les services qui parlent à la base rejoignent `db`. Le reste vit sur le réseau `default`
   du projet.
4. **Un seul routeur Traefik par projet** si possible. Le point d'entrée (nginx, ou l'application elle-même)
   relaie ensuite en interne l'API, les statiques, etc. Labels types :
   ```yaml
   labels:
     - traefik.enable=true
     - traefik.docker.network=proxy
     - traefik.http.routers.${PROJECT}.rule=Host(`${DOMAIN}`)
     - traefik.http.routers.${PROJECT}.entrypoints=websecure
     - traefik.http.services.${PROJECT}.loadbalancer.server.port=<port interne>
   ```
5. **Images locales** (`image: ${PROJECT}-<service>:local` + `build:`), sans registre ni `docker push`.
6. **Secrets** : dans un fichier `deploy/vps/.env` du projet, en mode `chmod 600`, jamais versionné. Un
   modèle `.env.exemple` versionné l'accompagne, avec des valeurs factices.
7. **Hygiène** : `restart: unless-stopped`, journaux bornés (`json-file`, `max-size: 10m`, `max-file: 5`), une
   sonde de santé sur chaque service à longue durée de vie, et `stop_grace_period` pour les workers.
8. **Derrière Traefik** : l'application doit faire confiance à `X-Forwarded-Proto` et **ne pas** rediriger
   elle-même vers HTTPS, car Traefik le fait déjà. Si la sonde de santé appelle `127.0.0.1`, cet hôte doit
   être autorisé par l'application (exemple Django : `ALLOWED_HOSTS` contient `127.0.0.1`).
9. **Fichiers utilisateurs** : un volume nommé ou un MinIO propre au projet, jamais exposé directement. Leur
   sauvegarde est **à la charge du projet**, car `backup.sh` ne couvre que les bases. Une crontab de
   l'utilisateur de déploiement copie les fichiers dans `/srv/backups/<projet>-fichiers` (dossier en 700),
   puis `rclone copy` vers la cible distante.

## 5. Modèle d'outillage (repris de Mas Recèptas)

Dans le dépôt du projet, le dossier `deploy/vps/` contient `docker-compose.yml`, `.env.exemple`, `Makefile`
et `README.md`. Le `Makefile` se lance **sur le VPS** :

| Cible | Rôle |
|---|---|
| `vps-check` | Lecture seule. Vérifie que `.env` existe et est en 600, que les variables obligatoires sont remplies et que le mode debug est coupé, que les réseaux `proxy` et `db` existent, que `postgres` est sain, que la base existe et que `docker compose config` passe. |
| `vps-build` | `docker compose build --pull` |
| `vps-migrate` | Migrations dans un conteneur **éphémère** (`run --rm --no-deps`), **avant** le basculement. |
| `vps-up` | `up -d --wait --wait-timeout 180 --remove-orphans` : rend la main quand les sondes passent. |
| `vps-deploy` | Enchaîne build, services annexes, migrations, statiques et démarrage. |
| `vps-maj` | `git pull --ff-only` puis `vps-deploy` (si le code a été cloné sur le VPS). |
| `vps-ps`, `vps-logs SERVICE=…`, `vps-down` | Exploitation courante. |

Les migrations doivent être **rétrocompatibles** (colonne nullable, puis usage, puis contrainte). En effet, un
retour arrière (`git checkout <commit> && make vps-deploy`) n'annule pas une migration déjà appliquée.

## 6. Déploiement continu par GitHub Actions

À chaque push sur la branche de production (ou par un lancement manuel) :

1. Les contrôles tournent : lint, tests et construction du front, avec un PostgreSQL de service dans le CI et
   **aucun secret**.
2. Si les contrôles passent, le job `deploiement` (environnement GitHub `production`, qui peut exiger une
   validation manuelle) se connecte en SSH avec une clé ed25519 **dédiée** et `StrictHostKeyChecking yes`.
3. Le code est envoyé par `rsync -az --delete` vers `/srv/<projet>/`. Il **exclut** `.git/`, `.github/`, `.env`,
   `.env.*` (sauf le modèle `.env.exemple`), les données et les fichiers générés. Ces chemins exclus sont donc
   aussi **protégés** de `--delete`.
4. Le job lance `ssh vps "cd /srv/<projet>/deploy/vps && make vps-deploy"`, puis une sonde HTTPS sur la route
   de santé.

Secrets GitHub : `DEPLOY_HOST`, `DEPLOY_SSH_KEY` (clé privée) et `DEPLOY_KNOWN_HOSTS`
(`ssh-keyscan -t ed25519 <hôte>`). Variables facultatives : `DEPLOY_USER` et `DEPLOY_DOMAIN`. Le job utilise
`concurrency` avec `cancel-in-progress: false`, si bien qu'un déploiement n'est jamais interrompu.

Au premier lancement, `make vps-check` échoue tant que `deploy/vps/.env` n'a pas été créé à la main sur le VPS.
C'est voulu : il suffit de le créer, puis de relancer le job.

## 7. Première installation d'un nouveau projet : liste de contrôle

1. Vérifier le budget mémoire (§3) et chiffrer les `mem_limit` du projet.
2. DNS : enregistrement A `<projet>` chez OVH, ou joker existant.
3. `/srv/infra/postgres/create-project-db.sh <projet>` (si le projet a besoin d'une base) : noter le mot de
   passe affiché dans le `.env`, jamais ailleurs.
4. Créer le dossier : `sudo mkdir -p /srv/<projet> && sudo chown debian: /srv/<projet>`.
5. Mettre le code en place par `git clone` ou par le premier envoi du workflow, puis
   `cp deploy/vps/.env.exemple deploy/vps/.env && chmod 600 deploy/vps/.env` et remplir le fichier.
6. Lancer `make vps-check`, puis `make vps-deploy`. Le certificat arrive en quelques secondes au premier accès
   HTTPS.
7. Si le projet stocke des fichiers, ajouter la sauvegarde en crontab et **tester une restauration** une fois.

## 8. Pièges connus

- Un nom de projet avec un tiret donne un nom de base gênant : choisir un nom sans tiret.
- Deux projets ne doivent **jamais** partager le même nom de routeur ou de service Traefik. Si c'est le cas,
  l'un écrase l'autre sans prévenir.
- L'oubli de `traefik.docker.network=proxy` donne un 502 ou un 504 dès que le conteneur est sur plusieurs
  réseaux.
- Une sonde de santé qui appelle `127.0.0.1` reçoit un 400 si l'application filtre les hôtes. Le conteneur
  reste alors « unhealthy » et `--wait` échoue.
- `docker compose` ne charge pas `.env` dans le shell du `Makefile` : il faut faire
  `set -a; . ./.env; set +a` dans les recettes qui lisent les variables.
- Un worker (file de tâches) ne recharge pas son code : `vps-up` le recrée, mais un simple `restart` ne suffit
  pas après une nouvelle image.
- Sur 4 Go, deux constructions d'images simultanées (deux projets déployés en même temps) peuvent épuiser la
  mémoire. Il faut déployer un projet à la fois.
