# Déploiement sur le VPS multi-projets

« Pour le Nouvel An » tourne sur l'infra partagée `/srv/infra` (Traefik, réseau externe `proxy`) et en respecte
les conventions. Deux services, un seul routeur Traefik :

| Élément | Valeur |
|---|---|
| Projet (`PROJECT`) | `nouvelan2027` |
| Dossier sur le VPS | `/srv/nouvelan2027` |
| `web` | nginx 1.27 alpine : sert `frontend/site/` et relaie `/api/` vers `api`. Réseaux `proxy` + `default`. **32 Mo** |
| `api` | Node 22 sans dépendance (`frontend/api/serveur.js`) : enregistre les réponses oui/non et l'avancement. Réseau `default` seul. **96 Mo** |
| **Budget mémoire** | **128 Mo** au total |
| Données | fichier `reponses.json` dans le volume nommé `nouvelan2027_donnees` (aucune base PostgreSQL) |
| Construction | sans `npm install` : copie de fichiers uniquement, pas de pic mémoire |
| Santé | `GET /sante` (nginx) et `GET /api/sante` (api) |
| Secret | `ADMIN_TOKEN` (code d'accès de la page d'organisation), dans `deploy/vps/.env` en mode 600 |

## La page d'organisation

`https://<domaine>/organisation.html` : page non liée depuis le site, non indexée, protégée par le code
`ADMIN_TOKEN`. Pour chaque invité du `CONFIG` :

- **Réveillon** : *Oui, vient* / *Non, ne vient pas* / *Pas encore répondu*, avec la date (et l'historique s'il a changé d'avis) ;
- **Jeu** : *Pas commencé* / *En cours : énigme N* / *A vu sa mission* (date à laquelle il a atteint l'écran final) ;
- **À apporter** : sa liste, telle que dans le `CONFIG` ;
- son lien personnel `?c=…`.

En haut, un résumé : combien viennent, ne viennent pas, n'ont pas répondu, ont vu leur mission.
Après 20 codes faux en 15 minutes, l'accès est bloqué un quart d'heure.

Le service lit le `CONFIG` de `frontend/site/script.js` au démarrage : après une modification du `CONFIG`,
redéployer (`make vps-deploy`) pour que la page d'organisation et le contrôle des codes invités suivent.

## Première installation

1. **DNS** : enregistrement A `nouvelan2027` chez OVH vers l'IP du VPS (ou joker `*` existant).
2. **Infra démarrée** : `cd /srv/infra && docker compose up -d` ; `traefik` doit être sain.
3. **Dossier** :
   ```bash
   sudo mkdir -p /srv/nouvelan2027 && sudo chown debian: /srv/nouvelan2027
   ```
4. **Code** : `git clone <dépôt> /srv/nouvelan2027`, ou laisser le premier passage du workflow GitHub l'envoyer.
5. **Configuration** :
   ```bash
   cd /srv/nouvelan2027/deploy/vps
   cp .env.exemple .env && chmod 600 .env
   openssl rand -base64 24      # → à coller dans ADMIN_TOKEN
   nano .env                    # DOMAIN=nouvelan2027.<ton-domaine>, ADMIN_TOKEN=…
   ```
6. **Déploiement** :
   ```bash
   make vps-check   # lecture seule
   make vps-deploy  # build + up, rend la main quand les sondes de santé passent
   ```
   Le certificat Let's Encrypt arrive en quelques secondes au premier accès HTTPS.
7. **Sauvegarde des réponses** (le `backup.sh` de l'infra ne couvre que les bases) : voir plus bas,
   et **tester une restauration** une fois.

## Exploitation

| Commande (dans `deploy/vps/`) | Rôle |
|---|---|
| `make vps-check` | Vérifie `.env` (présent, mode 600, valeurs remplies et non factices, `ADMIN_TOKEN` ≥ 24 caractères), le réseau `proxy`, Traefik, `docker compose config`. |
| `make vps-build` | `docker compose build --pull` |
| `make vps-up` | `up -d --wait --wait-timeout 180 --remove-orphans` |
| `make vps-deploy` | `vps-check` + `vps-build` + `vps-up` |
| `make vps-maj` | `git pull --ff-only` puis `vps-deploy` (code cloné sur le VPS) |
| `make vps-ps`, `make vps-logs SERVICE=api`, `make vps-down` | État, journaux, arrêt |

Retour arrière : `git checkout <commit> && make vps-deploy` (aucune migration : sans risque, les données
restent dans le volume). Déployer **un projet à la fois** (4 Go de RAM au total).

## Sauvegarde des réponses

Crontab de l'utilisateur `debian` (`crontab -e`), à 03:15 comme les bases, **rétention 14 jours** ;
`<distant>` = la cible rclone déjà utilisée par l'infra :

```cron
15 3 * * * mkdir -p -m 700 /srv/backups/nouvelan2027-fichiers && docker cp nouvelan2027-api-1:/donnees/reponses.json /srv/backups/nouvelan2027-fichiers/reponses-$(date +\%F).json && find /srv/backups/nouvelan2027-fichiers -name 'reponses-*.json' -mtime +14 -delete && rclone copy /srv/backups/nouvelan2027-fichiers <distant>:nouvelan2027-fichiers
```

`rclone copy` ne supprime rien côté distant : la rétention ne s'applique qu'aux copies locales.

Restauration (à tester une fois) :

```bash
docker cp /srv/backups/nouvelan2027-fichiers/reponses-AAAA-MM-JJ.json nouvelan2027-api-1:/donnees/reponses.json
cd /srv/nouvelan2027/deploy/vps && docker compose restart api
```

## Déploiement continu (GitHub Actions)

Le workflow `.github/workflows/deploy.yml` se déclenche à chaque push sur `main` (ou à la main) :

1. **Contrôles**, sans secret : `npm run lint` (site + tests de l'API), construction des deux images, puis
   sonde de bout en bout (site, image, `/api/sante`, enregistrement d'une réponse, page d'organisation
   refusée sans code puis accessible avec).
2. **Déploiement** (environnement GitHub `production`) : `rsync -az --delete` vers `/srv/nouvelan2027/`
   (exclut et protège `.git/`, `.github/`, `.env`, `.env.*` sauf `.env.exemple`, `node_modules/`, `tmp/`,
   les données de dev), puis `make vps-deploy` en SSH, puis sonde `https://$DEPLOY_DOMAIN/sante`.

À créer dans GitHub (*Settings → Secrets and variables → Actions*) :

| Nom | Type | Valeur |
|---|---|---|
| `DEPLOY_HOST` | secret | IP ou nom du VPS |
| `DEPLOY_SSH_KEY` | secret | clé privée ed25519 **dédiée** à ce déploiement |
| `DEPLOY_KNOWN_HOSTS` | secret | sortie de `ssh-keyscan -t ed25519 <hôte>` |
| `DEPLOY_USER` | variable (facultatif) | `debian` par défaut |
| `DEPLOY_DOMAIN` | variable (facultatif) | le domaine public, pour la sonde HTTPS |

Clé dédiée, à générer sur ton Mac :
```bash
ssh-keygen -t ed25519 -f ~/.ssh/deploy_nouvelan2027 -C "deploy nouvelan2027" -N ""
# Contenu de ~/.ssh/deploy_nouvelan2027.pub → ajouter à ~debian/.ssh/authorized_keys sur le VPS
# Contenu de ~/.ssh/deploy_nouvelan2027     → secret DEPLOY_SSH_KEY
```

`ADMIN_TOKEN` n'est **pas** un secret GitHub : il vit uniquement dans `deploy/vps/.env` sur le VPS.
Au premier passage, `make vps-check` échoue tant que ce fichier n'a pas été créé à la main : c'est voulu.
Le créer (étape 5), puis relancer le job.
