// Petit service sans dépendance qui enregistre les réponses oui/non et l'avancement du jeu.
//   POST /api/reponse      { invite, reponse: "oui" | "non" }
//   POST /api/progression  { invite, etape: "e1" | "e2" | "e3" | "etoiles" | "final" }
//   GET  /api/orga         (Authorization: Bearer <ADMIN_TOKEN>) : tableau de bord de l'organisateur
//   GET  /api/sante
// Les invités autorisés et leurs listes « à apporter » sont lus dans le CONFIG de site/script.js.
// Les données tiennent dans un fichier JSON (DATA_DIR/reponses.json), écrit de façon atomique.
"use strict";

const http = require("http");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const ETAPES = ["e1", "e2", "e3", "etoiles", "final"];
const SANS_CODE = "_sans_code";
const TAILLE_MAX = 2048;              // octets acceptés par requête
const MAX_ECHECS = 20;                // tentatives d'accès ratées tolérées…
const FENETRE_ECHECS = 15 * 60e3;     // …sur 15 minutes
const HISTORIQUE_MAX = 20;

/** Charge CONFIG depuis site/script.js (le jeu ne démarre pas : pas de document). */
function lireConfig(cheminScript) {
  const source = fs.readFileSync(cheminScript, "utf8");
  const bac = { document: { getElementById: () => null }, window: {}, console: { warn() {}, log() {} } };
  vm.createContext(bac);
  vm.runInContext(`${source}\n;globalThis.__c = JSON.stringify({ CONFIG, aApporter: Object.fromEntries(
    Object.entries(CONFIG.invites).map(([c, i]) => [c, listeAApporter(i.aApporter)])) });`, bac, { timeout: 1000 });
  const { CONFIG, aApporter } = JSON.parse(bac.__c);
  const invites = {};
  for (const [code, i] of Object.entries(CONFIG.invites)) {
    invites[code] = { noms: String(i.noms), vous: Boolean(i.vous), aApporter: aApporter[code] };
  }
  const pourTous = Array.isArray(CONFIG.pourTous) ? CONFIG.pourTous.map(String).filter((l) => l.trim()) : [];
  return { rendezVous: CONFIG.rendezVous, pourTous, invites };
}

/** Fichier JSON + file d'écriture (une écriture à la fois, tmp puis rename). */
function creerStockage(dossier) {
  fs.mkdirSync(dossier, { recursive: true });
  const fichier = path.join(dossier, "reponses.json");
  let donnees = { invites: {} };
  try {
    donnees = JSON.parse(fs.readFileSync(fichier, "utf8"));
    if (!donnees || typeof donnees.invites !== "object") donnees = { invites: {} };
  } catch (err) {
    if (err.code !== "ENOENT") {
      // Fichier illisible : on le met de côté plutôt que de l'écraser
      const copie = `${fichier}.illisible-${Date.now()}`;
      try { fs.renameSync(fichier, copie); } catch (e) { /* ignore */ }
      console.error(`[api] reponses.json illisible, mis de côté sous ${copie}`);
    }
  }
  let file = Promise.resolve();
  return {
    lire: () => donnees,
    modifier(fn) {
      fn(donnees);
      const instantane = JSON.stringify(donnees, null, 2);
      file = file
        .then(async () => {
          const tmp = `${fichier}.tmp`;
          await fsp.writeFile(tmp, instantane, { mode: 0o600 });
          await fsp.rename(tmp, fichier);
        })
        .catch((err) => console.error("[api] écriture impossible :", err.message));
      return file;
    },
    attendre: () => file,
  };
}

function envoyerJson(res, statut, objet) {
  res.writeHead(statut, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(objet));
}

function lireCorps(req) {
  return new Promise((resoudre, rejeter) => {
    let taille = 0;
    const morceaux = [];
    // Au-delà de TAILLE_MAX on continue de lire sans rien garder, pour pouvoir répondre 413 proprement
    // (en production, nginx borne déjà la taille avec client_max_body_size).
    req.on("data", (m) => {
      taille += m.length;
      if (taille <= TAILLE_MAX) morceaux.push(m);
    });
    req.on("end", () => {
      if (taille > TAILLE_MAX) { rejeter(Object.assign(new Error("requête trop grosse"), { statut: 413 })); return; }
      try { resoudre(JSON.parse(Buffer.concat(morceaux).toString("utf8") || "{}")); }
      catch (e) { rejeter(Object.assign(new Error("JSON invalide"), { statut: 400 })); }
    });
    req.on("error", rejeter);
  });
}

/**
 * Crée le gestionnaire HTTP. Il renvoie true s'il a traité la requête (chemin /api/…).
 * Utilisé par le service de production et par le serveur de dev.
 */
function creerGestionnaire({ dossierDonnees, cheminConfig, jeton }) {
  // Le CONFIG est relu dès que script.js change (utile en dev : plus besoin de redémarrer).
  // Si la nouvelle version est illisible (fichier en cours d'édition), on garde la précédente.
  let config = lireConfig(cheminConfig);
  let versionConfig = fs.statSync(cheminConfig).mtimeMs;
  function configActuelle() {
    try {
      const version = fs.statSync(cheminConfig).mtimeMs;
      if (version !== versionConfig) {
        config = lireConfig(cheminConfig);
        versionConfig = version;
        console.log("[api] CONFIG relu depuis", cheminConfig);
      }
    } catch (err) {
      console.error("[api] CONFIG illisible, version précédente conservée :", err.message);
    }
    return config;
  }
  const stock = creerStockage(dossierDonnees);
  const empreinte = (s) => crypto.createHash("sha256").update(String(s)).digest();
  const empreinteJeton = typeof jeton === "string" && jeton.length >= 16 ? empreinte(jeton) : null;
  let echecs = [];

  const maintenant = () => new Date().toISOString();
  const cleInvite = (v) => {
    if (v === "" || v === null || v === undefined) return SANS_CODE;
    const code = String(v).trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(configActuelle().invites, code) ? code : null;
  };
  const fiche = (d, cle) => (d.invites[cle] = d.invites[cle] || {});

  function autorise(req) {
    if (!empreinteJeton) return "desactive";
    const t = Date.now();
    echecs = echecs.filter((e) => t - e < FENETRE_ECHECS);
    if (echecs.length >= MAX_ECHECS) return "bloque";
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (m && crypto.timingSafeEqual(empreinte(m[1]), empreinteJeton)) return "ok";
    echecs.push(t);
    return "refuse";
  }

  function tableauDeBord() {
    const config = configActuelle();
    const d = stock.lire();
    const ligne = (code, i) => {
      const f = d.invites[code] || {};
      return {
        code, noms: i ? i.noms : code, vous: i ? i.vous : false, aApporter: i ? i.aApporter : [],
        reponse: f.reponse || null, reponduLe: f.reponduLe || null, historique: f.historique || [],
        etape: f.etape || null, etapeLe: f.etapeLe || null, finiLe: f.finiLe || null,
      };
    };
    return {
      genereLe: maintenant(),
      rendezVous: config.rendezVous,
      pourTous: config.pourTous,
      invites: Object.entries(config.invites).map(([code, i]) => ligne(code, i)),
      // codes enregistrés qui ne sont plus dans le CONFIG (invité renommé ou retiré)
      anciens: Object.keys(d.invites).filter((c) => c !== SANS_CODE && !config.invites[c]).map((c) => ligne(c, null)),
      sansCode: d.invites[SANS_CODE] ? ligne(SANS_CODE, null) : null,
    };
  }

  return async function gerer(req, res) {
    const chemin = new URL(req.url, "http://x").pathname;
    if (!chemin.startsWith("/api/")) return false;
    try {
      if (chemin === "/api/sante") {
        envoyerJson(res, 200, { ok: true });
      } else if (chemin === "/api/reponse" || chemin === "/api/progression") {
        if (req.method !== "POST") { envoyerJson(res, 405, { erreur: "méthode" }); return true; }
        if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) { envoyerJson(res, 415, { erreur: "JSON attendu" }); return true; }
        const corps = await lireCorps(req);
        const cle = cleInvite(corps.invite);
        if (!cle) { envoyerJson(res, 400, { erreur: "invité inconnu" }); return true; }

        if (chemin === "/api/reponse") {
          if (corps.reponse !== "oui" && corps.reponse !== "non") { envoyerJson(res, 400, { erreur: "reponse : oui ou non" }); return true; }
          const le = maintenant();
          await stock.modifier((d) => {
            const f = fiche(d, cle);
            f.reponse = corps.reponse;
            f.reponduLe = le;
            f.historique = (f.historique || []).concat({ reponse: corps.reponse, le }).slice(-HISTORIQUE_MAX);
          });
        } else {
          const rang = ETAPES.indexOf(corps.etape);
          if (rang < 0) { envoyerJson(res, 400, { erreur: "etape inconnue" }); return true; }
          const le = maintenant();
          await stock.modifier((d) => {
            const f = fiche(d, cle);
            if (ETAPES.indexOf(f.etape) < rang) { f.etape = corps.etape; f.etapeLe = le; }  // on garde l'étape la plus avancée
            if (corps.etape === "final" && !f.finiLe) f.finiLe = le;
          });
        }
        envoyerJson(res, 200, { ok: true });
      } else if (chemin === "/api/orga") {
        if (req.method !== "GET") { envoyerJson(res, 405, { erreur: "méthode" }); return true; }
        const acces = autorise(req);
        if (acces === "desactive") envoyerJson(res, 503, { erreur: "ADMIN_TOKEN non configuré" });
        else if (acces === "bloque") envoyerJson(res, 429, { erreur: "trop d'essais, réessayer plus tard" });
        else if (acces === "refuse") envoyerJson(res, 401, { erreur: "code d'accès incorrect" });
        else envoyerJson(res, 200, tableauDeBord());
      } else {
        envoyerJson(res, 404, { erreur: "introuvable" });
      }
    } catch (err) {
      envoyerJson(res, err.statut || 500, { erreur: err.statut ? err.message : "erreur interne" });
      if (!err.statut) console.error("[api]", err);
    }
    return true;
  };
}

module.exports = { creerGestionnaire, lireConfig, ETAPES, SANS_CODE };

/* ---------- Service autonome (production) ---------- */
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const jeton = process.env.ADMIN_TOKEN || "";
  if (jeton.length < 16) console.warn("[api] ADMIN_TOKEN absent ou trop court : la page d'organisation est désactivée.");
  const gerer = creerGestionnaire({
    dossierDonnees: process.env.DATA_DIR || path.join(__dirname, "donnees"),
    cheminConfig: process.env.CONFIG_SCRIPT || path.join(__dirname, "..", "site", "script.js"),
    jeton,
  });
  const serveur = http.createServer(async (req, res) => {
    if (!(await gerer(req, res))) envoyerJson(res, 404, { erreur: "introuvable" });
  });
  serveur.listen(port, "0.0.0.0", () => console.log(`[api] à l'écoute sur le port ${port}`));
  const arreter = () => serveur.close(() => process.exit(0));
  process.on("SIGTERM", arreter);
  process.on("SIGINT", arreter);
}
