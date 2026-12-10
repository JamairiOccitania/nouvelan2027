# Image de production : nginx seul, qui sert le site statique tel quel.
# Pas d'étape Node : aucune dépendance à installer, donc pas de pic mémoire à la construction sur le VPS.
# Contexte de construction : la racine du dépôt (voir deploy/vps/docker-compose.yml).
FROM nginx:1.27-alpine

COPY deploy/vps/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/site/ /usr/share/nginx/html/

# Sonde de santé : route dédiée, servie par nginx lui-même (127.0.0.1, sans filtrage d'hôte)
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/sante || exit 1
