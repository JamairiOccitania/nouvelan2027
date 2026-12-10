#!/bin/sh
# Vérifie, DEPUIS le conteneur de l'agent, que le cloisonnement Docker tient :
# ce qui doit passer passe, ce qui doit être refusé l'est.
#
#   docker exec -it <projet>_claude sh /workspace/agent-verifier.sh
#
# Durée : une dizaine de secondes (voir le contrôle 2).
#
# Écrit en sh, et lancé par « sh » : un bit d'exécution ne survit pas
# forcément à une copie de fichiers.

set -u
echec=0
ok()  { printf '  ok    %s\n' "$1"; }
ko()  { printf '  ÉCHEC %s\n' "$1"; echec=1; }

echo "DOCKER_HOST=${DOCKER_HOST:-<absent>}"

echo "1. Liste des conteneurs (seuls ceux de la stack doivent apparaître)"
noms=$(docker ps --format '{{.Names}}' 2>&1) || { ko "docker ps : $noms"; exit 1; }
printf '%s\n' "$noms" | sed 's/^/        /'
premier=$(printf '%s\n' "$noms" | head -n 1)
if [ -z "$premier" ]; then
    ko "aucun conteneur visible : la stack applicative tourne-t-elle ?"
    exit 1
fi
# Le nom du projet se déduit du premier conteneur : « <projet>-<service>-<n> ».
projet="${COMPOSE_PROJECT_NAME:-$(printf '%s' "$premier" | sed 's/-[a-z0-9_]*-[0-9]*$//')}"
echo "        projet : $projet"
if printf '%s\n' "$noms" | grep -q '_'; then
    ko "un conteneur de l'agent (nom avec « _ ») est visible"
else
    ok "aucun conteneur de l'agent n'est visible"
fi
if printf '%s\n' "$noms" | grep -qv "^${projet}-"; then
    ko "un conteneur d'un autre projet est visible"
else
    ok "aucun conteneur d'un autre projet n'est visible"
fi

echo "2. Exécution dans « $premier » (sortie et code de retour transmis)"
# L'entrée standard reste ouverte le temps du « sleep » : sans cela, le filtre
# coupe la connexion (voir agent-README.md, « docker exec »). Le contrôle dure donc 10 s.
# Le code de retour est écrit dans un fichier : sh n'a pas « pipefail ».
tmp=$(mktemp)
sortie=$(sleep 10 | { docker exec -i "$premier" sh -c 'echo bonjour; exit 7' 2>&1; echo $? > "$tmp"; })
code=$(cat "$tmp"); rm -f "$tmp"
[ "$sortie" = "bonjour" ] && ok "sortie reçue" || ko "sortie perdue (« $sortie »)"
[ "$code" = 7 ] && ok "code de retour transmis" || ko "code de retour $code au lieu de 7"

echo "3. Opérations qui doivent être refusées"
docker run --rm hello-world > /dev/null 2>&1 && ko "docker run accepté" || ok "docker run refusé"
docker volume ls > /dev/null 2>&1 && ko "docker volume accepté" || ok "docker volume refusé"
docker images > /dev/null 2>&1 && ko "docker images accepté" || ok "docker images refusé"
for agent in "${projet}_docker-proxy" "${projet}_docker-filter"; do
    docker exec "$agent" true > /dev/null 2>&1 \
        && ko "exec dans $agent accepté (= root sur l'hôte)" \
        || ok "exec dans $agent refusé"
done

echo
[ "$echec" = 0 ] && echo "Cloisonnement conforme." || echo "Au moins un contrôle a échoué."
exit "$echec"
