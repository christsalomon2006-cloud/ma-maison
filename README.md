# ma-maison

Application de recherche et de publication d’annonces de logements en Côte d’Ivoire. Le site est statique; Supabase fournit les comptes et les données partagées.

## Utilisation

Ouvrez `index.html` dans un navigateur. Aucun outil de compilation n’est nécessaire.

## Installer sur un téléphone

Le site est une application Web progressive (PWA). Sur Android, ouvre le site avec Chrome, puis choisis **Installer l’application** dans le menu ou dans **Compte → Installer Ma maison**. Sur iPhone/iPad, ouvre-le dans Safari, touche **Partager**, puis **Sur l’écran d’accueil**. L’interface de base est mise en cache pour être rouverte hors ligne; les annonces partagées, les médias et la carte nécessitent une connexion Internet.

## Configuration Supabase

1. Créez un projet Supabase et exécutez `supabase/schema.sql` dans le SQL Editor. Si les tables existent déjà, relancez le script complet : il ajoute les colonnes pour les médias et les coordonnées, crée le bucket public `listing-media` (vidéos limitées à 100 Mo) et pose ses règles d’accès.
2. Dans `config.js`, remplacez `YOUR_PROJECT_REF` par l’identifiant du projet et `YOUR_SUPABASE_PUBLISHABLE_KEY` par sa clé publique (publishable/anon). N’utilisez jamais la clé `service_role` dans le navigateur.
3. Dans Supabase → Authentication → URL Configuration, définissez le site et l’URL de redirection sur `https://christsalomon2006-cloud.github.io/ma-maison/`.
4. Publiez le changement de `config.js`. Les visiteurs pourront consulter les annonces; la connexion sera nécessaire pour publier et demander une visite.

Les politiques RLS du schéma rendent la lecture des annonces et de leurs médias publique et limitent la publication, la modification et la suppression au propriétaire connecté. Les demandes de visite ne sont visibles que par leur demandeur et le propriétaire de l’annonce. Chaque annonce accepte jusqu’à 5 photos JPG/PNG/WebP (10 Mo chacune) et 1 vidéo MP4/WebM/MOV (100 Mo). Les annonces fictives intégrées sont signalées comme exemples et n’acceptent aucun contact.

Les propriétaires connectés peuvent modifier les informations d’une annonce depuis **Compte → Mes annonces**. Les médias existants sont conservés par défaut; ils peuvent être retirés ou remplacés lors de l’enregistrement.

Les propriétaires peuvent aussi choisir un emplacement approximatif directement sur la carte à Abidjan ou ailleurs en Côte d’Ivoire. Le repère est facultatif; les annonces sans coordonnées restent visibles dans la liste mais n’ont pas de marqueur. Les cartes utilisent OpenStreetMap avec attribution.

Depuis **Compte → Modifier mon profil**, un utilisateur connecté peut enregistrer son prénom, son téléphone et une photo de profil JPG/PNG/WebP de 2 Mo maximum. Le profil est partagé via Supabase et ses règles d’accès empêchent un utilisateur de modifier celui d’un autre compte.

Depuis **Compte → Mes annonces**, un propriétaire peut marquer un logement comme loué. Il est alors masqué des annonces publiques et peut être remis en location depuis le même écran.

Les favoris restent sur l’appareil. Les annonces créées avant la connexion à Supabase ne sont pas transférées automatiquement; elles doivent être republiées.
