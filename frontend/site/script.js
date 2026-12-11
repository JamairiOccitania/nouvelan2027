/* =========================================================
   CONFIGURATION — tout le contenu modifiable est ici
   ========================================================= */
const CONFIG = {
  // lieu : avec sa préposition (« au 28 rue… », « chez Gilles »)
  // convives : affiché « Nous serons … pour la fête. » sur l'écran final (laisser "" pour ne rien afficher)
  rendezVous: { date: "jeudi 31 décembre", heure: "19h30", lieu: "au 28 rue de la Marne", convives: "une dizaine" },
  // Affiché à tous les invités sous leur liste personnelle (« Et pour tout le monde : »)
  pourTous: ["De la joie et de la bonne humeur", "L'esprit de fête", "Une playlist musicale"],
  invites: {
    // motCode : un mot court (3 à 7 lettres) à déchiffrer dans le coffre
    // aApporter : la liste affichée sur l'écran final, une ligne par élément (1 à 5 lignes)
    // Exemple : motCode: "PAIN", aApporter: ["2 baguettes de pain", "1 beau plateau de fromages", "Ta plus belle bonne humeur"]
    // Couples : toujours le prénom féminin en premier dans « noms »
    "gilles":            { noms: "Gilles",               vous: false, motCode: "CHAMPAGNE", aApporter: ["Un dessert", "Une bouteille de champagne ou de blanquette"] },
    "muriel":            { noms: "Muriel",               vous: false, motCode: "FESTIVITÉS", aApporter: ["Des gâteaux apéro", "Des crevettes", "Une boisson sans alcool"] },
    "marco":             { noms: "Marco",                vous: false, motCode: "VOEUX", aApporter: ["Du chocolat", "Une bouteille"] },
    "sandrine-stephane": { noms: "Sandrine et Stéphane", vous: true,  motCode: "RÉVEILLON", aApporter: ["Du fromage", "Des huîtres", "Une bouteille de vin blanc"] },
    // lien gardé en ?c=elsa-emma (QR code déjà prévu) ; seul le nom affiché a changé
    "elsa-emma":         { noms: "Elsa et Manu",         vous: true,  motCode: "MINUIT", aApporter: ["Une entrée", "Des fruits", "Une bouteille de votre choix"] },
    "oceane":            { noms: "Océane",               vous: false, motCode: "BELLA", aApporter: ["Ton sourire", "Ta bonne humeur", "Je t'aime"] },
    "lo":                { noms: "Lo",                   vous: false, motCode: "RENOUVEAU", aApporter: ["Des verrines", "De la truite", "Du vin pétillant"] },
  },
};

/** Mot et liste de repli quand le code invité est absent ou inconnu. */
const MOT_GENERIQUE = "JOIE";
const LISTE_GENERIQUE = ["Ta bonne humeur"];

/** L'illustration unique, réutilisée sur tous les écrans. */
const IMAGE = "img/accueil.jpg";

/* =========================================================
   Outils partagés (utilisés aussi par generer-qr.html)
   ========================================================= */

/** Retire accents et ligatures : « Étoile » → « Etoile », « œuf » → « oeuf ». */
function sansAccents(texte) {
  return String(texte)
    .replace(/œ/g, "oe").replace(/Œ/g, "OE")
    .replace(/æ/g, "ae").replace(/Æ/g, "AE")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Forme comparable d'une réponse : sans majuscules, accents, espaces, tirets ni ponctuation. */
function normaliser(texte) {
  return sansAccents(texte).toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** aApporter accepte une liste de lignes (ou, par tolérance, une seule chaîne). */
function listeAApporter(valeur) {
  const liste = Array.isArray(valeur) ? valeur : [valeur];
  return liste.map((l) => String(l == null ? "" : l).trim()).filter(Boolean);
}

// Avertit l'organisateur si la configuration d'un invité sort des clous
Object.entries(CONFIG.invites).forEach(([code, invite]) => {
  const lignes = listeAApporter(invite.aApporter).length;
  if (lignes < 1 || lignes > 5) {
    console.warn(`[CONFIG] aApporter de « ${code} » contient ${lignes} ligne(s) : prévoir de 1 à 5 lignes.`);
  }
  const nb = sansAccents(invite.motCode || "").replace(/[^A-Za-z]/g, "").length;
  if (nb > 7) {
    console.warn(`[CONFIG] Le motCode de « ${code} » fait ${nb} lettres : 7 au maximum conseillé.`);
  } else if (nb === 0) {
    console.warn(`[CONFIG] Le motCode de « ${code} » ne contient aucune lettre.`);
  }
});

/* =========================================================
   Le jeu (seulement sur la page qui contient #app)
   ========================================================= */
(function () {
  "use strict";

  const app = document.getElementById("app");
  if (!app) return;

  /* ---------- Invité ---------- */
  const params = new URLSearchParams(window.location.search);
  const code = (params.get("c") || "").trim().toLowerCase();
  const invite = Object.prototype.hasOwnProperty.call(CONFIG.invites, code) ? CONFIG.invites[code] : null;
  const vous = Boolean(invite && invite.vous);
  const t = (tu, vousTexte) => (vous ? vousTexte : tu);

  // Mode générique : mot « JOIE » et liste ["Ta bonne humeur"]
  const aApporter = invite ? listeAApporter(invite.aApporter) : LISTE_GENERIQUE.slice();
  const motCoffre = invite ? String(invite.motCode || "") : MOT_GENERIQUE;

  /* ---------- Écrans ---------- */
  const ORDRE = ["accueil", "non", "e1", "e2", "e3", "etoiles", "final"];
  const ENIGME_DE = { e1: 1, e2: 2, e3: 3 };

  /* ---------- Sauvegarde (localStorage, par code invité) ---------- */
  const CLE = "prepare-ta-nuit-2027:" + (invite ? code : "_generique");
  const etatVide = () => ({ ecran: "accueil", reponse: null, resolues: {}, essais: {}, revelees: {}, etapeEnvoyee: null });
  const objet = (v) => (v && typeof v === "object" ? v : {});

  function charger() {
    try {
      const brut = window.localStorage.getItem(CLE);
      if (!brut) return etatVide();
      const e = JSON.parse(brut);
      return {
        ecran: ORDRE.includes(e.ecran) ? e.ecran : "accueil",
        reponse: e.reponse === "oui" || e.reponse === "non" ? e.reponse : null,
        resolues: objet(e.resolues),
        essais: objet(e.essais),
        revelees: objet(e.revelees),
        etapeEnvoyee: typeof e.etapeEnvoyee === "string" ? e.etapeEnvoyee : null,
      };
    } catch (err) {
      return etatVide();
    }
  }
  function sauver() {
    try { window.localStorage.setItem(CLE, JSON.stringify(etat)); } catch (err) { /* stockage indisponible : tant pis */ }
  }
  function effacer() {
    try { window.localStorage.removeItem(CLE); } catch (err) { /* idem */ }
  }

  const etat = charger();
  const mouvementReduit = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Téléphone ou tablette : écran tactile, sans souris
  const ecranTactile = window.matchMedia("(hover: none) and (pointer: coarse)");
  let focusAuto = false;      // vrai quand le focus est donné par le script (changement d'écran)

  /* ---------- Raccourcis DOM ---------- */
  const $ = (sel, racine = document) => racine.querySelector(sel);
  const $$ = (sel, racine = document) => Array.from(racine.querySelectorAll(sel));
  const ecrans = $$(".ecran");
  const entete = $("#entete");
  const annonce = $("#annonce");

  function el(balise, classe, texte) {
    const n = document.createElement(balise);
    if (classe) n.className = classe;
    if (texte !== undefined) n.textContent = texte;
    return n;
  }
  function svgEl(viewBox, classe, contenu) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", viewBox);
    if (classe) svg.setAttribute("class", classe);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.innerHTML = contenu; // gabarits constants définis dans ce fichier, jamais de données invité
    return svg;
  }

  /* =========================================================
     L'illustration : chargement, ou repli si elle est absente
     ========================================================= */
  function chargerImage() {
    const img = new Image();
    img.onload = () => {
      document.documentElement.classList.add("image-ok");
      $("#zoom-image").src = IMAGE;
    };
    img.onerror = () => {
      document.documentElement.classList.add("image-absente");
      $("#btn-zoom").disabled = true;
    };
    img.src = IMAGE;
  }

  /* =========================================================
     Alphabet de la forêt : 13 formes × 2 couleurs = 26 symboles
     ========================================================= */
  const COULEURS = [
    { nom: "rose", valeur: "#F6B5C0" },
    { nom: "bleu", valeur: "#A9CFF0" },
  ];
  // Chaque forme : (couleur) => contenu SVG (viewBox 0 0 40 40). Contenus constants, aucune donnée externe.
  const FORMES = [
    { nom: "feuille", svg: (c) => `<path d="M20 4C31 9 35 24 20 36C5 24 9 9 20 4Z" fill="${c}"/><path d="M20 10V32M20 18L26 14M20 25L14 21" fill="none"/>` },
    { nom: "gland", svg: (c) => `<path d="M11 18H29V22C29 30 24 36 20 36C16 36 11 30 11 22Z" fill="${c}"/><path d="M7 19C7 11 13 8 20 8C27 8 33 11 33 19Z" fill="#FFFDF7"/><path d="M20 8V3" fill="none"/>` },
    { nom: "flocon", svg: (c) => `<path d="M20 4V36M6 12L34 28M6 28L34 12" stroke-width="8" fill="none"/><path d="M20 4V36M6 12L34 28M6 28L34 12" stroke="${c}" stroke-width="3.5" fill="none"/>` },
    { nom: "étoile", svg: (c) => `<path d="M20 3L25 14.5L37 15L27.5 23L31 35.5L20 28.5L9 35.5L12.5 23L3 15L15 14.5Z" fill="${c}"/>` },
    { nom: "lune", svg: (c) => `<path d="M25 4A16 16 0 1 0 36 27A13 13 0 1 1 25 4Z" fill="${c}"/>` },
    { nom: "champignon", svg: (c) => `<path d="M15 20H25V33C25 35 23 36 20 36C17 36 15 35 15 33Z" fill="#FFFDF7"/><path d="M4 21C4 11 12 5 20 5C28 5 36 11 36 21Z" fill="${c}"/><circle cx="14" cy="13" r="2.2" fill="#FFFDF7" stroke="none"/><circle cx="25" cy="11" r="2.6" fill="#FFFDF7" stroke="none"/>` },
    { nom: "sapin", svg: (c) => `<rect x="17" y="29" width="6" height="7" fill="#3B3346"/><path d="M20 3L30 16H25L34 29H6L15 16H10Z" fill="${c}"/>` },
    { nom: "cœur", svg: (c) => `<path d="M20 35C8 26 3 19 3 13C3 7 8 4 12 4C16 4 19 7 20 10C21 7 24 4 28 4C32 4 37 7 37 13C37 19 32 26 20 35Z" fill="${c}"/>` },
    { nom: "pomme de pin", svg: (c) => `<path d="M20 3C29 9 32 22 20 37C8 22 11 9 20 3Z" fill="${c}"/><path d="M13 13L20 18L27 13M12 21L20 26L28 21M14 29L20 33L26 29" fill="none" stroke-width="2"/>` },
    { nom: "goutte", svg: (c) => `<path d="M20 3C27 14 32 20 32 26A12 12 0 0 1 8 26C8 20 13 14 20 3Z" fill="${c}"/><path d="M14 25C14 29 16 31 18 32" fill="none" stroke="#FFFDF7" stroke-width="2.5"/>` },
    { nom: "nuage", svg: (c) => `<path d="M10 31A7 7 0 0 1 8.5 17.5A9 9 0 0 1 24 12A8.5 8.5 0 0 1 33 22A4.5 4.5 0 0 1 31 31Z" fill="${c}"/>` },
    { nom: "fleur", svg: (c) => `<g fill="${c}"><circle cx="20" cy="10" r="7"/><circle cx="29.5" cy="17" r="7"/><circle cx="26" cy="28" r="7"/><circle cx="14" cy="28" r="7"/><circle cx="10.5" cy="17" r="7"/></g><circle cx="20" cy="20" r="5.5" fill="#FFF4C9"/>` },
    { nom: "plume", svg: (c) => `<path d="M34 4C20 5 10 15 9 30L13 31C25 28 34 18 34 4Z" fill="${c}"/><path d="M4 37L27 12" fill="none"/>` },
  ];
  const SYMBOLES = [];
  COULEURS.forEach((couleur) => FORMES.forEach((forme) => SYMBOLES.push({ forme, couleur })));
  // Correspondance fixe lettre → symbole (11 est premier avec 26 : bijection)
  const symboleDe = (lettre) => SYMBOLES[((lettre.charCodeAt(0) - 65) * 11) % 26];
  const nomSymbole = (s) => `${s.forme.nom} ${s.couleur.nom}`;

  function svgSymbole(s) {
    const svg = svgEl("0 0 40 40", "", s.forme.svg(s.couleur.valeur));
    svg.setAttribute("stroke", "#3B3346");
    svg.setAttribute("stroke-width", "2.5");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("stroke-linecap", "round");
    return svg;
  }

  // Petit générateur pseudo-aléatoire stable (même légende à chaque visite d'un invité)
  function aleatoire(graine) {
    let h = 2166136261;
    for (const ch of graine) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return () => {
      h += 0x6d2b79f5;
      let x = Math.imul(h ^ (h >>> 15), 1 | h);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  function melanger(liste, hasard) {
    const l = liste.slice();
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(hasard() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  }

  /* =========================================================
     Textes
     ========================================================= */
  const lettresCoffre = sansAccents(motCoffre).toUpperCase().replace(/[^A-Z]/g, "");

  const ENIGMES = {
    1: {
      reponse: "543",
      affichage: "5 - 4 - 3",
      onomatopee: "CLIC !",
      phrase: "Le cadenas s'ouvre !",
      indice: t("Regarde bien en haut des sapins… et tout en bas de la piste.",
                "Regardez bien en haut des sapins… et tout en bas de la piste."),
    },
    2: {
      reponse: "FEU DE CAMP",
      affichage: "FEU DE CAMP",
      onomatopee: "AH AH !",
      phrase: "Direction le poêle !",
      indice: t("Commence par la dernière lettre…", "Commencez par la dernière lettre…"),
    },
    3: {
      reponse: motCoffre,
      affichage: sansAccents(motCoffre).toUpperCase(),
      onomatopee: null,            // le « CRAC ! » s'affiche sur l'écran des étoiles
      phrase: "Le coffre s'ouvre !",
      indice: lettresCoffre
        ? `La première lettre est ${lettresCoffre[0]} et le mot fait ${lettresCoffre.length} lettre${lettresCoffre.length > 1 ? "s" : ""}.`
        : t("Regarde bien chaque symbole…", "Regardez bien chaque symbole…"),
    },
  };

  function remplirTextes() {
    const titre = t("Prépare ta nuit", "Préparez votre nuit");
    $$('[data-t="titre"]').forEach((n) => { n.textContent = titre; });
    document.title = `${titre} 2026 → 2027`;

    $('[data-t="bienvenue"]').textContent = invite ? `Bienvenue ${invite.noms} !` : "Bienvenue !";
    $("#rsvp-question").textContent = t("Tu seras des nôtres pour le réveillon ?", "Vous serez des nôtres pour le réveillon ?");

    $("#texte-non").textContent = invite
      ? t(`C'est dommage, ${invite.noms}, tu rates un réveillon mémorable !`,
          `C'est dommage, ${invite.noms}, vous ratez un réveillon mémorable !`)
      : "C'est dommage, tu rates un réveillon mémorable !";
    $('[data-t="avis"]').textContent = t("Tu as changé d'avis ?", "Vous avez changé d'avis ?");
    $("#btn-finalement").textContent = t("Finalement, je viens !", "Finalement, on vient !");

    $('[data-t="zoom"]').textContent = t("Touche pour zoomer", "Touchez pour zoomer");
    $('[data-t="e1-consigne"]').textContent = t(
      "Avant minuit, trois énigmes t'attendent. Ouvre l'œil : compte les hiboux, les hérissons et les écureuils de la guinguette.",
      "Avant minuit, trois énigmes vous attendent. Ouvrez l'œil : comptez les hiboux, les hérissons et les écureuils de la guinguette.");
    $('[data-t="e3-consigne"]').textContent = t(
      "Le coffre est caché près du poêle. Le mot qui l'ouvre est écrit sur la plaque, en alphabet de la forêt : à toi de le déchiffrer !",
      "Le coffre est caché près du poêle. Le mot qui l'ouvre est écrit sur la plaque, en alphabet de la forêt : à vous de le déchiffrer !");

    $('[data-t="etoiles-consigne"]').textContent = t(
      "Dernière étape : fais un vœu et touche une étoile pour découvrir ta mission.",
      "Dernière étape : faites un vœu et touchez une étoile pour découvrir votre mission.");

    $("#titre-final").textContent = invite ? `Bravo ${invite.noms} !` : "Bravo !";
    $("#mission-titre").textContent = t("Ta mission pour le 31", "Votre mission pour le 31");
    $("#mission-apporte").textContent = t("Tu apportes :", "Vous apportez :");
    const remplirListe = (liste, lignes) => {
      liste.replaceChildren();
      lignes.forEach((ligne) => {
        const li = el("li", "mission__ligne");
        li.append(
          svgEl("0 0 28 28", "mission__pastille",
            '<circle cx="14" cy="14" r="11.5" fill="#A8DCC8" stroke="#3B3346" stroke-width="3"/>' +
            '<path d="M8.5 14.5L12.5 18.5L19.5 10" fill="none" stroke="#3B3346" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
          el("span", "mission__texte", ligne));
        liste.append(li);
      });
    };
    remplirListe($("#mission-liste"), aApporter);
    // Liste commune à tous les invités
    const pourTous = listeAApporter(CONFIG.pourTous || []);
    $("#mission-tous").hidden = pourTous.length === 0;
    remplirListe($("#mission-tous-liste"), pourTous);
    const rdv = CONFIG.rendezVous;
    const convives = rdv.convives ? ` Nous serons ${rdv.convives} pour la fête.` : "";
    $("#rdv-texte").textContent =
      `Rendez-vous ${rdv.date} à ${rdv.heure}, ${rdv.lieu}.${convives} On compte sur ${t("toi", "vous")} pour le décompte !`;
  }

  /* =========================================================
     Énigme 3 : plaque codée + légende
     ========================================================= */
  function construireCoffre() {
    const plaque = $("#mot-code");
    const mots = sansAccents(motCoffre).toUpperCase().trim().split(/\s+/).filter(Boolean);
    const lecture = [];
    mots.forEach((mot, i) => {
      if (i > 0) { plaque.append(el("span", "tuile tuile--espace")); lecture.push("espace"); }
      const groupe = el("span", "mot");
      for (const ch of mot) {
        const tuile = el("span", "tuile");
        if (/[A-Z]/.test(ch)) {
          const s = symboleDe(ch);
          tuile.append(svgSymbole(s));
          lecture.push(nomSymbole(s));
        } else {
          tuile.textContent = ch;     // chiffres et ponctuation restent lisibles tels quels
          lecture.push(ch);
        }
        groupe.append(tuile);
      }
      plaque.append(groupe);
    });
    // Lecteurs d'écran : la plaque est décrite dans l'aria-label de l'image
    $("#cadrage-coffre").setAttribute("aria-label",
      `Le poêle à bois de la guinguette. Devant, une plaque porte un mot écrit en symboles de la nature : ${lecture.join(", ")}.`);

    // Légende : lettres du mot + 3 leurres, mélangées (stables pour un même invité)
    const hasard = aleatoire(code + "|" + lettresCoffre);
    const presentes = Array.from(new Set(lettresCoffre));
    const autres = melanger("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter((l) => !presentes.includes(l)), hasard);
    const legende = melanger(presentes.concat(autres.slice(0, 3)), hasard);
    const liste = $("#alphabet");
    legende.forEach((lettre) => {
      const s = symboleDe(lettre);
      const li = el("li", "alphabet__item");
      li.setAttribute("aria-label", `${nomSymbole(s)} : ${lettre}`);
      const l = el("span", "", `= ${lettre}`);
      l.setAttribute("aria-hidden", "true");
      li.append(svgSymbole(s), l);
      liste.append(li);
    });
  }

  /* =========================================================
     Les étoiles
     ========================================================= */
  // Positions en % du cadrage du ciel (centre de l'étoile), rythme de scintillement en secondes
  const ETOILES = [
    { x: 12, y: 16, rythme: 2.1 },
    { x: 31, y: 46, rythme: 2.9 },
    { x: 50, y: 12, rythme: 1.7 },
    { x: 72, y: 56, rythme: 3.4 },
    { x: 88, y: 20, rythme: 2.5 },
  ];
  const SVG_ETOILE = '<path d="M20 3L25 14.5L37 15L27.5 23L31 35.5L20 28.5L9 35.5L12.5 23L3 15L15 14.5Z" fill="#FFF4C9" stroke="#3B3346" stroke-width="2.5" stroke-linejoin="round"/>';

  function construireEtoiles() {
    const ciel = $("#ciel");
    ETOILES.forEach((e, i) => {
      const b = el("button", "etoile");
      b.type = "button";
      b.setAttribute("aria-label", `Étoile ${i + 1}`);
      b.style.left = `${e.x}%`;
      b.style.top = `${e.y}%`;
      b.style.setProperty("--rythme", `${e.rythme}s`);
      b.style.setProperty("--decalage", `${-i * 0.6}s`);
      b.append(svgEl("0 0 40 40", "", SVG_ETOILE));
      b.addEventListener("click", () => toucherEtoile(b));
      ciel.append(b);
    });
  }

  function toucherEtoile(bouton) {
    $$(".etoile").forEach((b) => { b.disabled = true; });
    bouton.classList.add("est-choisie");
    annonce.textContent = t("Ton vœu est fait !", "Votre vœu est fait !");
    pluie("etoiles");
    window.setTimeout(() => allerA("final"), mouvementReduit.matches ? 900 : 1500);
  }

  /* =========================================================
     Navigation entre écrans
     ========================================================= */
  function mettreAJourProgression() {
    const nb = [1, 2, 3].filter((n) => etat.resolues[n]).length;
    $$(".progression__seg").forEach((seg, i) => seg.classList.toggle("est-plein", Boolean(etat.resolues[i + 1])));
    const barre = $("#progression");
    barre.setAttribute("aria-valuenow", String(nb));
    barre.setAttribute("aria-valuetext", `${nb} énigme${nb > 1 ? "s" : ""} résolue${nb > 1 ? "s" : ""} sur 3`);
  }

  function allerA(nom, { focus = true } = {}) {
    // Une énigme déjà résolue (rechargement pendant la célébration) : on passe à la suite
    while (ENIGME_DE[nom] && etat.resolues[ENIGME_DE[nom]]) nom = ORDRE[ORDRE.indexOf(nom) + 1];

    ecrans.forEach((ecran) => { ecran.hidden = ecran.dataset.ecran !== nom; });
    const cible = ecrans.find((e) => e.dataset.ecran === nom);
    cible.style.animation = "none";      // relance l'animation d'entrée
    void cible.offsetWidth;
    cible.style.animation = "";

    const n = ENIGME_DE[nom];
    entete.hidden = !(n || nom === "etoiles");
    $("#badge").textContent = n ? `Énigme ${n} / 3` : "Dernière étape";
    if (nom === "etoiles") $$(".etoile").forEach((b) => { b.disabled = false; b.classList.remove("est-choisie"); });
    mettreAJourProgression();
    etat.ecran = nom;
    sauver();
    signalerEtape(nom);

    window.scrollTo(0, 0);
    if (focus) {
      // Énigme : focus direct sur le champ de réponse ; sinon sur le titre.
      // Exception : énigme 1 sur écran tactile, il faut d'abord regarder l'image pour compter,
      // donc pas de clavier qui s'ouvre tout seul : focus sur le titre.
      const sansClavier = n === 1 && ecranTactile.matches;
      const cibleFocus = n && !sansClavier ? champsDe(n)[0] : cible.querySelector("h1[tabindex], h2[tabindex]");
      if (cibleFocus) {
        focusAuto = true;
        cibleFocus.focus({ preventScroll: true });
        focusAuto = false;
      }
    }
  }

  /** Première énigme non résolue (ou la suite) */
  function reprendreJeu() {
    allerA(ORDRE.includes(etat.ecran) && !["accueil", "non"].includes(etat.ecran) ? etat.ecran : "e1");
  }

  /* =========================================================
     Envoi à l'API du site : réponse oui/non et avancement
     (pour la page d'organisation). Un échec ne bloque jamais le jeu.
     ========================================================= */
  function envoyerApi(chemin, donnees) {
    try {
      return window.fetch(`/api/${chemin}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({ invite: invite ? code : "" }, donnees)),
        keepalive: true,
      }).then((r) => r.ok, () => false);
    } catch (err) {
      return Promise.resolve(false);
    }
  }

  // Étapes signalées à l'organisateur ; on n'envoie que si l'invité va plus loin que la dernière fois
  const ETAPES_SUIVIES = ["e1", "e2", "e3", "etoiles", "final"];
  function signalerEtape(nom) {
    const rang = ETAPES_SUIVIES.indexOf(nom);
    if (rang < 0 || rang <= ETAPES_SUIVIES.indexOf(etat.etapeEnvoyee)) return;
    envoyerApi("progression", { etape: nom }).then((ok) => {
      if (ok && rang > ETAPES_SUIVIES.indexOf(etat.etapeEnvoyee)) { etat.etapeEnvoyee = nom; sauver(); }
    });
  }

  function repondre(reponse) {
    etat.reponse = reponse;
    sauver();
    envoyerApi("reponse", { reponse });
    if (reponse === "oui") reprendreJeu();
    else allerA("non");
  }

  /* =========================================================
     Image en plein écran (énigme 1)
     ========================================================= */
  function brancherZoom() {
    const dialogue = $("#zoom");
    const ouvrir = $("#btn-zoom");
    const fermer = $("#zoom-fermer");

    function fermerZoom() {
      if (dialogue.hidden) return;
      dialogue.hidden = true;
      document.documentElement.classList.remove("zoom-ouvert");
      ouvrir.focus({ preventScroll: true });
    }
    ouvrir.addEventListener("click", () => {
      dialogue.hidden = false;
      document.documentElement.classList.add("zoom-ouvert");
      $(".zoom__defilement", dialogue).scrollTo(0, 0);
      fermer.focus();
    });
    fermer.addEventListener("click", fermerZoom);
    document.addEventListener("keydown", (ev) => {
      if (dialogue.hidden) return;
      if (ev.key === "Escape") { ev.preventDefault(); fermerZoom(); }
      if (ev.key === "Tab") { ev.preventDefault(); fermer.focus(); }  // seul élément focalisable du dialogue
    });
  }

  /* =========================================================
     Mécanique commune des énigmes
     ========================================================= */
  function champsDe(n) { return $$(`#form-e${n} .champ`); }

  function valeurDe(n) { return champsDe(n).map((c) => c.value).join(""); }

  function afficherErreur(n, message) {
    const zone = $(`#form-e${n} .erreur`);
    zone.textContent = "";
    // petit délai pour que le lecteur d'écran relise le même message
    window.setTimeout(() => { zone.textContent = message; }, 30);
  }

  function effacerErreur(n) {
    $(`#form-e${n} .erreur`).textContent = "";
    champsDe(n).forEach((c) => { c.classList.remove("est-faux"); c.removeAttribute("aria-invalid"); });
  }

  function construireAides(n) {
    const aides = $(`#ecran-e${n} .aides`);

    const btnIndice = el("button", "lien", "Un indice ?");
    btnIndice.type = "button";
    btnIndice.setAttribute("aria-expanded", "false");
    btnIndice.setAttribute("aria-controls", `indice-e${n}`);
    const boite = el("p", "indice", ENIGMES[n].indice);
    boite.id = `indice-e${n}`;
    boite.hidden = true;
    btnIndice.addEventListener("click", () => {
      boite.hidden = !boite.hidden;
      btnIndice.setAttribute("aria-expanded", String(!boite.hidden));
    });

    const btnChat = el("button", "btn btn--secondaire", t("Je donne ma langue au chat", "On donne notre langue au chat"));
    btnChat.type = "button";
    btnChat.hidden = (etat.essais[n] || 0) < 3;
    btnChat.addEventListener("click", () => reussir(n, { revele: true }));

    aides.append(btnIndice, boite, btnChat);
  }

  function verifier(n) {
    if (etat.resolues[n]) return;
    const valeur = valeurDe(n);
    if (!normaliser(valeur)) {
      afficherErreur(n, t("Écris d'abord une réponse !", "Écrivez d'abord une réponse !"));
      champsDe(n)[0].focus();
      return;
    }
    if (normaliser(valeur) === normaliser(ENIGMES[n].reponse)) {
      effacerErreur(n);
      reussir(n, { revele: false });
      return;
    }
    // Mauvaise réponse
    etat.essais[n] = (etat.essais[n] || 0) + 1;
    sauver();
    champsDe(n).forEach((c) => {
      c.classList.add("est-faux");
      c.setAttribute("aria-invalid", "true");
      c.classList.remove("tremble");
      void c.offsetWidth;
      c.classList.add("tremble");
    });
    afficherErreur(n, t("Presque… essaie encore !", "Presque… essayez encore !"));
    if (etat.essais[n] >= 3) $(`#ecran-e${n} .btn--secondaire`).hidden = false;
  }

  function reussir(n, { revele }) {
    const suivant = n < 3 ? `e${n + 1}` : "etoiles";
    etat.resolues[n] = true;
    if (revele) etat.revelees[n] = true;
    etat.ecran = suivant;          // un rechargement pendant la célébration reprend à la suite
    sauver();
    mettreAJourProgression();

    // fige l'énigme pendant la célébration
    const ecran = $(`#ecran-e${n}`);
    if (revele) {
      if (n === 1) champsDe(1).forEach((c, i) => { c.value = ENIGMES[1].reponse[i]; });
      else champsDe(n)[0].value = ENIGMES[n].affichage;
    }
    $$("input, button", ecran).forEach((c) => { c.disabled = true; });

    const titre = revele ? "OUF !" : ENIGMES[n].onomatopee;
    const phrase = revele ? `La réponse était : ${ENIGMES[n].affichage}` : ENIGMES[n].phrase;
    annonce.textContent = revele ? `${phrase}.` : `Bravo ! ${phrase}`;
    // une réponse révélée reste affichée un peu plus longtemps, pour avoir le temps de la lire
    const duree = revele ? 2600 : 1500;
    celebrer(titre, phrase, duree);
    if (!revele) pluie("nature");
    else voile(duree);
    window.setTimeout(() => allerA(suivant), duree);
  }

  /* ---------- Effets : onomatopée + pluie ---------- */
  const EFFETS_SVG = {
    nature: [
      (c) => `<path d="M20 4C31 9 35 24 20 36C5 24 9 9 20 4Z" fill="${c}" stroke="#3B3346" stroke-width="2.5"/><path d="M20 10V32" stroke="#3B3346" stroke-width="2"/>`,
      (c) => `<path d="M20 4V36M6 12L34 28M6 28L34 12" stroke="#3B3346" stroke-width="7" stroke-linecap="round"/><path d="M20 4V36M6 12L34 28M6 28L34 12" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`,
    ],
    etoiles: [
      (c) => `<path d="M20 3L25 14.5L37 15L27.5 23L31 35.5L20 28.5L9 35.5L12.5 23L3 15L15 14.5Z" fill="${c}" stroke="#3B3346" stroke-width="2.5" stroke-linejoin="round"/>`,
    ],
  };
  const EFFETS_COULEURS = {
    nature: ["#A8DCC8", "#F6B5C0", "#FFF4C9", "#F7B58A", "#A9CFF0", "#FFFDF7"],
    etoiles: ["#FFF4C9", "#FFF4C9", "#FFFDF7", "#F7B58A"],
  };

  function celebrer(titre, phrase, duree) {
    const bloc = $("#celebration");
    const ono = $("#celebration-ono");
    ono.textContent = titre || "";
    ono.hidden = !titre;
    $("#celebration-phrase").textContent = phrase;
    bloc.style.setProperty("--duree-celebration", `${duree}ms`);
    bloc.hidden = false;
    bloc.style.animation = "none";
    void bloc.offsetWidth;
    bloc.style.animation = "";
    window.setTimeout(() => { bloc.hidden = true; }, duree);
  }

  function voile(duree) {
    const v = el("div", "voile-fondu");
    $("#effets").append(v);
    window.setTimeout(() => v.remove(), duree);
  }

  function pluie(sorte) {
    if (mouvementReduit.matches) { voile(1500); return; }
    const calque = $("#effets");
    const formes = EFFETS_SVG[sorte];
    const couleurs = EFFETS_COULEURS[sorte];
    const nombre = window.innerWidth < 600 ? 28 : 44;
    for (let i = 0; i < nombre; i++) {
      const svg = svgEl("0 0 40 40", "goutte-effet", formes[i % formes.length](couleurs[Math.floor(Math.random() * couleurs.length)]));
      const taille = (sorte === "etoiles" ? 12 : 18) + Math.random() * 20;
      svg.style.left = `${Math.random() * 100}%`;
      svg.style.width = svg.style.height = `${taille}px`;
      svg.style.setProperty("--d", `${1.1 + Math.random() * 0.4}s`);
      svg.style.setProperty("--delai", `${Math.random() * 0.25}s`);
      svg.style.setProperty("--dx", `${(Math.random() - 0.5) * 160}px`);
      svg.style.setProperty("--r", `${(Math.random() - 0.5) * 720}deg`);
      calque.append(svg);
    }
    window.setTimeout(() => calque.replaceChildren(), 2200);
  }

  /* =========================================================
     Champs : saisie, Entrée, clavier mobile
     ========================================================= */
  function brancherEnigme1() {
    const cases = champsDe(1);
    cases.forEach((c, i) => {
      c.addEventListener("input", () => {
        c.value = c.value.replace(/\D/g, "").slice(-1);
        effacerErreur(1);
        if (c.value && cases[i + 1]) cases[i + 1].focus();
      });
      c.addEventListener("keydown", (ev) => {
        if (ev.key === "Backspace" && !c.value && cases[i - 1]) {
          ev.preventDefault();
          cases[i - 1].value = "";
          cases[i - 1].focus();
        } else if (ev.key === "ArrowLeft" && cases[i - 1]) {
          cases[i - 1].focus();
        } else if (ev.key === "ArrowRight" && cases[i + 1]) {
          cases[i + 1].focus();
        }
      });
      c.addEventListener("paste", (ev) => {
        const chiffres = (ev.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "");
        if (!chiffres) return;
        ev.preventDefault();
        for (let k = 0; k < chiffres.length && cases[i + k]; k++) cases[i + k].value = chiffres[k];
        (cases[Math.min(i + chiffres.length, cases.length - 1)]).focus();
      });
      c.addEventListener("focus", () => c.select());
    });
  }

  function brancherFormulaires() {
    [1, 2, 3].forEach((n) => {
      $(`#form-e${n}`).addEventListener("submit", (ev) => {
        ev.preventDefault();
        verifier(n);
      });
      if (n !== 1) champsDe(n)[0].addEventListener("input", () => effacerErreur(n));
      construireAides(n);
    });
    brancherEnigme1();

    // Téléphone : garder le champ visible quand le clavier s'ouvre
    document.addEventListener("focusin", (ev) => {
      const cible = ev.target;
      if (focusAuto || !(cible instanceof HTMLInputElement) || window.innerWidth >= 600) return;
      window.setTimeout(() => {
        cible.scrollIntoView({ block: "center", behavior: mouvementReduit.matches ? "auto" : "smooth" });
      }, 300);
    });
  }

  /* =========================================================
     Démarrage
     ========================================================= */
  chargerImage();
  remplirTextes();
  construireCoffre();
  construireEtoiles();
  brancherFormulaires();
  brancherZoom();

  $("#btn-oui").addEventListener("click", () => repondre("oui"));
  $("#btn-non").addEventListener("click", () => repondre("non"));
  $("#btn-finalement").addEventListener("click", () => repondre("oui"));
  $("#btn-recommencer").addEventListener("click", () => {
    effacer();
    window.location.replace(window.location.pathname + window.location.search);
  });

  // Un invité qui a dit non retrouve l'écran « Non » ; sinon il reprend là où il en était
  allerA(etat.reponse === "non" ? "non" : etat.ecran, { focus: false });
})();
