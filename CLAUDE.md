# La mécanique des éclipses — contexte projet

Site statique pédagogique (public : enfants, guidés par un parent) qui montre les rotations de la
Terre et de la Lune et les conditions d'une éclipse. Français uniquement.

## Contraintes

- **Zéro dépendance, zéro build** : HTML + CSS + JS vanilla (modules ES), canvas 2D. Ça doit rester
  ouvrable avec `python3 -m http.server` et déployable tel quel sur GitHub Pages.
- **Honnêteté physique** : les durées relatives (jour, mois sidéral/synodique/draconitique, année,
  saisons d'éclipses, cycle nodal 18,6 ans) émergent des éléments moyens J2000 dans `js/model.js` —
  ne jamais les hardcoder ailleurs. Les longitudes vraies incluent les corrections périodiques
  principales (équation du centre, évection, variation — Meeus ch. 25/47), ce qui met les éclipses
  au bon jour : ne pas retirer ces termes, et vérifier toute modification du modèle contre une liste
  d'éclipses réelles (cf. README). Les échelles de tailles/distances sont exagérées et doivent
  rester signalées comme telles dans l'UI.
- `js/model.js` est pur (aucun accès DOM) et doit le rester : il se teste sous Node avec
  `node --input-type=module -e "import('./js/model.js').then(...)"`.
- Toute nouvelle constante « physique » va dans `model.js` avec sa source en commentaire
  (référence : J. Meeus, *Astronomical Algorithms*).

## Structure

- `index.html` — page unique : simulateur + sections d'explications (+ figures SVG inline)
- `css/style.css` — thème sombre, responsive, aucune lib
- `js/model.js` — astronomie (éléments moyens + corrections, syzygies, classification des éclipses)
- `js/views.js` — rendus canvas 2D (vue de dessus, vue par la tranche, phase)
- `js/view3d.js` — vue 3D orbitable : projection perspective maison, tri peintre, sphères
  éclairées façon « phase généralisée » — pas de lib 3D, c'est voulu
- `js/main.js` — boucle rAF + contrôles

## Conventions

- Textes UI et commentaires en français (apostrophe typographique « ’ » dans les chaînes UI).
- Commits conventionnels (`feat:`, `fix:`, `docs:`…).
