# La mécanique des éclipses 🌒

Site web pédagogique et interactif, pensé pour expliquer aux enfants :

- comment la **Terre tourne sur elle-même** (le jour et la nuit, avec l'Espagne à suivre — point
  blanc calé sur l'heure solaire de Madrid) ;
- comment la **Lune tourne autour de la Terre et sur elle-même** (elle montre toujours la même face) ;
- comment la **Terre tourne autour du Soleil** (l'année) ;
- les **plans et inclinaisons des orbites** (l'orbite lunaire est penchée de 5,1° sur l'écliptique) ;
- et surtout **les deux conditions pour qu'une éclipse se produise** : un alignement (syzygie)
  *et* une Lune près d'un nœud de son orbite.

![Capture d'écran du simulateur](docs/screenshot.png)

## Fonctionnalités

- **Vue de dessus** : Soleil, Terre (jour/nuit + rotation), Lune (face visible marquée en rouge),
  ligne des nœuds, ombres, saisons d'éclipses.
- **Vue par la tranche** : l'inclinaison de l'orbite lunaire, l'ombre de la Terre, la zone où une
  éclipse de Soleil est possible. Inclinaison exagérée ×4 (bascule vers l'échelle réelle).
- **Vue 3D orbitable** (moteur de projection maison, toujours zéro dépendance) : les deux plans
  (écliptique + orbite lunaire inclinée) et leur intersection à la ligne des nœuds, l'axe de la
  Terre à 23,4°, sphères éclairées par le Soleil sous n'importe quel angle, rotations propres
  visibles (point Espagne, face lunaire). Cartouche en direct : date, phase, conditions d'éclipse ;
  axe des syzygies qui s'allume quand elles sont réunies. Glisser pour tourner, molette/pincement
  pour zoomer, double-clic pour recentrer. **Mode plein écran** (bouton ⛶, repli CSS sur iOS) avec
  barre de contrôles superposée : lecture/pause, vitesse, curseur passé ⟷ futur, sauts d'éclipse.
- **Phase de la Lune** telle que vue depuis la Terre, avec nom et % éclairé.
- **Vitesse réglable** (de ~1 h/s à 120 j/s) — les périodes relatives sont physiquement exactes.
- **Curseur « à la main »** pour avancer/reculer le temps en tirant.
- Boutons **« Éclipse de Soleil »** et **« Éclipse de Lune »** : sautent à la prochaine configuration
  d'éclipse (calcul exact sur le modèle), avec pause et bannière explicative.
- Panneau de **conditions en direct** (alignement ✓/✗, proximité du nœud ✓/✗) et **journal des éclipses**
  rencontrées (type totale/annulaire/partielle/pénombrale + latitude β).
- Sections d'explications illustrées (ombre/pénombre, Lune rousse, saros…).

## Lancer en local

Aucune dépendance, aucun build. Il faut juste un petit serveur statique
(les modules ES ne se chargent pas depuis `file://`) :

```bash
python3 -m http.server 8000
# ou : npx serve
```

puis ouvrir <http://localhost:8000>.

> `vercel.json` (`deploymentEnabled: false`) : tant que ce projet vit sur une branche du repo
> `adaptive-training-app` (connecté à Vercel pour l'app Next.js), ce fichier empêche Vercel de
> tenter — et rater — un déploiement de prévisualisation à chaque push. À supprimer une fois le
> projet migré dans son propre repo.

## Déployer sur GitHub Pages

Le workflow `.github/workflows/deploy-pages.yml` publie le site à chaque push sur `main`.
Dans les réglages du repo : **Settings → Pages → Source : « GitHub Actions »**
(le workflow tente aussi de l'activer automatiquement au premier run).

## Le modèle astronomique

Tout est dans [`js/model.js`](js/model.js) :

- Éléments moyens à J2000 (d'après J. Meeus, *Astronomical Algorithms*) : longitudes moyennes du
  Soleil et de la Lune, nœud ascendant (rétrograde, période 18,6 ans), anomalies moyennes pour les
  distances Terre–Lune et Terre–Soleil, rotation sidérale de la Terre.
- **Longitudes vraies** = moyennes + corrections périodiques principales (Meeus ch. 25 et 47) :
  équation du centre (±6,3°), évection, variation pour la Lune ; équation du centre (±1,9°) pour le
  Soleil. C'est ce qui fait tomber les syzygies — donc les éclipses — le bon jour.
- Latitude écliptique de la Lune : `β = asin(sin 5,145° · sin(λ_vraie − Ω))`.
- Syzygies : candidats analytiques en mouvement moyen, raffinés par itération de Newton sur
  l'élongation vraie (convergence en 4-5 tours, erreur < 1 min). Éclipse quand `|β|` à la syzygie
  exacte passe sous les limites écliptiques moyennes ; le type totale/annulaire se départage avec
  les tailles apparentes (distances elliptiques au 1ᵉʳ ordre).
- Les périodes émergent du modèle au lieu d'être codées en dur : mois synodique 29,53 j,
  draconitique 27,21 j, saisons d'éclipses tous les 173,3 j, cycle nodal 18,6 ans.

**Limites assumées** : les dates d'éclipses tombent le bon jour (heure à quelques dizaines de
minutes près des éphémérides), mais la visibilité locale (où l'éclipse se voit sur Terre, largeur
du couloir de totalité) est hors modèle. C'est un outil pour comprendre, pas un guide d'observation.

## Structure

```
index.html          page unique (simulateur + explications)
css/style.css       thème sombre, responsive
js/model.js         modèle astronomique (pur, testable sans navigateur)
js/views.js         rendus canvas 2D (vue de dessus, tranche, phase)
js/view3d.js        vue 3D orbitable (projection perspective maison)
js/main.js          boucle d'animation + contrôles
```
