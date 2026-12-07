/* Mesure d'audience des sites MELEC — sans cookie, sans identifiant, sans donnée personnelle.
   Une seule requête par page chargée : le nom du site, le chemin de la page (sans paramètres)
   et « 1 » au premier chargement de l'onglet (début de visite, retenu le temps de l'onglet).
   Rien n'est envoyé si le navigateur demande de ne pas être suivi, ni hors du site publié.
   Les totaux sont lisibles dans l'espace enseignant de L'Atelier MELEC, menu « Audience ». */
(function () {
  var SITE = 'atelier', HOTE = 'latelier.melec-addict.fr';
  try {
    var n = navigator;
    if (location.hostname !== HOTE || window.top !== window || n.webdriver) return;
    if (n.doNotTrack === '1' || window.doNotTrack === '1' || n.globalPrivacyControl) return;
    var visite = '0';
    try { if (!sessionStorage.getItem('melec-audience')) { sessionStorage.setItem('melec-audience', '1'); visite = '1'; } } catch (e) { /* stockage refusé */ }
    var url = 'https://bcvhuziwdwaorkxqsrch.supabase.co/rest/v1/rpc/audience_compter?apikey=sb_publishable_B95li1RB6XAlzRY7KvmyiA_kgpD1FcW';
    var corps = SITE + '|' + location.pathname + '|' + visite;
    if (!(n.sendBeacon && n.sendBeacon(url, corps))) fetch(url, { method: 'POST', body: corps, keepalive: true, mode: 'no-cors' });
  } catch (e) { /* la mesure ne doit jamais gêner le site */ }
})();
