# Connexion avec Auth0

Le bouton « Se connecter avec Auth0 » (espace élève et espace enseignant) passe par le
fournisseur OIDC personnalisé `custom:auth0` de Supabase Auth. Auth0 vérifie l'identité,
puis Supabase ouvre sa session habituelle : mêmes comptes (liés automatiquement par
l'adresse e-mail), mêmes droits (RLS), Authenticator toujours obligatoire pour l'enseignant
et l'équipe du magasin. Aucune bibliothèque ajoutée : échange de code PKCE dans `portal-api.js`.

## Réglages à faire une fois

1. **Auth0** (tableau de bord Auth0 › Applications › Create Application › *Regular Web Application*)
   - Noter le *Domain* (ex. `mon-tenant.eu.auth0.com`), le *Client ID* et le *Client Secret*.
   - *Allowed Callback URLs* : l'URL de rappel affichée par Supabase à l'étape 2
     (`https://bcvhuziwdwaorkxqsrch.supabase.co/auth/v1/callback`).
2. **Supabase** (projet LAtelierMelec › Authentication › Sign In / Providers › Custom Providers › New Provider)
   - Méthode : *Auto-discovery (OIDC)*.
   - Identifiant : `custom:auth0` (doit être exactement celui-ci).
   - Issuer URL : `https://<Domain Auth0>/` ; Client ID et Client Secret d'Auth0.
   - Scopes : `openid profile email`.
3. **Supabase** › Authentication › URL Configuration › *Redirect URLs* : ajouter
   `https://latelier.melec-addict.fr/eleve.html` et `https://latelier.melec-addict.fr/enseignant.html`.

## Comportement

- Compte existant : la connexion Auth0 avec la même adresse e-mail (vérifiée par Auth0)
  ouvre le même compte Supabase (élève, enseignant ou équipe).
- Nouvel élève via Auth0 : un profil élève est créé comme pour l'inscription classique
  (nom et classe « À compléter » / « À préciser ») et attend la validation de l'enseignant.
- Pour masquer le bouton sans retirer le code : `AUTH0_ENABLED = false` dans `portal-api.js`.
