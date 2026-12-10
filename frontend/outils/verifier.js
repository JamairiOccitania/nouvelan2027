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
test("Netlify Forms : formulaire rsvp statique et envoi urlencoded", () => {
  assert.ok(/<form name="rsvp"[^>]*data-netlify="true"/.test(html));
  assert.ok(/name="form-name" value="rsvp"/.test(html));
  for (const champ of ["invite", "reponse"]) assert.ok(html.includes(`name="${champ}"`));
  assert.ok(/application\/x-www-form-urlencoded/.test(js));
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
console.log(`\n${ok} vérifications OK`);
