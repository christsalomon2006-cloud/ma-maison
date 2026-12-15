# Reprise du projet Ma maison

## Contenu

Ce paquet contient l’application web complète, son client Supabase, le schéma SQL, les fichiers PWA et le déploiement GitHub Pages.

## Pages de publication

- Site : https://christsalomon2006-cloud.github.io/ma-maison/
- Dépôt : https://github.com/christsalomon2006-cloud/ma-maison

## Exécuter localement

Ouvrir `index.html` directement fonctionne pour l’interface, mais les modules ne doivent pas être servis depuis `file://` pour une vérification PWA complète.

```bash
python3 -m http.server 8080
```

Ouvrir ensuite `http://localhost:8080`.

## Supabase

1. Exécuter `supabase/schema.sql` dans le SQL Editor du projet.
2. Vérifier que les tables `listings`, `visits` et `profiles` existent.
3. Vérifier que les buckets `listing-media` et `profile-photos` existent.
4. Mettre dans `config.js` uniquement l’URL publique du projet et la clé publique `anon`/publishable.
5. Ajouter l’URL GitHub Pages dans Authentication → URL Configuration.

Ne jamais placer la clé `service_role`, un mot de passe Supabase ou un mot de passe e-mail dans ce dépôt.

## Fonctionnalités incluses

- Annonces réelles stockées dans Supabase
- Comptes et connexions Supabase
- Publication, modification et suppression
- Photos et vidéos
- Profils avec photo
- Favoris locaux
- Demandes de visite
- Statut disponible/loué
- Carte OpenStreetMap avec repères approximatifs
- Installation PWA sur Android et ajout sur iPhone/iPad

## Publication GitHub Pages

Le workflow `.github/workflows/pages.yml` déploie automatiquement la branche `main`. GitHub peut demander une approbation de déploiement selon les paramètres du dépôt.
