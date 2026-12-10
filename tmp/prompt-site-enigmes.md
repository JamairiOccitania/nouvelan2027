# Prompt pour Claude Code : site « Prépare ta nuit 2026 → 2027 »

Copie tout ce qui suit dans Claude Code.

---

Crée un petit site web statique pour une soirée du Nouvel An entre amis : un **mini escape game en 3 énigmes, précédé d'une réponse oui/non au réveillon**, dans un style **BD pastel en forêt**. Le site doit être **entièrement responsive** : il est pensé d'abord pour le téléphone (les invités scannent un QR code), mais il doit aussi bien s'afficher sur tablette et sur ordinateur.

Contraintes techniques :
- Pas de framework ni de backend : `index.html`, `style.css` et `script.js`, plus un dossier `img/`. Le site sera hébergé sur **GitHub Pages** (site statique servi depuis la branche `main`, à la racine) : tous les chemins doivent être relatifs (`img/accueil.jpg`, pas `/img/accueil.jpg`), car le site sera servi sous `https://<compte>.github.io/<depot>/`.
- Une seule image : `img/accueil.jpg` (fournie, 262 Ko), réutilisée sur tous les écrans avec des cadrages différents. Les icônes et petits décors sont en **SVG inline**. Si l'image est absente, affiche un fond lavande avec un message discret plutôt qu'une erreur.
- Polices Google Fonts : **Bangers** pour les titres, bulles et onomatopées, **Comic Neue** en gras (700) pour le texte.

## 1. Les invités et leur lien personnel

Chaque invité (ou couple) a son propre lien, et donc son propre QR code : `https://monsite/?c=gilles`.

Mets tout le contenu modifiable dans un objet de configuration, en haut de `script.js` :

```js
const CONFIG = {
  rendezVous: { date: "jeudi 31 décembre", heure: "[HEURE]", lieu: "[LIEU]" },
  formspree: "[ADRESSE FORMSPREE]",
  invites: {
    // motCode : un mot court (3 à 7 lettres) à déchiffrer dans le coffre
    // aApporter : la liste affichée sur l'écran final, une ligne par élément (1 à 5 lignes)
    "gilles":            { noms: "Gilles",               vous: false, motCode: "[MOT]", aApporter: ["[LIGNE 1]", "[LIGNE 2]"] },
    "muriel":            { noms: "Muriel",               vous: false, motCode: "[MOT]", aApporter: ["[LIGNE 1]", "[LIGNE 2]"] },
    "marco":             { noms: "Marco",                vous: false, motCode: "[MOT]", aApporter: ["[LIGNE 1]", "[LIGNE 2]"] },
    "sandrine-stephane": { noms: "Sandrine et Stéphane", vous: true,  motCode: "[MOT]", aApporter: ["[LIGNE 1]", "[LIGNE 2]"] },
    "elsa-emma":         { noms: "Elsa et Emma",         vous: true,  motCode: "[MOT]", aApporter: ["[LIGNE 1]", "[LIGNE 2]"] },
  },
};
```

Exemple : `motCode: "PAIN"`, `aApporter: ["2 baguettes de pain", "1 beau plateau de fromages", "Ta plus belle bonne humeur"]`. Affiche un avertissement dans la console si un `motCode` fait plus de 7 lettres.

- Lis le paramètre `c` avec `URLSearchParams`. Insère toujours les noms et les textes avec `textContent`, jamais avec `innerHTML`.
- `vous: false` : le site tutoie (« Bienvenue Gilles », « ta mission »). `vous: true` : il vouvoie (« Bienvenue Sandrine et Stéphane », « votre mission »). Tous les textes ont leurs deux versions.
- Code absent ou inconnu : mode générique, « Bienvenue ! », avec le mot codé « JOIE » et la liste `["Ta bonne humeur"]`.

## 2. L'histoire et les écrans

Toute l'aventure se passe dans **la même illustration** : `img/accueil.jpg`, une guinguette dans la forêt enneigée, la nuit (1152 × 864 px, format 4:3). On y voit un poêle à bois au centre, des lampions, des gens et des animaux qui dansent, un ours derrière un bar en bois, des hiboux dans les sapins, des hérissons et des écureuils. Chaque énigme en montre **une partie zoomée** : utilise un `<div>` en `aspect-ratio: 4 / 3` avec `background-image`, avec `background-size` et `background-position` calculés pour chaque cadrage. Les valeurs sont dans le tableau ci-dessous, en pixels de l'image d'origine.

| Écran | Zone de l'image (x, y, largeur, hauteur) | `background-size` | `background-position` |
|---|---|---|---|
| Accueil et énigme 1 | image entière | `100% auto` | `0 0` |
| Énigme 2 (le bar) | 752, 300, 400, 300 | `288% auto` | `100% 53.2%` |
| Énigme 3 et écran « non » (le poêle) | 400, 360, 400, 300 | `288% auto` | `53.2% 63.8%` |
| Les étoiles (le ciel) | 380, 0, 400, 300 | `288% auto` | `50.5% 0%` |

Chaque cadrage est dans une case de BD : bordure encre de 4 px et ombre décalée.

Écrans dans l'ordre : Accueil, (Non), Énigme 1, Énigme 2, Énigme 3, Étoiles, Final. Un seul écran est visible à la fois, avec une transition douce entre eux.

**Accueil**
- Un cartouche « Jeudi 31 décembre », le titre « Prépare ta nuit » et le sous-titre « 2026 → 2027 ».
- **En dehors de l'image**, juste au-dessus d'elle : un titre « Bienvenue Gilles ! » en Bangers 36 px, en papier avec un contour encre.
- L'illustration entière, dans une case de BD, sans rien par-dessus. Texte alternatif : « Une guinguette dans la forêt enneigée : des gens et des animaux dansent autour d'un poêle à bois, sous une guirlande de lampions ».
- Une case avec la question « Tu seras des nôtres pour le réveillon ? » (en vouvoiement : « Vous serez des nôtres pour le réveillon ? ») et deux boutons côte à côte : **Oui !** (rose) et **Non** (papier).
- **Oui** : enregistre la réponse (voir la partie 8), puis passe à l'énigme 1.
- **Non** : enregistre la réponse, puis affiche l'écran « Non ».

**Écran « Non »**
- Le même en-tête de titre, puis le cadrage du poêle, légèrement désaturé (`filter: saturate(.6)`).
- Une case : « Oh non… » en Bangers framboise, puis « C'est dommage, Gilles, tu rates un réveillon mémorable ! » (en vouvoiement : « vous ratez »).
- En dessous : « Tu as changé d'avis ? » et un bouton « Finalement, je viens ! », qui enregistre « oui » et lance l'énigme 1.
- Si l'invité revient plus tard sur le site après avoir dit non, il retrouve cet écran.

**En-tête des énigmes** : « Prépare ta nuit » à gauche, un badge « Énigme 1 / 3 » à droite, puis une barre de progression en 3 segments, qui se remplissent en menthe.

**Énigme 1 : le cadenas de la piste** (observation, la même pour tout le monde)
- Le texte : « Avant minuit, trois énigmes t'attendent. Ouvre l'œil : compte les hiboux, les hérissons et les écureuils de la guinguette. »
- L'illustration entière, avec une petite pastille « Touche pour zoomer » en bas à droite. Un appui ouvre l'image en plein écran, sur fond encre à 90 %, zoomable avec deux doigts (`touch-action: pinch-zoom`) et fermable avec un bouton « Fermer » ou la touche Échap.
- Trois grandes cases d'un chiffre (`inputmode="numeric"`), étiquetées Hiboux, Hérissons et Écureuils. Le curseur passe tout seul à la case suivante.
- Solution : **5-4-3**. Il y a 5 hiboux (3 dans le sapin de gauche, 2 dans celui de droite), 4 hérissons sur la piste et 3 écureuils (un sur le poteau, un en bas à gauche, un sur la bûche près du bar).
- Indice : « Regarde bien en haut des sapins… et tout en bas de la piste. »
- Bonne réponse : « CLIC ! Le cadenas s'ouvre ! », puis passage automatique à l'énigme 2.

**Énigme 2 : l'ardoise du bar** (message à l'envers, la même pour tout le monde)
- Le cadrage du bar et de l'ours. Par-dessus, en haut à gauche, une **ardoise** légèrement penchée : fond `#34313C`, cadre en bois `#B89C84` de 5 px, la mention « Message du jour » en petit, puis **PMAC ED UEF** en Bangers blanc, façon craie.
- Le texte : « L'ours a laissé un message sur son ardoise… mais il écrit comme dans un miroir. »
- Solution : **FEU DE CAMP**. Indice : « Commence par la dernière lettre… »
- Bonne réponse : « AH AH ! Direction le poêle ! », puis passage automatique à l'énigme 3.

**Énigme 3 : le coffre près du poêle** (personnalisée)
- Le cadrage du poêle. Par-dessus, en bas au centre, une plaque papier sur laquelle le `motCode` de l'invité est écrit en **symboles de la nature**, une tuile de 46 px par lettre.
- « L'alphabet de la forêt » : 26 symboles, faits de 13 formes simples (feuille, gland, flocon, étoile, lune, champignon, sapin, cœur, pomme de pin, goutte, nuage, fleur, plume) en 2 couleurs pastel. La correspondance avec les lettres est fixe.
- La légende, dans une case beurre sous l'image, affiche seulement les lettres présentes dans le mot de l'invité, plus 3 lettres leurres, mélangées. Tout est généré automatiquement à partir de `motCode`, sans tenir compte des accents ni des majuscules.
- La réponse attendue est le `motCode`. Indice : « La première lettre est X et le mot fait N lettres. »
- Bonne réponse : passage automatique à l'écran des étoiles.

**Les étoiles**
- Une barre de progression pleine, l'onomatopée « CRAC ! » et le titre « Le coffre est ouvert ! ».
- Le texte : « Dernière étape : fais un vœu et touche une étoile pour découvrir ta mission. »
- Le cadrage du ciel, avec **5 étoiles cliquables** posées dessus, en jaune beurre avec un halo. Ce sont de vrais `<button>` de 48 px minimum, avec `aria-label="Étoile 1"`, etc. Elles scintillent doucement, chacune à un rythme différent.
- Sous l'image : « N'importe laquelle… elles connaissent toutes ton secret. »
- **N'importe quelle étoile** fait la même chose : elle grossit, une pluie de petites étoiles tombe, puis l'écran final s'affiche.

**Final**
- « TADAM ! », puis le titre « Bravo Gilles ! ».
- Une case « Ta mission pour le 31 », avec le titre « Tu apportes : » (ou « Vous apportez : ») en Bangers framboise, puis **une liste à puces**, une ligne par élément de `aApporter`. Chaque ligne commence par une pastille menthe cochée et utilise Comic Neue 700 en 21–22 px, interligne 1,3, alignée à gauche, avec un trait pointillé lavande clair entre les lignes. Les lignes longues passent à la ligne proprement, sans être coupées ni rétrécies. Liste en `<ul>` pour l'accessibilité.
- Une case menthe : « Rendez-vous jeudi 31 décembre à [HEURE], chez [LIEU]. On compte sur toi pour le décompte ! »
- Un lien discret « Recommencer l'aventure ».

## 3. Règles du jeu

- Les réponses ne tiennent compte ni des majuscules, ni des accents, ni des espaces, ni des tirets.
- La touche Entrée sert à valider.
- **Mauvaise réponse** : le champ tremble pendant 0,4 s, sa bordure passe en framboise et le message « Presque… essaie encore ! » s'affiche, avec `role="alert"`.
- **Indice** : le bouton « Un indice ? » ouvre une boîte jaune beurre à bord pointillé.
- **Après 3 essais ratés**, un bouton « Je donne ma langue au chat » révèle la réponse, puis on passe à la suite.
- **Bonne réponse** : l'onomatopée et sa petite phrase apparaissent en grand par-dessus l'énigme, avec une pluie de feuilles et de flocons pastel pendant environ 1,5 s. Puis on **passe automatiquement** à l'énigme suivante (ou à l'écran final) avec une transition douce, sans bouton à cliquer. Le focus va directement au champ de réponse de l'écran suivant.
- La progression et la réponse oui/non sont sauvegardées dans `localStorage`, séparément pour chaque code invité, avec les accès entourés d'un try/catch. Un invité qui revient reprend là où il en était.
- Si le téléphone demande moins de mouvement (`prefers-reduced-motion`), les animations sont désactivées et la pluie remplacée par un simple fondu.

## 4. Design : BD pastel

**Couleurs** (variables CSS) :

| Nom | Code | Usage |
|---|---|---|
| `--encre` | `#3B3346` | texte, contours, ombres |
| `--papier` | `#FFFDF7` | cases, cartes |
| `--lavande` | `#A9A3D4` | fond du site |
| `--menthe` | `#A8DCC8` | réussite, progression |
| `--rose` | `#F6B5C0` | bouton principal |
| `--framboise` | `#B8506A` | accent, erreur |
| `--beurre` | `#FFF4C9` | cartouches, indices |
| `--peche` | `#F7B58A` | détails |
| `--ciel` | `#A9CFF0` | détails |

**Fond du site** : lavande avec un motif de petits points blancs, fait en CSS : `radial-gradient(rgba(255,255,255,.28) 1.6px, transparent 2px)`, taille 10 px.

**Typographie**
- Titre principal : Bangers 54 px (ou `clamp(40px, 10vw, 72px)`), en couleur papier avec un contour encre en `text-shadow`.
- Titre d'énigme : Bangers 34 px.
- Boutons : Bangers 24 px.
- Texte : Comic Neue 700, 17–18 px, interligne 1,45, jamais moins de 15 px.
- Petites étiquettes : 14 px en capitales.

**Composants**
- **Case de BD** (toutes les cartes) : fond papier, bordure de 4 px encre, coins de 6 px, ombre `5px 5px 0` encre.
- **Bouton principal** : fond rose, bordure de 3 px, coins de 12 px, ombre `4px 4px 0`, hauteur minimale de 52 px, pleine largeur sur téléphone. Au survol et au focus, il monte de 2 px ; quand on appuie, l'ombre disparaît.
- **Lien secondaire** (indice, recommencer) : texte souligné, zone cliquable d'au moins 44 px de haut.
- **Champ de réponse** : fond blanc, bordure de 3 px encre (framboise en cas d'erreur), coins de 10 px, hauteur de 52 px, texte de 20 px, toujours avec un vrai `<label>`.
- **Cartouche** : fond beurre, bordure de 3 px, texte en capitales.
- **Bulle** : blanche, bordure de 3 px, forme ovale, texte en Bangers.
- **Onomatopée** : Bangers 48–60 px, jaune beurre avec un contour encre épais, penchée à −8°.
- **Badge** : pastille encre avec un texte beurre.

## 5. Responsive

Utilise des tailles en `rem` ou `clamp()` et du flex/grid, sans largeur fixe en pixels pour la mise en page.

- **Téléphone (moins de 600 px)** : une colonne, marges de 20 px, boutons pleine largeur. Quand le clavier est ouvert, le champ de réponse doit rester visible : utilise `scrollIntoView` au focus et des unités `dvh`.
- **Tablette (600 à 1023 px)** : une colonne centrée de 560 px maximum, posée sur le fond lavande à points. Titres un peu plus grands.
- **Ordinateur (1024 px et plus)** : deux colonnes dans une zone de 1100 px maximum, l'illustration de l'énigme à gauche, la question, le champ et les boutons à droite. L'accueil et le final restent centrés sur une colonne.
- Les cadrages de l'image et les SVG s'adaptent à la largeur (`width: 100%`, `aspect-ratio: 4 / 3`). Sur ordinateur, l'image peut aller jusqu'à 560 px de large. Les étoiles et l'ardoise sont positionnées en pourcentage, pour rester au même endroit sur l'image quelle que soit la taille.
- Le message de l'énigme 2 et les tuiles de l'énigme 3 passent à la ligne proprement, sans défilement horizontal.
- Teste à 360, 390, 768, 1024 et 1440 px de large.

## 6. Accessibilité

- `lang="fr"`, de vrais `<button>` et `<label>`, un focus visible (contour framboise de 3 px).
- Contraste suffisant partout : le texte est toujours en encre sur les fonds clairs.
- Les SVG décoratifs ont `aria-hidden="true"`. Les scènes d'énigme ont `role="img"` et une `aria-label` qui ne donne pas la réponse.
- La barre de progression utilise `role="progressbar"` avec `aria-valuenow`.

## 7. Les réponses oui/non

Je veux savoir qui vient. GitHub Pages ne sait pas recevoir de formulaire, donc utilise **Formspree** (offre gratuite) : mets l'adresse du formulaire dans `CONFIG.formspree` (par exemple `"https://formspree.io/f/XXXXXXX"`). À chaque clic sur Oui, Non ou « Finalement, je viens ! », envoie en `fetch` POST, en JSON (`Accept: application/json`), les champs `invite` (le code), `noms` et `reponse` (oui/non). Formspree m'envoie chaque réponse par e-mail. Si `CONFIG.formspree` est vide ou si l'envoi échoue, le jeu continue normalement, sans message d'erreur.

## 8. Les QR codes

Ajoute un script `generer-qr.html` (ou un script Node) qui lit la liste `CONFIG.invites`. À partir de l'adresse du site, il produit une image PNG de QR code par invité, de 600 × 600 px, sur fond blanc avec une marge : `qr-gilles.png`, `qr-muriel.png`, etc.

## 9. Mise en ligne

Le dépôt Git est déjà initialisé et relié à GitHub. Pour finir, fais un commit et pousse le site sur la branche `main`, puis explique-moi simplement comment activer GitHub Pages (Settings › Pages › Deploy from a branch › `main` / root), comment créer mon formulaire Formspree et où coller son adresse, et comment générer les QR codes avec l'adresse finale du site.
