# Around Midnight · site du trio

Site vitrine du trio blues Around Midnight : présentation, dates, vidéos, soirées en photos et vidéos, contact.
Un espace webmaster protégé par identifiant et mot de passe permet de publier sans toucher au code.

Ce site est une proposition faite au groupe. Tant que la ligne `<meta name="robots" content="noindex">` reste dans `index.html`, Google ne le référence pas.

## Ce que contient le dossier

| Élément | Rôle |
| --- | --- |
| `index.html` | La page publique |
| `archives.html` | Toutes les soirées (par année, avec recherche), toutes les vidéos, les dates passées |
| `admin/` | L'espace webmaster |
| `data/shows.json` | Les dates de concerts |
| `data/events.json` | Les soirées (titres, textes, liste des photos et vidéos) |
| `data/site.json` | L'actualité, les liens de contact, la liste des vidéos YouTube, les photos hors soirées, le nombre d'éléments montrés sur l'accueil |
| `media/` | Les photos et vidéos |
| `assets/` | Styles, scripts, polices (tout est hébergé avec le site, rien ne vient d'un service tiers sauf les vidéos YouTube) |

Le site est fait de fichiers simples : pas de base de données, pas de programme à installer sur le serveur.

## Espace webmaster

Adresse : `…/admin/` (lien « Espace webmaster » en bas de la page publique).

### Mise en service, une seule fois

1. Ouvrir `…/admin/`. La page « Mise en service » s'affiche.
2. Créer la clé GitHub en suivant les six étapes affichées sur la page (« Comment créer la clé GitHub »). Cette clé n'autorise qu'une chose : écrire dans le dépôt du site.
3. Choisir l'identifiant et le mot de passe du webmaster, coller la clé, valider.

À partir de là, la connexion se fait avec l'identifiant et le mot de passe uniquement.

### Au quotidien

- **Soirées** : créer une soirée (nom, date, lieu, quelques phrases), déposer les photos et vidéos, choisir la photo de couverture, publier. Les photos sont allégées automatiquement. Une vidéo de plus de 45 Mo se met sur YouTube, puis on colle son lien.
- **Dates** : ajouter, corriger ou retirer une date de concert. Les dates passées se rangent toutes seules.
- **Vidéos** : ajouter une vidéo YouTube (lien, titre, artiste d'origine), changer l'ordre, retirer.
- **Musique** : le morceau joué par le disque de la page d'accueil (titre, fichier son MP3 de 20 Mo au plus, vidéo du même morceau utilisée s'il n'y a pas de son). N'envoyer qu'un enregistrement du groupe ; pour une reprise, vérifier le droit de la diffuser sur le site.
- **Actualité** : le petit texte affiché à côté des dates, en français et en anglais.
- **Réglages** : le nombre de soirées et de vidéos montrées sur la page d'accueil (3, 5, 10, 20 ou toutes), l'adresse e-mail de contact, et le changement de mot de passe.

### Quand il y aura beaucoup de soirées

La page d'accueil ne montre que les soirées et vidéos les plus récentes, selon le réglage choisi. Tout le reste reste accessible dans la page Archives (bouton sous les soirées, lien en bas de page), rangé par année, avec une recherche par nom ou par ville.

Après chaque publication, le site public est à jour en une minute environ.

### Comment le mot de passe est protégé

Le site n'a pas de serveur : c'est GitHub qui vérifie le droit d'écrire. La clé GitHub est enregistrée dans `admin/vault.json`, chiffrée avec l'identifiant et le mot de passe (AES-256, clé dérivée par PBKDF2, 600 000 tours). Sans le mot de passe, ce fichier est illisible.

Ce fichier étant public, la sécurité repose sur la qualité du mot de passe : l'espace impose 12 caractères au moins. En cas de doute, supprimer la clé sur GitHub (Settings, Developer settings, Personal access tokens) la rend inutilisable immédiatement ; il suffit ensuite de refaire la mise en service.

Mot de passe oublié : refaire la mise en service avec une nouvelle clé GitHub.

## Héberger le site ailleurs

### Cas 1 : rester sur GitHub Pages avec le nom de domaine du groupe

Dans le dépôt GitHub : Settings, Pages, Custom domain, puis régler le DNS du domaine comme GitHub l'indique. Rien d'autre ne change, l'espace webmaster continue de fonctionner.

### Cas 2 : copier le site sur un autre hébergeur

Copier tout le dossier tel quel sur le serveur (FTP ou autre). La page publique fonctionne immédiatement, à la racine d'un domaine comme dans un sous-dossier.

L'espace webmaster, lui, publie toujours dans le dépôt GitHub indiqué dans `assets/js/config.js`. Deux façons de faire :

- garder GitHub comme source et recopier le dossier vers le serveur après chaque publication (la plupart des hébergeurs savent le faire automatiquement depuis GitHub) ;
- ou modifier les fichiers `data/*.json` et le dossier `media/` directement sur le serveur, sans passer par l'espace webmaster.

Si le dépôt change de propriétaire ou de nom, mettre à jour `assets/js/config.js`.

## Rendre le site visible dans Google

Supprimer la ligne `<meta name="robots" content="noindex">` dans `index.html`.

## Modifier ce qui n'est pas dans l'espace webmaster

- Texte de présentation du trio, noms et photos des musiciens : dans `index.html`, section « Le trio ».
- Liens Instagram et Facebook : dans `index.html`.

## Crédits

Textes, photos et vidéos : Around Midnight et leurs auteurs respectifs. Visuels générés par IA avec Higgsfield, sans photo du groupe : les deux ambiances sans personnage (`media/visuals/`), le couple dessiné et animé de la section Dates (`media/loops/`), le disque et la texture d'usure de la pochette (`media/vinyle/`). Polices : Bodoni Moda et Jost (licence SIL Open Font).
