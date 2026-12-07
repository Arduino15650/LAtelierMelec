/* Mesure d'audience des sites MELEC — sans cookie, sans identifiant, sans donnée personnelle.
   Une seule requête par page chargée : le nom du site, le chemin de la page (sans paramètres),
   « 1 » au premier chargement de l'onglet (début de visite, retenu le temps de l'onglet) et le type
   d'appareil (téléphone, tablette ou ordinateur). Le point de réception, sur L'Atelier MELEC, y ajoute
   le pays, la région et le département estimés par Cloudflare ; l'adresse IP n'est jamais gardée.
   Rien n'est envoyé si le navigateur demande de ne pas être suivi, ni hors du site publié.
   Les totaux sont lisibles dans l'espace enseignant de L'Atelier MELEC, menu « Audience ». */
(function () {
  var SITE = 'atelier', HOTE = 'latelier.melec-addict.fr';
  try {
    var n = navigator, ua = n.userAgent || '';
    if (location.hostname !== HOTE || window.top !== window || n.webdriver) return;
    if (n.doNotTrack === '1' || window.doNotTrack === '1' || n.globalPrivacyControl) return;
    var visite = '0';
    try { if (!sessionStorage.getItem('melec-audience')) { sessionStorage.setItem('melec-audience', '1'); visite = '1'; } } catch (e) { /* stockage refusé */ }
    var appareil = /ipad|tablet|kindle|silk|playbook/i.test(ua) || (/macintosh/i.test(ua) && n.maxTouchPoints > 1) || (/android/i.test(ua) && !/mobile/i.test(ua)) ? 'tablette'
      : (n.userAgentData && n.userAgentData.mobile) || /mobi|iphone|ipod|android|windows phone/i.test(ua) ? 'telephone' : 'ordinateur';
    var url = 'https://latelier.melec-addict.fr/api/audience';
    var corps = SITE + '|' + location.pathname + '|' + visite + '|' + appareil;
    if (!(n.sendBeacon && n.sendBeacon(url, corps))) fetch(url, { method: 'POST', body: corps, keepalive: true, mode: 'no-cors' });
  } catch (e) { /* la mesure ne doit jamais gêner le site */ }
})();
