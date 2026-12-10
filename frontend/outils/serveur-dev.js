// Petit serveur statique de dev (sans dépendance) : sert frontend/site/.
// Accepte les options passées par docker-compose.dev.yml : --host 0.0.0.0 --port 5173
const http = require("http");
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const opt = (nom, defaut) => {
  const i = args.indexOf(`--${nom}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : defaut;
};
const HOTE = opt("host", "0.0.0.0");
const PORT = Number(opt("port", 5173));
const RACINE = path.resolve(__dirname, "..", "site");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".json": "application/json",
};

// L'API (réponses oui/non, avancement, page d'organisation) tourne dans le même processus en dev.
// Données de dev : frontend/api/donnees/ (non versionné). Code d'accès de dev : ADMIN_TOKEN ou la valeur ci-dessous.
const { creerGestionnaire } = require("../api/serveur.js");
const JETON_DEV = process.env.ADMIN_TOKEN || "jeton-de-dev-local";
const api = creerGestionnaire({
  dossierDonnees: path.resolve(__dirname, "..", "api", "donnees"),
  cheminConfig: path.join(RACINE, "script.js"),
  jeton: JETON_DEV,
});
console.log(process.env.ADMIN_TOKEN
  ? "Page d'organisation (dev) : /organisation.html, code d'accès = ADMIN_TOKEN"
  : `Page d'organisation (dev) : /organisation.html, code d'accès « ${JETON_DEV} »`);

http
  .createServer(async (req, res) => {
    if (await api(req, res)) return;
    let chemin;
    try {
      chemin = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (chemin.endsWith("/")) chemin += "index.html";
    const fichier = path.join(RACINE, path.normalize(chemin));
    if (!fichier.startsWith(RACINE + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(fichier, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Introuvable");
        return;
      }
      res.writeHead(200, {
        "Content-Type": TYPES[path.extname(fichier)] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(data);
    });
  })
  .listen(PORT, HOTE, () => console.log(`Site servi sur http://${HOTE}:${PORT}/`));
