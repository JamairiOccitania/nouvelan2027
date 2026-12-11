// Vérifications rapides sans navigateur : `npm run lint`
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const dossier = path.resolve(__dirname, "..", "site");
const lire = (f) => fs.readFileSync(path.join(dossier, f), "utf8");
const js = lire("script.js");
const html = lire("index.html");
const css = lire("style.css");

// Charge script.js sans DOM (le jeu s'arrête faute de #app) et récupère CONFIG + outils
const bac = { document: { getElementById: () => null }, window: {}, console: { warn: () => {} } };
vm.createContext(bac);
vm.runInContext(js + "\n;globalThis.__x = { CONFIG, normaliser, LISTE_GENERIQUE, listeAApporter, MOT_GENERIQUE, IMAGE };", bac);
const { CONFIG, normaliser, LISTE_GENERIQUE, listeAApporter, MOT_GENERIQUE, IMAGE } = bac.__x;

let ok = 0;
const test = (nom, fn) => { fn(); ok++; console.log("ok  -", nom); };

test("CONFIG.rendezVous complet", () => {
  for (const k of ["date", "heure", "lieu"]) assert.ok(typeof CONFIG.rendezVous[k] === "string" && CONFIG.rendezVous[k]);
});
test("CONFIG.pourTous : liste de lignes (facultative)", () => {
  if (CONFIG.pourTous === undefined) return;
  assert.ok(Array.isArray(CONFIG.pourTous), "pourTous doit être une liste");
  for (const l of CONFIG.pourTous) assert.ok(typeof l === "string" && l.trim(), "ligne vide dans pourTous");
  assert.ok(html.includes('id="mission-tous-liste"'));
});
test("CONFIG.invites bien formés", () => {
  for (const [code, inv] of Object.entries(CONFIG.invites)) {
    assert.match(code, /^[a-z0-9-]+$/, `code invalide pour une URL : ${code}`);
    assert.ok(typeof inv.noms === "string" && inv.noms, `noms manquant : ${code}`);
    assert.ok(typeof inv.vous === "boolean", `vous doit être true/false : ${code}`);
    assert.ok(Array.isArray(inv.aApporter), `aApporter doit être une liste ["…", "…"] : ${code}`);
    assert.ok(inv.aApporter.length >= 1 && inv.aApporter.length <= 5, `aApporter : 1 à 5 lignes : ${code}`);
    for (const l of inv.aApporter) assert.ok(typeof l === "string" && l.trim(), `ligne vide dans aApporter : ${code}`);
    assert.ok(typeof inv.motCode === "string", `motCode manquant : ${code}`);
    const nb = normaliser(inv.motCode).replace(/[0-9]/g, "").length;
    assert.ok(nb >= 1, `motCode sans lettre : ${code}`);
    if (nb > 7) console.log(`  attention : motCode de ${code} = ${nb} lettres (> 7)`);
  }
});
test("normalisation des réponses", () => {
  assert.strictEqual(normaliser("Feu-de Camp"), normaliser("FEU DE CAMP"));
  assert.strictEqual(normaliser("ÉtOîlé"), "etoile");
  assert.strictEqual(normaliser("Bœuf"), "boeuf");
  assert.strictEqual(normaliser("5 - 4 - 3"), "543");
});
test("mode générique : JOIE et [\"Ta bonne humeur\"]", () => {
  assert.strictEqual(MOT_GENERIQUE, "JOIE");
  assert.deepStrictEqual(Array.from(LISTE_GENERIQUE), ["Ta bonne humeur"]);
  assert.deepStrictEqual(Array.from(listeAApporter(["  a ", "", "b"])), ["a", "b"]);
});
test("énigme 1 : solution 5-4-3, cases Hiboux / Hérissons / Écureuils dans l'ordre", () => {
  assert.ok(/reponse: "543"/.test(js));
  const ordre = ["e1-hiboux", "e1-herissons", "e1-ecureuils"].map((id) => html.indexOf(`id="${id}"`));
  assert.ok(ordre.every((i) => i > 0) && ordre[0] < ordre[1] && ordre[1] < ordre[2]);
});
test("énigme 2 : l'ardoise PMAC ED UEF se lit FEU DE CAMP à l'envers", () => {
  const m = html.match(/class="ardoise__message"[^>]*>([\s\S]*?)<\/p>/);
  const message = m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  assert.strictEqual(message, "PMAC ED UEF");
  assert.strictEqual(message.split("").reverse().join(""), "FEU DE CAMP");
  const ecran = html.slice(html.indexOf('id="ecran-e2"'), html.indexOf('id="ecran-e3"'));
  assert.ok(!/feu de camp/i.test(ecran), "l'écran 2 ne doit pas donner la réponse");
});
test("l'image existe et fait environ 262 Ko", () => {
  const taille = fs.statSync(path.join(dossier, IMAGE)).size;
  assert.ok(taille > 100000 && taille < 600000, `${IMAGE} : ${taille} octets`);
});
test("cadrages : background-size/position cohérents avec les zones de l'image", () => {
  const W = 1152, H = 864;
  const zones = { bar: [752, 300], poele: [400, 360], ciel: [380, 0] };
  for (const [nom, [x, y]] of Object.entries(zones)) {
    const regle = css.match(new RegExp(`\\.cadrage--${nom}\\s*\\{[^}]*background-position:\\s*([\\d.]+)%\\s+([\\d.]+)%`));
    assert.ok(regle, `règle .cadrage--${nom} introuvable`);
    const px = (x / (W - 400)) * 100, py = (y / (H - 300)) * 100;
    assert.ok(Math.abs(px - Number(regle[1])) < 0.2 && Math.abs(py - Number(regle[2])) < 0.2, `${nom} : attendu ${px.toFixed(1)}% ${py.toFixed(1)}%`);
  }
});
test("le jeu envoie réponse et avancement à /api (chemin relatif, JSON)", () => {
  assert.ok(!/data-netlify|formspree/i.test(html + js), "plus de Netlify Forms ni Formspree");
  assert.ok(/fetch\(`\/api\/\$\{chemin\}`/.test(js));
  assert.ok(/envoyerApi\("reponse"/.test(js) && /envoyerApi\("progression"/.test(js));
});
test("les #id utilisés par script.js existent dans index.html", () => {
  const ids = new Set([...js.matchAll(/\$\("#([\w-]+)/g)].map((m) => m[1]));
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `#${id} absent de index.html`);
  for (const n of [1, 2, 3]) assert.ok(html.includes(`id="form-e${n}"`) && html.includes(`id="ecran-e${n}"`));
  for (const e of ["accueil", "non", "e1", "e2", "e3", "etoiles", "final"]) assert.ok(html.includes(`data-ecran="${e}"`), e);
});
test("aucun innerHTML alimenté par des données invité", () => {
  const lignes = js.split("\n").filter((l) => l.includes("innerHTML"));
  for (const l of lignes) assert.ok(!/invite|noms|aApporter|motCoffre/.test(l), l.trim());
});
test("page d'organisation : non indexée, sans innerHTML", () => {
  const orga = lire("organisation.html");
  assert.ok(/<meta name="robots" content="noindex/.test(orga));
  assert.ok(!/innerHTML/.test(orga));
  assert.ok(/Authorization: `Bearer \$\{jeton\}`/.test(orga));
});

/* ---------- API : réponses, avancement, page d'organisation ---------- */
(async () => {
  const http = require("http");
  const os = require("os");
  const { creerGestionnaire } = require("../api/serveur.js");
  const dossierDonnees = fs.mkdtempSync(path.join(os.tmpdir(), "api-test-"));
  const JETON = "jeton-de-test-0123456789";
  const demarrer = () => {
    const gerer = creerGestionnaire({ dossierDonnees, cheminConfig: path.join(dossier, "script.js"), jeton: JETON });
    const s = http.createServer(async (req, res) => { if (!(await gerer(req, res))) { res.writeHead(404); res.end(); } });
    return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s)));
  };
  const appel = (s, methode, chemin, corps, entetes = {}) => new Promise((ok, ko) => {
    const donnees = corps === undefined ? null : (typeof corps === "string" ? corps : JSON.stringify(corps));
    const req = http.request({ host: "127.0.0.1", port: s.address().port, method: methode, path: chemin,
      headers: Object.assign(donnees ? { "Content-Type": "application/json" } : {}, entetes) }, (res) => {
      let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => ok({ statut: res.statusCode, json: b ? JSON.parse(b) : null }));
    });
    req.on("error", ko);
    if (donnees) req.write(donnees);
    req.end();
  });
  const testA = async (nom, fn) => { await fn(); ok++; console.log("ok  -", nom); };

  try {
    let s = await demarrer();
    const code = Object.keys(CONFIG.invites)[0];
    const auth = { Authorization: `Bearer ${JETON}` };

    await testA("API : santé", async () => assert.strictEqual((await appel(s, "GET", "/api/sante")).statut, 200));
    await testA("API : réponses refusées si invalides", async () => {
      assert.strictEqual((await appel(s, "POST", "/api/reponse", { invite: "inconnu", reponse: "oui" })).statut, 400);
      assert.strictEqual((await appel(s, "POST", "/api/reponse", { invite: code, reponse: "peut-être" })).statut, 400);
      assert.strictEqual((await appel(s, "GET", "/api/reponse")).statut, 405);
      assert.strictEqual((await appel(s, "POST", "/api/reponse", "x".repeat(5000))).statut, 413);
      assert.strictEqual((await appel(s, "POST", "/api/reponse", "pas du json")).statut, 400);
      const r = await appel(s, "POST", "/api/reponse", "invite=a", { "Content-Type": "application/x-www-form-urlencoded" });
      assert.strictEqual(r.statut, 415);
    });
    await testA("API : réponse et avancement enregistrés (on garde l'étape la plus avancée)", async () => {
      assert.strictEqual((await appel(s, "POST", "/api/reponse", { invite: code, reponse: "non" })).statut, 200);
      assert.strictEqual((await appel(s, "POST", "/api/reponse", { invite: code, reponse: "oui" })).statut, 200);
      for (const etape of ["e1", "e3", "e2", "final"]) {
        assert.strictEqual((await appel(s, "POST", "/api/progression", { invite: code, etape })).statut, 200);
      }
      assert.strictEqual((await appel(s, "POST", "/api/reponse", { invite: "", reponse: "oui" })).statut, 200);  // sans code
    });
    await testA("API : page d'organisation protégée par le code d'accès", async () => {
      assert.strictEqual((await appel(s, "GET", "/api/orga")).statut, 401);
      assert.strictEqual((await appel(s, "GET", "/api/orga", undefined, { Authorization: "Bearer faux" })).statut, 401);
      const r = await appel(s, "GET", "/api/orga", undefined, auth);
      assert.strictEqual(r.statut, 200);
      const g = r.json.invites.find((i) => i.code === code);
      assert.strictEqual(g.reponse, "oui");
      assert.strictEqual(g.historique.length, 2);
      assert.strictEqual(g.etape, "final");
      assert.ok(g.finiLe && g.noms === CONFIG.invites[code].noms && g.aApporter.length >= 1);
      assert.strictEqual(r.json.invites.length, Object.keys(CONFIG.invites).length);
      assert.ok(r.json.sansCode && r.json.sansCode.reponse === "oui");
      assert.deepStrictEqual(r.json.pourTous, Array.from(CONFIG.pourTous || []));
    });
    await testA("API : les données survivent à un redémarrage", async () => {
      await new Promise((f) => s.close(f));
      s = await demarrer();
      const r = await appel(s, "GET", "/api/orga", undefined, auth);
      assert.strictEqual(r.json.invites.find((i) => i.code === code).reponse, "oui");
    });
    await testA("API : trop d'essais ratés → 429", async () => {
      let dernier;
      for (let i = 0; i < 25; i++) dernier = await appel(s, "GET", "/api/orga", undefined, { Authorization: `Bearer faux${i}` });
      assert.strictEqual(dernier.statut, 429);
    });
    await new Promise((f) => s.close(f));

    await testA("API : le CONFIG modifié est relu sans redémarrage (et un fichier cassé est ignoré)", async () => {
      const copie = path.join(dossierDonnees, "script-copie.js");
      fs.copyFileSync(path.join(dossier, "script.js"), copie);
      const gerer = creerGestionnaire({ dossierDonnees: path.join(dossierDonnees, "relu"), cheminConfig: copie, jeton: JETON });
      const s2 = await new Promise((okS) => {
        const srv = http.createServer(async (req, res) => { if (!(await gerer(req, res))) { res.writeHead(404); res.end(); } });
        srv.listen(0, "127.0.0.1", () => okS(srv));
      });
      const codes = async () => (await appel(s2, "GET", "/api/orga", undefined, auth)).json.invites.map((i) => i.code);
      assert.ok(!(await codes()).includes("testajout"));
      // ajout d'un invité dans la copie, avec une date de modification nettement différente
      const ajout = fs.readFileSync(copie, "utf8").replace("invites: {",
        'invites: {\n    "testajout": { noms: "Test", vous: false, motCode: "TEST", aApporter: ["x"] },');
      fs.writeFileSync(copie, ajout);
      fs.utimesSync(copie, new Date(), new Date(Date.now() + 5000));
      assert.ok((await codes()).includes("testajout"), "le nouvel invité doit apparaître");
      assert.strictEqual((await appel(s2, "POST", "/api/reponse", { invite: "testajout", reponse: "oui" })).statut, 200);
      // fichier cassé : la version précédente est conservée
      fs.writeFileSync(copie, "const CONFIG = {");
      fs.utimesSync(copie, new Date(), new Date(Date.now() + 10000));
      const avant = console.error; console.error = () => {};
      try { assert.ok((await codes()).includes("testajout"), "version précédente conservée"); }
      finally { console.error = avant; }
      await new Promise((f) => s2.close(f));
    });
  } finally {
    fs.rmSync(dossierDonnees, { recursive: true, force: true });
  }
  console.log(`\n${ok} vérifications OK`);
})().catch((err) => { console.error(err); process.exit(1); });
