(function () {
  'use strict';
  const URL = 'https://bcvhuziwdwaorkxqsrch.supabase.co';
  const KEY = 'sb_publishable_B95li1RB6XAlzRY7KvmyiA_kgpD1FcW';
  const SESSION_KEY = 'melec-cloud-session-v1';
  let current = null;
  let refreshPromise = null;
  try { current = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { /* session invalide */ }

  async function boundedFetch(url, options = {}, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try { return await fetch(url, { ...options, signal: controller.signal }); }
    catch (error) {
      if (controller.signal.aborted) throw new Error('Le serveur ne répond pas après ' + Math.ceil(timeoutMs / 1000) + ' secondes. Réessayez.');
      throw error;
    }
    finally { clearTimeout(timer); }
  }

  // Messages du serveur de comptes traduits en français (le code d'erreur d'origine est conservé).
  const MESSAGES_AUTH = {
    invalid_credentials: 'Adresse e-mail ou mot de passe incorrect. Vérifiez l’adresse, puis le mot de passe avec « Afficher » (majuscules, apostrophes, remplissage automatique d’un ancien mot de passe).',
    email_not_confirmed: 'Adresse e-mail pas encore confirmée : ouvrez le lien reçu par e-mail, puis reconnectez-vous.',
    user_banned: 'Ce compte est suspendu. Contactez l’administrateur.',
    user_not_found: 'Aucun compte ne correspond à cette adresse e-mail.',
    user_already_exists: 'Un compte existe déjà avec cette adresse e-mail.',
    email_exists: 'Un compte existe déjà avec cette adresse e-mail.',
    email_address_invalid: 'Adresse e-mail non valide.',
    weak_password: 'Mot de passe trop faible : choisissez-en un plus long.',
    same_password: 'Le nouveau mot de passe doit être différent de l’ancien.',
    signup_disabled: 'Les inscriptions sont fermées pour le moment.',
    over_request_rate_limit: 'Trop de tentatives. Patientez quelques minutes, puis réessayez.',
    over_email_send_rate_limit: 'Trop d’e-mails envoyés. Patientez une heure, puis réessayez.',
    mfa_verification_failed: 'Code incorrect ou expiré. Saisissez le code affiché maintenant dans l’application Authenticator.',
    mfa_challenge_expired: 'Le délai est dépassé : saisissez le nouveau code affiché dans l’application Authenticator.',
    validation_failed: 'Informations incomplètes ou non valides.'
  };
  const MESSAGES_ANCIENS = { 'invalid login credentials': 'invalid_credentials', 'email not confirmed': 'email_not_confirmed' };
  async function decode(response) {
    let data;
    try { data = await response.json(); }
    catch (error) {
      if (error.name !== 'SyntaxError') throw error;
      data = {};
    }
    if (!response.ok) {
      // Limite de Supabase atteinte (connexions trop nombreuses depuis le même réseau, ex. une salle de classe).
      const busy = response.status === 429 ? 'Trop de connexions en même temps depuis ce réseau. Patientez une à deux minutes, puis réessayez.' : '';
      const brut = data.msg || data.error_description || data.message || data.error || `Erreur ${response.status}`;
      const code = data.error_code || MESSAGES_ANCIENS[String(brut).toLowerCase()] || data.code || data.error || '';
      const error = new Error(busy || MESSAGES_AUTH[code] || brut);
      error.status = response.status;
      error.code = code;
      throw error;
    }
    return data;
  }
  async function boundedDecode(url, options = {}, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      return response.status === 204 ? null : await decode(response);
    } catch (error) {
      if (controller.signal.aborted) throw new Error('Le serveur ne répond pas après ' + Math.ceil(timeoutMs / 1000) + ' secondes. Réessayez.');
      throw error;
    } finally { clearTimeout(timer); }
  }
  function remember(session) {
    current = session;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
  const redirectTokens = new URLSearchParams(location.hash.slice(1));
  // Lien « nouveau mot de passe » reçu par e-mail : la session est ouverte, l'élève doit choisir son mot de passe.
  let recoveryPending = redirectTokens.get('type') === 'recovery' && redirectTokens.has('access_token');
  if (redirectTokens.has('access_token') && redirectTokens.has('refresh_token')) {
    remember({ access_token: redirectTokens.get('access_token'), refresh_token: redirectTokens.get('refresh_token'),
      expires_at: Math.floor(Date.now()/1000) + Number(redirectTokens.get('expires_in') || 3600) });
    history.replaceState(null, '', location.pathname + location.search);
  }
  // ---- Connexion avec Auth0 (fournisseur OIDC personnalisé « custom:auth0 » de Supabase Auth) ----
  // Auth0 vérifie l'identité, puis Supabase ouvre sa session habituelle : mêmes comptes (liés par l'adresse e-mail),
  // mêmes droits (RLS) et même Authenticator obligatoire pour l'enseignant. Échange de code PKCE, sans bibliothèque.
  const AUTH0_PROVIDER = 'custom:auth0';
  // Passer à true une fois le fournisseur custom:auth0 créé dans Supabase (voir docs/connexion-auth0.md).
  const AUTH0_ENABLED = false;
  const PKCE_KEY = 'melec-auth0-pkce-v1';
  const base64Url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function signInWithAuth0(page) {
    if (!AUTH0_ENABLED) throw new Error('La connexion Auth0 n’est pas encore activée.');
    const verifier = base64Url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = base64Url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem(PKCE_KEY, verifier);
    // Retour sur la page qui a lancé la connexion (eleve.html ou enseignant.html), sans paramètre ni ancre.
    const back = location.origin + location.pathname.replace(/[^/]*$/, '') + (page || location.pathname.split('/').pop() || '');
    location.assign(URL + '/auth/v1/authorize?provider=' + encodeURIComponent(AUTH0_PROVIDER) + '&redirect_to=' + encodeURIComponent(back)
      + '&code_challenge=' + challenge + '&code_challenge_method=s256');
  }
  const MESSAGES_AUTH0 = {
    access_denied: 'Connexion Auth0 annulée ou refusée.',
    provider_disabled: 'La connexion Auth0 n’est pas activée sur le serveur. Utilisez votre adresse e-mail et votre mot de passe.',
    validation_failed: 'La connexion Auth0 n’est pas activée sur le serveur. Utilisez votre adresse e-mail et votre mot de passe.',
    email_address_not_provided: 'Auth0 n’a pas transmis d’adresse e-mail : vérifiez que votre compte Auth0 en a une.'
  };
  let oauthError = null;
  // Retour d'Auth0 : ?code=… (succès) ou ?error=…&error_description=… (refus), dans la recherche ou l'ancre.
  const oauthReady = (async () => {
    const search = new URLSearchParams(String(location.search || '').slice(1));
    const code = search.get('code');
    const failure = search.get('error') || redirectTokens.get('error');
    if (!code && !failure) return null;
    const verifier = sessionStorage.getItem(PKCE_KEY);
    sessionStorage.removeItem(PKCE_KEY);
    history.replaceState(null, '', location.pathname);
    if (failure) {
      const errorCode = search.get('error_code') || redirectTokens.get('error_code') || failure;
      const detail = search.get('error_description') || redirectTokens.get('error_description') || failure;
      oauthError = new Error(MESSAGES_AUTH0[errorCode] || MESSAGES_AUTH0[failure] || 'Connexion Auth0 impossible : ' + detail);
      oauthError.code = errorCode;
      return null;
    }
    if (!verifier) {
      oauthError = new Error('Connexion Auth0 interrompue (onglet changé ou navigateur fermé). Recommencez depuis cette page.');
      return null;
    }
    try {
      const data = await boundedDecode(URL + '/auth/v1/token?grant_type=pkce', {
        method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth_code: code, code_verifier: verifier })
      });
      remember({ ...data, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600) });
      return data;
    } catch (error) { oauthError = error; return null; }
  })();
  const auth0Error = () => oauthError;
  // Jeton anti-robot (Cloudflare Turnstile) vérifié par Supabase Auth à chaque connexion et inscription.
  const security = captchaToken => captchaToken ? { gotrue_meta_security: { captcha_token: captchaToken } } : {};
  // Clavier iPhone et iPad : la « ponctuation intelligente » transforme ' en ’, " en « », -- en —.
  const ponctuationSimple = text => text.replace(/[‘’‚′]/g, "'").replace(/[“”„″«»]/g, '"').replace(/[–—]/g, '-').replace(/\u00a0/g, ' ');
  async function signIn(email, password, captchaToken) {
    const essai = secret => boundedDecode(URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: String(email).trim().toLowerCase(), password: secret, ...security(captchaToken) })
    });
    let data;
    try { data = await essai(password); }
    catch (error) {
      // Mot de passe refusé et tapé avec la ponctuation du téléphone : un seul nouvel essai en ponctuation simple.
      const simple = ponctuationSimple(password);
      if (simple === password || error.code !== 'invalid_credentials') throw error;
      data = await essai(simple);
    }
    remember(data);
    return data;
  }
  async function signUp(fields) {
    // Collègue de l'équipe magasin : pas de classe demandée ; le lien de confirmation ramène à l'accueil du site.
    const team = fields.accountType === 'team';
    return boundedDecode(URL + '/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname.replace(/[^/]*$/, team ? '' : 'eleve.html')), {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: fields.email, password: fields.password,
        data: team ? { last_name: fields.lastName, first_name: fields.firstName, account_type: 'team' }
          : { last_name: fields.lastName, first_name: fields.firstName, requested_class: fields.className },
        ...security(fields.captchaToken)
      })
    }, 30000);
  }
  async function token() {
    try {
      const stored = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (stored?.access_token && stored.access_token !== current?.access_token) current = stored;
      if (!stored) current = null;
    } catch { /* session invalide */ }
    if (!current) throw new Error('Veuillez vous connecter.');
    if (Number(current.expires_at) * 1000 > Date.now() + 60000) return current.access_token;
    if (!refreshPromise) {
      refreshPromise = (async () => {
        const data = await boundedDecode(URL + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: current.refresh_token })
        });
        remember(data);
        return data.access_token;
      })().finally(() => { refreshPromise = null; });
    }
    return refreshPromise;
  }
  async function user() {
    return boundedDecode(URL + '/auth/v1/user', {
      headers: { apikey: KEY, Authorization: 'Bearer ' + await token() }
    });
  }
  // Identifiant du compte connecté, lu dans la session (réponse de connexion ou jeton)
  // sans requête supplémentaire. Le jeton est d'abord validé ou renouvelé par token() ;
  // les droits restent contrôlés côté Supabase à chaque lecture.
  function tokenSubject(accessToken) {
    try {
      const part = String(accessToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = part + '='.repeat((4 - part.length % 4) % 4);
      return JSON.parse(atob(padded)).sub || '';
    } catch { return ''; }
  }
  async function userId() {
    const accessToken = await token();
    const id = (current && current.access_token === accessToken && current.user && current.user.id) || tokenSubject(accessToken);
    if (id) return id;
    return (await user()).id;
  }
  async function rest(path, options = {}) {
    return boundedDecode(URL + '/rest/v1/' + path, {
      ...options,
      headers: { apikey: KEY, Authorization: 'Bearer ' + await token(), ...(options.headers || {}) }
    }, options.method && options.method.toUpperCase() !== 'GET' ? 60000 : 12000);
  }
  async function invoke(name, body, authenticated = true) {
    const headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (authenticated) headers.Authorization = 'Bearer ' + await token();
    return boundedDecode(URL + '/functions/v1/' + name, {
      method: 'POST', headers, body: JSON.stringify(body)
    }, 60000);
  }
  async function upload(path, file) {
    return boundedDecode(URL + '/storage/v1/object/melec-private/' + path.split('/').map(encodeURIComponent).join('/'), {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + await token(), 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' },
      body: file
    }, 60000);
  }
  // Lit le fichier au fil de l'eau : chaque morceau reçu relance le délai de 30 s et indique la progression.
  async function readBody(response, controller, onProgress, setTimer) {
    const reader = response.body && typeof response.body.getReader === 'function' ? response.body.getReader() : null;
    if (!reader) return response.blob();
    const total = Number(response.headers?.get?.('content-length')) || 0;
    const type = response.headers?.get?.('content-type') || 'application/octet-stream';
    const chunks = [];
    let received = 0;
    const watch = () => setTimer(setTimeout(() => controller.abort(), 30000));
    watch();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        watch();
        if (onProgress) { try { onProgress(received, total); } catch { /* l'affichage ne bloque pas le transfert */ } }
      }
    } catch (error) {
      try { reader.cancel(); } catch { /* flux déjà fermé */ }
      throw error;
    } finally { setTimer(0); }
    return new Blob(chunks, { type });
  }
  // Serveur surchargé : on attend 2 à 4 s (puis 4 à 8 s), avec un délai différent pour chaque poste,
  // au lieu de relancer aussitôt un gros téléchargement depuis toute la classe à la fois.
  const pause = attempt => (2000 + Math.random() * 2000) * (attempt + 1);
  async function download(path, options = {}) {
    const url = URL + '/storage/v1/object/authenticated/melec-private/' + path.split('/').map(encodeURIComponent).join('/');
    const attempts = options.retryTransient ? 3 : 1;
    // Le renouvellement de session ne doit pas consommer le délai réservé au fichier.
    const accessToken = await token();
    for (let attempt = 0; attempt < attempts; attempt++) {
      let response;
      const controller = new AbortController();
      // 15 s pour que le serveur commence à répondre. Ensuite, un gros dossier peut mettre plusieurs
      // minutes sur le réseau partagé d'une salle : on n'abandonne que si plus rien n'arrive.
      let timer = setTimeout(() => controller.abort(), 15000);
      try {
        response = await fetch(url, {
          headers: { apikey: KEY, Authorization: 'Bearer ' + accessToken },
          cache: attempt ? 'reload' : 'default', signal: controller.signal
        });
        clearTimeout(timer);
        if (response.ok) return await readBody(response, controller, options.onProgress, next => { clearTimeout(timer); timer = next; });
      } catch (error) {
        if (attempt === attempts - 1) throw controller.signal.aborted ? new Error('Document indisponible : le transfert s’est interrompu (réseau saturé ou coupé). Réessayez dans un instant.') : error;
        await new Promise(resolve => setTimeout(resolve, pause(attempt)));
        continue;
      } finally { clearTimeout(timer); }
      // 544 est un délai dépassé de la passerelle Supabase, pas un refus RLS.
      if (!options.retryTransient || ![304, 429, 500, 502, 503, 504, 544].includes(response.status) || attempt === attempts - 1)
        throw new Error(response.status === 544 || response.status === 504 || response.status === 503
          ? 'Le serveur est surchargé (toute la classe télécharge en même temps). Réessayez dans une minute.'
          : 'Document indisponible ou accès expiré (HTTP ' + response.status + ').');
      await new Promise(resolve => setTimeout(resolve, pause(attempt)));
    }
  }
  // Copies locales des fichiers (PDF gardés sur le poste) : effacées dès que les fichiers sont supprimés.
  async function forgetFiles(paths) {
    try {
      const box = await caches.open('melec-documents-v1');
      await Promise.all((paths || []).map(path => box.delete(new URL('./__documents/' + encodeURIComponent(path), location.href).href)));
    } catch { /* stockage indisponible : rien à effacer */ }
  }
  // Liste d'un dossier du stockage privé (nettoyage des fichiers orphelins).
  async function listFiles(prefix = '') {
    const result = await boundedDecode(URL + '/storage/v1/object/list/melec-private', {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 1000, offset: 0 })
    }, 30000);
    return Array.isArray(result) ? result : [];
  }
  async function removeFiles(paths) {
    if (!Array.isArray(paths) || !paths.length) return [];
    forgetFiles(paths);
    const removed = [];
    for (let index = 0; index < paths.length; index += 1000) {
      const batch = paths.slice(index, index + 1000);
      const result = await boundedDecode(URL + '/storage/v1/object/melec-private', {
        method: 'DELETE',
        headers: { apikey: KEY, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes: batch })
      }, 60000);
      if (Array.isArray(result)) removed.push(...result);
    }
    return removed;
  }
  async function signOut() {
    try {
      if (current) await boundedFetch(URL + '/auth/v1/logout', {
        method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + await token() }
      });
    } catch { /* effacer la session locale même hors ligne */ }
    current = null;
    sessionStorage.removeItem(SESSION_KEY);
  }
  // ---- Double authentification (application Authenticator, codes TOTP à 6 chiffres) ----
  function claims(accessToken) {
    try {
      const part = String(accessToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(part + '='.repeat((4 - part.length % 4) % 4)));
    } catch { return {}; }
  }
  // Niveau de la session : aal1 = mot de passe seul, aal2 = mot de passe + code Authenticator.
  async function assuranceLevel() { return claims(await token()).aal || 'aal1'; }
  async function authFetch(path, options = {}) {
    return boundedDecode(URL + '/auth/v1/' + path, {
      ...options,
      headers: { apikey: KEY, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
  }
  async function mfaFactors() {
    const account = await user();
    return (account.factors || []).filter(factor => factor.factor_type === 'totp');
  }
  async function mfaEnroll(friendlyName) {
    const data = await authFetch('factors', { method: 'POST', body: JSON.stringify({ factor_type: 'totp', friendly_name: friendlyName, issuer: 'L’Atelier MELEC' }) });
    const svg = String(data?.totp?.qr_code || '');
    if (svg && !svg.startsWith('data:')) data.totp.qr_code = 'data:image/svg+xml;utf-8,' + encodeURIComponent(svg);
    return data;
  }
  async function mfaVerify(factorId, code) {
    const challenge = await authFetch('factors/' + encodeURIComponent(factorId) + '/challenge', { method: 'POST', body: '{}' });
    const data = await authFetch('factors/' + encodeURIComponent(factorId) + '/verify', {
      method: 'POST', body: JSON.stringify({ challenge_id: challenge.id, code: String(code).replace(/\s/g, '') })
    });
    // La vérification renvoie une nouvelle session de niveau aal2 : elle remplace la précédente.
    if (data?.access_token) remember({ ...data, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600) });
    return data;
  }
  async function mfaUnenroll(factorId) {
    return authFetch('factors/' + encodeURIComponent(factorId), { method: 'DELETE' });
  }
  // Session refusée par le serveur (jeton illisible, révoqué ou expiré sans renouvellement possible) :
  // il faut revenir au formulaire de connexion plutôt que de proposer de réessayer indéfiniment.
  // Une simple panne réseau ou un serveur lent ne sont pas concernés : la session est alors conservée.
  function sessionRejected(error) {
    if (!error || ![400, 401, 403].includes(error.status)) return false;
    const text = String(error.code || '') + ' ' + String(error.message || '');
    return /PGRST30[123]|bad_jwt|invalid.?jwt|jwt|refresh_token|invalid_grant|session_not_found|session.?expired|token.?(is )?(expired|malformed|invalid)/i.test(text);
  }
  async function updatePassword(password) {
    const data = await authFetch('user', { method: 'PUT', body: JSON.stringify({ password }) });
    recoveryPending = false;
    return data;
  }
  const isRecovery = () => recoveryPending;
  function forget() { current = null; sessionStorage.removeItem(SESSION_KEY); }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }
  window.MelecPortal = { URL, KEY, signIn, signUp, token, user, userId, rest, invoke, upload, download, removeFiles, forgetFiles, signOut, escapeHtml, sessionRejected, forget,
    assuranceLevel, mfaFactors, mfaEnroll, mfaVerify, mfaUnenroll, updatePassword, isRecovery, listFiles,
    auth0Enabled: AUTH0_ENABLED, signInWithAuth0, oauthReady, auth0Error };
})();

