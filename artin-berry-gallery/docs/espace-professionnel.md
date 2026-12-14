# L’atelier des professionnels

L’atelier est accessible depuis le lien **Espace professionnel** de la galerie et à l’adresse `?atelier`. Chaque compte dispose d’une galerie avec son propre lien public. Le site principal et ses vingt œuvres restent indépendants des accrochages des professionnels.

## Essayer l’atelier

Sans configuration distante, `?atelier` présente une démonstration **sur ce navigateur uniquement**. Le bandeau d’accueil indique que les essais restent accessibles aux autres personnes qui utilisent le même profil du navigateur. Les brouillons et copies réduites sont stockés dans IndexedDB. Une navigation privée, la suppression des données du site ou une limite de stockage peuvent entraîner leur perte. Il n’y a ni inscription, ni accès privé, ni publication en mode démonstration.

1. Renommer la galerie, puis choisir **Ajouter une œuvre**.
2. Choisir un JPEG ou PNG de 10 Mo et 16 mégapixels maximum. L’exemple avec *Senecio* est disponible en démonstration. Deux copies JPEG mesurant au plus 384 et 1 024 pixels sur leur côté le plus long sont générées sur l’appareil. Le fichier source reste à son emplacement d’origine.
3. Indiquer un titre, les informations de l’artiste, une description, les dimensions et, si souhaité, un prix en euros. Un prix vide désigne une œuvre hors commerce. Le prix zéro indique une œuvre gratuite.
4. Choisir la finition du cadre et une place libre dans la liste ou sur le plan interactif des cinq salles. Le cadre conserve le rapport d’aspect de l’image dans la surface allouée. Une collection accepte jusqu’à 60 œuvres, dont 20 exposées en même temps.
5. Ouvrir **Aperçu de la visite**. L’adresse `?apercu` relit le dernier brouillon enregistré. Les fiches, le panier et la visite 3D utilisent cet accrochage.
6. **Mettre en réserve** libère une place sans effacer l’œuvre. Dans la réserve, **Exposer** l’affecte à la première place libre. **Modifier** permet de choisir la place. **Supprimer** retire définitivement une œuvre du brouillon après confirmation.

## Activer les comptes et la publication

L’interface fonctionne sur un hébergement statique. La configuration privée requiert Supabase Auth, sa base PostgreSQL et un bucket privé. Utiliser un projet dédié, sans politique Storage préexistante qui autoriserait la lecture de tous les fichiers. Le fichier SQL ci-dessous est une installation initiale à exécuter une seule fois.

1. Depuis le SQL Editor de Supabase, exécuter [atelier.sql](atelier.sql). Il crée les tables, les contrôles d’accès par ligne et le bucket privé `atelier`.
2. Dans Authentication, désactiver les inscriptions publiques si l’accès est réservé aux professionnels invités. Autoriser l’URL exacte de récupération de mot de passe, par exemple `https://escale-digitale-solutions.github.io/Pr-pa-wass/?atelier&recovery=1`. Configurer la distribution des e-mails de récupération dans Auth.
3. Créer le compte dans Authentication avec son adresse vérifiée et son mot de passe. Réserver son espace en remplaçant l’UUID ci-dessous par celui du compte Auth.

   ```sql
   insert into public.atelier_drafts (owner_id) values ('UUID_DU_COMPTE');
   ```
4. Définir les deux variables publiques de Vite dans `.env.local` pour les essais, ou `.env.production` pour un build statique Pages. Seules l’adresse du projet et sa **clé publiable** sont prévues dans ces variables. Elles sont incluses dans les fichiers publics du site.

   ```dotenv
   VITE_SUPABASE_URL=https://identifiant-du-projet.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

5. Relancer le serveur de développement ou produire le build avec `npm run build`. En production sur GitHub Pages, un fichier `.env.production` inclus avec ces seules valeurs publiques est lu au moment du build sans changer le workflow.
6. Se connecter dans `?atelier`. La session du navigateur est limitée à l’onglet. L’aperçu s’ouvre dans le même onglet et la déconnexion y ferme l’accès à l’éditeur.

## Publication et retrait

Les modifications restent dans le brouillon jusqu’à **Publier la galerie** ou **Mettre à jour la publication**. Cette action copie le titre, les métadonnées et les références d’images des seules œuvres exposées. Le lien `?galerie=UUID` est public. La réserve et les modifications ultérieures du brouillon restent privées. Pour retirer la dernière œuvre, utiliser **Dépublier**. La dépublication retire le lien de la consultation publique et empêche l’émission de nouvelles signatures pour les fichiers. Les copies déjà téléchargées et les URL signées en cours de validité peuvent encore être consultées jusqu’à leur expiration.

Le service conserve les fichiers remplacés dans le bucket privé. Pour libérer de l’espace, l’administrateur peut retirer via l’API Storage les fichiers qui ne sont référencés par aucun brouillon **et** aucune publication. Les informations privées et les clés d’administration ne doivent jamais être placées dans les variables Vite.

## Recette sur le projet configuré

- Avec deux comptes A et B, contrôler que chacun ne peut lire et modifier que son brouillon et ses fichiers, y compris si l’identifiant d’une requête est remplacé par celui de l’autre compte.
- Publier la galerie A, ouvrir son lien depuis une fenêtre anonyme, modifier un prix et vérifier que seule une nouvelle publication montre ce changement. Contrôler aussi les images en réserve puis la dépublication.
- Vérifier la connexion, la récupération par e-mail, la déconnexion, les sessions expirées, la concurrence entre deux onglets et les notifications d’erreur lors d’un échec d’enregistrement ou d’un quota atteint.
- Vérifier la visite et l’aperçu sur les appareils des professionnels. La compression limite la résolution et la consommation de mémoire de l’affichage. Les originaux doivent être conservés séparément pour l’impression.
