# ARTIN BERRY — La Rotonde

La galerie réunit douze affiches, huit estampes numériques et trois sculptures. Le hall donne sur le jardin. La rotonde relie les salles Terracotta, Bleu nuit et Ocre. Les deux salles d’angle, Sauge et Rose, permettent de parcourir chaque aile en boucle.

![La rotonde et le bronze Envol sous la verrière](public/visite/rot.webp)

L’accueil présente les sept espaces en plein écran à partir de captures de la visite. Les flèches et les vignettes permettent de choisir la salle de départ. Sur téléphone, balayez la vue vers la gauche ou la droite. **Entrer en 3D** ouvre le lieu choisi. En portrait, la visite de Terracotta, Bleu nuit et Ocre commence face à une affiche et à son cartel. **Voir les œuvres** donne accès à la recherche, aux filtres, aux fiches, au zoom et au panier sans lancer WebGL.

## Installation et vérification

Utiliser Node.js 22 ou plus récent. Depuis la racine du dépôt, exécuter les commandes suivantes.

```bash
cd artin-berry-gallery
npm ci
npm run dev
```

Le serveur de développement écoute par défaut sur http://localhost:5173. Pour vérifier le projet et servir le résultat de production, utiliser un autre terminal dans le même dossier.

```bash
npm test
npx tsc --noEmit
npm run build
npm run preview
```

Le test vérifie les fichiers référencés, les points de départ, la disposition des 20 œuvres, les trajectoires entre les sept espaces à quatre cadences et la réaction de la résolution adaptative. La prévisualisation sert `dist/` sur http://localhost:4173. Le site utilise des chemins relatifs et fonctionne dans un sous-dossier.

## Visiter

| Action | Ordinateur | Téléphone et tablette |
| --- | --- | --- |
| Regarder | Cliquer-glisser ou flèches gauche et droite | Glisser un doigt ou utiliser la manette droite |
| Marcher | Cliquer au sol, ZQSD ou WASD, flèches haut et bas, molette, Maj pour accélérer | Toucher le sol ou utiliser la manette gauche |
| Choisir une salle | Ouvrir le plan ou cliquer sur le nom de la salle | Toucher le plan ou le nom de la salle |
| Consulter une œuvre | Cliquer sur le cadre, sur sa légende ou utiliser Entrée à proximité | Toucher le cadre ou sa légende |
| Agrandir | Cliquer sur l’image de la fiche, utiliser la molette ou les boutons | Toucher l’image de la fiche puis pincer ou toucher pour zoomer |
| Fermer | Échap ou bouton × | Bouton × |

Les trois parcours se lancent depuis l’accueil ou le plan. Les flèches changent d’étape et le nom de l’étape recentre la caméra. Le visiteur peut reprendre la main, quitter le parcours ou choisir le déplacement instantané sur le plan. Les préférences système de réduction des animations sont respectées.

Sur un navigateur compatible WebXR en contexte sécurisé, le bouton casque ouvre une visite immersive à la demande. La gâchette passe à la salle suivante. La poignée permet de revenir en arrière sur les manettes qui la prennent en charge. Le menu du casque termine la session. Les fiches, le panier et le plan s’utilisent à l’écran. La visite en casque reste à valider sur matériel physique.

## Espace professionnel

L’entrée **Espace pro** ouvre `?atelier`. Chaque professionnel peut composer son exposition, choisir les emplacements et les cadres, renseigner les descriptions et les prix, mettre en réserve, réexposer et retirer des œuvres. L’application montre le brouillon avec `?apercu` et une publication avec `?galerie=UUID`. Les galeries ont des paniers séparés. Le paiement en ligne n’est pas raccordé.

Sans configuration, la démonstration utilise IndexedDB et reste accessible à toute personne qui utilise ce profil de navigateur. Les comptes privés et la publication en ligne nécessitent un projet Supabase configuré. Le [guide de l’atelier](docs/espace-professionnel.md) décrit les droits, la création des comptes, la configuration et les essais à effectuer. Le schéma initial se trouve dans [atelier.sql](docs/atelier.sql).

## Chargement et fluidité

- La construction produit un accueil HTML avec `scripts/prerender.mjs`. Le navigateur demande immédiatement la vue adaptée à l’écran et React reprend la main dès son arrivée. Les entrées `?atelier`, `?apercu` et `?galerie` ignorent la vue publique. L’accueil ne crée aucun contexte WebGL. Les vignettes des parcours et du catalogue se chargent à l’approche du défilement. Le code de l’atelier, le moteur 3D et les effets avancés sont des modules distincts.
- Au clic, les deux textures du bâtiment et jusqu’à deux aperçus de la salle choisie sont demandés en parallèle du moteur. Sur téléphone, le chêne utilise une texture WebP de 640 × 640 px. Les masques du logo sont chargés à l’approche du hall. Le chargement peut être annulé, et la première image 3D remplace immédiatement la vue d’attente.
- Les œuvres visibles ont la priorité. Deux aperçus peuvent être en cours de chargement à la fois. Au-delà de huit aperçus sur tactile ou quatorze sur ordinateur, la file libère les textures hors champ. Les cartels sont dessinés à leur première apparition. Les douze affiches utilisent des aperçus WebP de 384 × 576 px maximum. Les huit estampes sont des SVG. Le moteur ne charge qu’une seule texture détaillée à la fois, après un bref arrêt du regard ou l’ouverture d’une fiche. Sur écran tactile, tant que la fiche reste fermée et que le tableau est assez petit à l’écran, le moteur conserve l’aperçu. Seule la visionneuse sur ordinateur demande les fichiers originaux.
- Le rendu à l’écran se fait à la demande. Une caméra immobile, après chargement et animations, ne redessine plus la scène. Un onglet masqué met le rendu à l’écran en pause. Le casque suit les images de sa session.
- Sur écran tactile, le rendu léger limite la densité à 1 et la surface à 760 000 pixels, sans anticrénelage multisample ni post-traitement. La définition peut encore baisser de 20 % par axe pendant une visite lente. Sur ordinateur, les effets de qualité Haute se chargent à la demande dans le menu Œuvres.
- Le bâtiment utilise des géométries regroupées par matière et des ombres précalculées. Les murs entièrement opaques masquent les cadres et cartels hors de vue. Les reflets du bronze et l’éclairage ambiant sont précalculés. Après une modification de la lumière ou du format CubeUV, suivre les instructions de `scripts/prepare-lighting.js`. La lumière et les reflets n’utilisent pas de lancer de rayons.
- Une perte de contexte graphique renvoie au catalogue sans relance automatique. Ces précautions ne permettent pas d’établir la cause d’un redémarrage système, ni de garantir la compatibilité de la 3D avec chaque téléphone.

Pour mesurer le rendu, ouvrir `?debug`, entrer en 3D puis exécuter `window.__ab.stats()` dans la console. À position fixe, comparer le compteur `frames` après stabilisation puis trois secondes plus tard. Le compteur doit repartir au mouvement. Les champs `calls`, `triangles`, `textures`, `width`, `height` et `dpr` aident à comparer les appareils. La cadence est échantillonnée en mouvement uniquement.

## Contenu et maintenance

- `src/data/artworks.json` définit la collection principale. Chaque entrée indique la salle, le mur, la position le long du mur, la hauteur du centre et les dimensions affichées en mètres. Conserver le rapport de l’image. Le prix facultatif est exprimé en euros. Les huit estampes des salles Sauge et Rose sont hors commerce.
- `src/scene/layout.ts` définit les murs et les obstacles. Les 20 positions du JSON servent aussi d’emplacements dans l’atelier. Leur ordre détermine les numéros enregistrés. Une modification de cet ordre demande une migration des accrochages déjà publiés.
- `public/artworks/full/` conserve les originaux, `tex/` les textures détaillées, `preview/` les aperçus et `editions/` les estampes. La commande `python3 scripts/prepare_previews.py` utilise Pillow avec WebP pour régénérer les aperçus à partir de `tex/` sans toucher aux originaux ni au logo.
- `src/visit.ts` définit les destinations et parcours. `nav.ts` et `cameraPath.ts` calculent les trajets. `Player.tsx` assure les déplacements et le cadrage. Les vues de `public/visite/` sont des captures de la scène, à renouveler après une modification du bâtiment. La bande de vignettes `index.webp` suit l’ordre des sept salles de `placeIds`.
- Les textures de sol et de chêne proviennent de [Poly Haven](https://polyhaven.com) sous licence CC0. Les polices Cormorant Garamond et Jost sont distribuées sous licence SIL Open Font.

## GitHub Pages

Le workflow `.github/workflows/deploy-pages.yml` publie le site après une mise à jour de `main`. Pour valider une livraison, vérifier que l’exécution **Publier la galerie (GitHub Pages)** correspond au commit fusionné et que les étapes de construction et de déploiement ont réussi.

[Ouvrir la galerie publiée](https://escale-digitale-solutions.github.io/Pr-pa-wass/)
