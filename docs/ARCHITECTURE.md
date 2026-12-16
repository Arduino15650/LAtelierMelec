# L’Atelier MELEC — architecture, installation, déploiement et mise à jour

Document technique de référence (16/12/2026). Il décrit le site tel qu’il est, sans changement d’architecture.

## 1. Rôle et utilisateurs

| Utilisateur | Page | Besoins principaux |
| --- | --- | --- |
| Visiteur | `index.html`, `mentions-legales.html` | Présentation de la plateforme, carte du réseau des compétences, accès aux deux espaces. |
| Enseignant | `enseignant.html` | Activités d’atelier, TP, référentiel, évaluation par compétences (NE, N1 à N4), résultats et CCF, classes et accès élèves, devis, CV et lettres, SUIVI & PFMP, magasin, audience des sites. |
| Élève | `eleve.html` | TP attribués, progression, référentiel et CCF, devis, outils CV et lettres, PFMP, magasin, contact de l’enseignant. |

## 2. Architecture technique

```
Navigateur ──► Cloudflare Pages (fichiers statiques de dist/ + fonction functions/api/audience.js)
     │
     └──► Supabase bcvhuziwdwaorkxqsrch : authentification, base PostgreSQL (règles RLS),
          fonctions SQL (rpc), stockage des documents de TP
          Supabase ougnmqhsigsgxdiwormj : relais du formulaire de contact (fonction site-contact)
```

- **Front-end** : HTML, CSS et JavaScript classiques, sans framework. Les scripts partagent des variables globales et sont chargés dans l’ordre des pages.
- **Données** : l’état de l’enseignant est enregistré dans Supabase (`melec_state`, `cloud-sync.js`), avec une file d’envoi locale et la résolution des conflits entre deux postes. L’espace élève lit ses données par l’API Supabase (`portal-api.js`, `student-space.js`).
- **Authentification** : Supabase Auth par mot de passe (`portal-api.js`). Code à usage unique (Authenticator, TOTP) obligatoire pour les enseignants (`melec-mfa.js`, migration `authenticator_obligatoire_enseignant`). Session dans `sessionStorage` (`melec-cloud-session-v1`), fermée avec l’onglet.
- **Permissions** : contrôlées côté serveur par les règles RLS et les fonctions SQL `security definer` (avec `search_path` fixé). Le navigateur ne détient que la clé publique (publishable).
- **Chargement différé** : `window.MELEC_LAZY` (dans `enseignant.html` et `eleve.html`) charge les scripts lourds à la première ouverture d’un menu (SUIVI & PFMP, outils, devis, magasin…).
- **Cache** : `service-worker.js` (nom de cache dérivé de la version publiée), `version.json` relu toutes les 5 minutes par `nouvelle-version.js` qui propose « Afficher la nouvelle version ». En-têtes de cache et de sécurité (CSP, HSTS, X-Frame-Options…) dans `_headers`.
- **Styles** : chaque page charge ses feuilles dans un ordre fixe ; `sans-cartes.css` (espaces) et `accueil-sans-cartes.css` (accueil) sont chargées en dernier et portent la charte actuelle (aucune carte blanche, contours blancs 2 px, état actif jaune, survol bleu électrique).
- **Mesure d’audience** : `audience.js` envoie une visite anonyme à `functions/api/audience.js` (aucun cookie, adresse IP non transmise).

### Fichiers principaux

| Domaine | Fichiers |
| --- | --- |
| Espace enseignant (cœur) | `app.js`, `cloud-sync.js`, `referential.js`, `notation.js`, `workshop-activities-v2.js`, `evaluation-atelier-v2.js`, `teaching-space.js`, `ccf-dashboard.js`, `tableau-atelier.js` |
| Espace élève | `student-space.js`, `student-referential-ccf.js`, `student-pdf-viewer.js`, `student-pdf-forms.js` |
| Modules communs | `devis.js`, `outils*.js` (CV et lettres, correcteur Grammalecte), `pfmp.js`, `suivi*.js`, `magasin.js`, `audience*.js` |
| Accueil | `home.js`, `accueil-reseau.js`, `melec-circuit.js` |
| Base de données | `supabase/migrations/*.sql` (26 migrations versionnées), `supabase/securite-mfa-enseignant.sql` |
| Publication | `scripts/build.mjs`, `_headers`, `robots.txt`, `sitemap.xml`, `service-worker.js` |
| Tests | `tests/*.test.js` (Node `node --test`, base PostgreSQL de test PGlite) |

## 3. Installation locale

Prérequis : Node.js 20 ou plus.

```
npm ci          # outils de test et d’assemblage (esbuild, PGlite)
npm test        # tous les tests
npm run build   # assemble le site dans dist/
python3 -m http.server 8000 --directory dist   # puis ouvrir http://localhost:8000/
```

Le site source fonctionne aussi sans assemblage (ouvrir `index.html` servi par un serveur local). Aucune variable d’environnement n’est nécessaire côté navigateur : l’adresse Supabase et la clé publique sont dans `portal-api.js`. Aucun secret (clé de service, mot de passe) ne doit être placé dans le dépôt.

## 4. Base de données

- Les migrations sont dans `supabase/migrations/`, nommées `AAAAMMJJhhmmss_sujet.sql`, et s’appliquent dans l’ordre.
- Une nouvelle migration s’ajoute sans modifier les précédentes. Toute modification destructive (suppression de colonne, de table ou de données) demande l’accord du responsable et une sauvegarde préalable.
- Appliquer une migration : éditeur SQL du projet Supabase `bcvhuziwdwaorkxqsrch` (ou `supabase db push` avec la CLI Supabase reliée au projet).
- Plusieurs tests (`*-base.test.js`, `acces-eleve-automatique.test.js`) rejouent des migrations dans PGlite pour vérifier les règles d’accès et les fonctions SQL.
- Point connu : les règles RLS des tables historiques (`student_profiles`, `tp_assignments`, `learning_*`, `melec_state`) ne sont pas encore versionnées ; la requête de lecture `export-regles-acces.sql` permet de les exporter.
- Sauvegarde nocturne des bases : assurée par le dépôt Melec-addict (tâche GitHub planifiée).

## 5. Déploiement

À chaque envoi sur `main`, Cloudflare Pages (projet `lateliermelec`) lance `npm ci && npm test && npm run build` et publie `dist/`. Si un test échoue, rien n’est publié. Les tests tournent aussi sur GitHub Actions (`.github/workflows/tests.yml`) à chaque pull request. La tâche `supabase-daily.yml` maintient la base éveillée deux fois par jour.

## 6. Procédure de mise à jour

1. Créer une branche depuis `main`.
2. Modifier le code source (jamais `dist/`), ajouter si besoin une migration datée.
3. `npm test` puis `npm run build`.
4. Contrôler l’affichage des deux espaces à 320, 360, 390, 412, 768, 1024, 1280, 1440 et 1920 px (débordement, mots coupés, fonds clairs, contrastes 4,5:1, erreurs JavaScript).
5. Ouvrir une pull request ; fusionner quand les tests sont verts.
6. Après publication, recharger deux fois la page en ligne (le service worker sert l’ancienne page la première fois) et vérifier le bandeau de nouvelle version dans un onglet resté ouvert.
7. Une migration SQL s’applique séparément dans Supabase, avant la publication du code qui en dépend.

## 7. Retour arrière

Cloudflare Pages garde chaque déploiement : « Rollback » sur le déploiement précédent remet l’ancienne version en ligne. Côté code, `git revert` du commit fautif puis nouvelle pull request.
