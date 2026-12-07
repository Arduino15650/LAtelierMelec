/* Espace enseignant — menu « Audience » (Établissement › Audience).
   Fréquentation des sites MELEC, mesurée sans cookie par audience.js (totaux anonymes par jour,
   site et page, fonction audience_resume réservée à l'enseignant avec Authenticator).
   Les données ne sont demandées qu'à l'ouverture du menu ou sur « Actualiser » : aucune
   interrogation en arrière-plan. */
(function () {
  'use strict';
  const root = document.getElementById('audienceView');
  if (!root) return;
  const SITES = [
    { id: 'atelier', nom: 'L’Atelier MELEC', couleur: '#ff8a1e', url: 'https://latelier.melec-addict.fr' },
    { id: 'melec-addict', nom: 'MELEC-Addict', couleur: '#f2cf4a', url: 'https://www.melec-addict.fr' },
    { id: 'habil-melec', nom: 'Habil-MELEC', couleur: '#6ba9df', url: 'https://www.habil-melec.fr' },
    { id: 'carnet', nom: 'Carnet de compétences', couleur: '#68b18b', url: 'https://carnet.habil-melec.fr' }
  ];
  const PERIODES = [{ jours: 7, nom: '7 jours' }, { jours: 30, nom: '30 jours' }, { jours: 365, nom: '12 mois' }];
  let jours = 30;
  const cache = new Map();

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nombre = n => Number(n || 0).toLocaleString('fr-FR');
  const iso = d => d.toISOString().slice(0, 10);
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  // Regroupe les totaux par jour (7 et 30 jours) ou par mois (12 mois), chaque période étant présente même vide.
  function periodes(data, n) {
    const depuis = new Date(data.depuis + 'T12:00:00Z'), cles = [];
    if (n > 60) {
      const d = new Date(Date.UTC(depuis.getUTCFullYear(), depuis.getUTCMonth(), 1));
      for (let i = 0; i < 13; i++) {
        const cle = iso(d).slice(0, 7);
        cles.push({ cle, nom: MOIS[d.getUTCMonth()] + (d.getUTCMonth() === 0 || i === 0 ? ' ' + String(d.getUTCFullYear()).slice(2) : '') });
        d.setUTCMonth(d.getUTCMonth() + 1);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const d = new Date(depuis.getTime() + i * 864e5);
        cles.push({ cle: iso(d), nom: d.getUTCDate() + (n <= 7 || d.getUTCDate() === 1 || i === 0 ? ' ' + MOIS[d.getUTCMonth()] : '') });
      }
    }
    const index = new Map(cles.map((c, i) => [c.cle, i]));
    const valeurs = cles.map(() => Object.fromEntries(SITES.map(s => [s.id, 0])));
    for (const j of data.jours) {
      const i = index.get(n > 60 ? j.jour.slice(0, 7) : j.jour);
      if (i !== undefined && j.site in valeurs[i]) valeurs[i][j.site] += j.visites;
    }
    return cles.map((c, i) => ({ ...c, v: valeurs[i] }));
  }

  function graphique(series) {
    const W = 1000, H = 230, bas = 22, haut = 10, gauche = 40;
    const max = Math.max(1, ...series.map(p => SITES.reduce((s, x) => s + p.v[x.id], 0)));
    const pas = Math.pow(10, Math.floor(Math.log10(max))), echelle = Math.ceil(max / pas) * pas;
    const larg = (W - gauche) / series.length, barre = Math.max(2, Math.min(28, larg * 0.7));
    const y = v => H - bas - (v / echelle) * (H - bas - haut);
    const etiquettes = Math.ceil(series.length / 12);
    let svg = `<line x1="${gauche}" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="aud-axe"/>`;
    for (const v of [echelle / 2, echelle]) svg += `<line x1="${gauche}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="aud-grille"/><text x="${gauche - 6}" y="${y(v) + 4}" text-anchor="end">${nombre(v)}</text>`;
    series.forEach((p, i) => {
      const x = gauche + i * larg + (larg - barre) / 2;
      let base = 0;
      const total = SITES.reduce((s, x2) => s + p.v[x2.id], 0);
      svg += `<g><title>${esc(p.nom)} : ${nombre(total)} visite${total > 1 ? 's' : ''}${SITES.filter(s => p.v[s.id]).map(s => '\n' + s.nom + ' : ' + nombre(p.v[s.id])).join('')}</title>`;
      for (const s of SITES) {
        const v = p.v[s.id];
        if (!v) continue;
        svg += `<rect x="${x.toFixed(1)}" y="${y(base + v).toFixed(1)}" width="${barre.toFixed(1)}" height="${(y(base) - y(base + v)).toFixed(1)}" fill="${s.couleur}"/>`;
        base += v;
      }
      svg += `<rect x="${(gauche + i * larg).toFixed(1)}" y="${haut}" width="${larg.toFixed(1)}" height="${H - bas - haut}" fill="transparent"/></g>`;
      if (i % etiquettes === 0) svg += `<text x="${(x + barre / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(p.nom)}</text>`;
    });
    return `<svg class="aud-graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="Visites par ${jours > 60 ? 'mois' : 'jour'} et par site">${svg}</svg>`;
  }

  function afficher(data) {
    const totaux = Object.fromEntries(SITES.map(s => [s.id, { vues: 0, visites: 0 }]));
    for (const j of data.jours) if (totaux[j.site]) { totaux[j.site].vues += j.vues; totaux[j.site].visites += j.visites; }
    const tout = SITES.reduce((t, s) => ({ vues: t.vues + totaux[s.id].vues, visites: t.visites + totaux[s.id].visites }), { vues: 0, visites: 0 });
    const vide = !data.jours.length;
    root.innerHTML = `<section class="teach-card aud">
      <div class="aud-tete">
        <div><h2>Audience des sites</h2>
        <p class="teach-help">Visites et pages vues, mesurées sans cookie ni donnée personnelle.</p></div>
        <div class="aud-actions" role="group" aria-label="Période">
          ${PERIODES.map(p => `<button type="button" class="aud-periode${p.jours === jours ? ' actif' : ''}" data-jours="${p.jours}" aria-pressed="${p.jours === jours}">${p.nom}</button>`).join('')}
          <button type="button" class="aud-actualiser" title="Actualiser">↻ Actualiser</button>
        </div>
      </div>
      <div class="aud-cartes">
        <div class="aud-carte aud-total"><span class="aud-nom">Tous les sites</span><strong>${nombre(tout.visites)}</strong><small>visites · ${nombre(tout.vues)} pages vues</small></div>
        ${SITES.map(s => `<div class="aud-carte" style="--aud:${s.couleur}"><span class="aud-nom"><i></i>${esc(s.nom)}</span><strong>${nombre(totaux[s.id].visites)}</strong><small>visites · ${nombre(totaux[s.id].vues)} pages vues</small></div>`).join('')}
      </div>
      ${vide ? '<p class="aud-vide">Aucune visite enregistrée sur cette période pour l’instant. La mesure démarre dès la publication de la mise à jour sur chaque site.</p>' : `
      <h3 class="aud-titre">Visites par ${jours > 60 ? 'mois' : 'jour'}</h3>
      ${graphique(periodes(data, jours))}
      <h3 class="aud-titre">Pages les plus vues</h3>
      <div class="aud-pages">${SITES.map(s => {
        const pages = data.pages.filter(p => p.site === s.id);
        if (!pages.length) return '';
        const max = Math.max(...pages.map(p => p.vues));
        return `<div class="aud-site" style="--aud:${s.couleur}"><h4><i></i>${esc(s.nom)}</h4><ol>${pages.map(p => `<li><a href="${esc(s.url + (p.page.startsWith('/') ? p.page.replace(/…/g, '') : '/'))}" target="_blank" rel="noopener">${esc(p.page)}</a><span class="aud-barre" style="width:${Math.max(4, Math.round(p.vues / max * 100))}%"></span><b>${nombre(p.vues)}</b></li>`).join('')}</ol></div>`;
      }).join('')}</div>`}
      <p class="teach-help aud-note">Une visite = une ouverture du site dans un onglet ; chaque page chargée compte une page vue. Vos propres passages sont comptés. Les navigateurs qui demandent à ne pas être suivis ne sont pas comptés. Totaux conservés 13 mois.</p>
    </section>`;
  }

  async function charger(forcer) {
    const n = jours;
    if (!forcer && cache.has(n)) { afficher(cache.get(n)); return; }
    if (!root.querySelector('.aud')) root.innerHTML = '<div class="teach-card">Chargement de l’audience…</div>';
    root.querySelector('.aud')?.classList.add('aud-charge');
    const api = window.MelecPortal;
    try {
      const data = await api.rest('rpc/audience_resume', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_jours: n }) });
      cache.set(n, data);
      if (n === jours && !root.classList.contains('hidden')) afficher(data);
    } catch (error) {
      root.innerHTML = `<div class="teach-card"><h2>Audience des sites</h2><p>Lecture impossible : ${esc(error.message || error)}</p><button type="button" class="aud-actualiser">Réessayer</button></div>`;
    }
  }

  root.addEventListener('click', event => {
    const periode = event.target.closest('.aud-periode');
    if (periode) { jours = Number(periode.dataset.jours); charger(false); }
    else if (event.target.closest('.aud-actualiser')) charger(true);
  });
  // Chargement à l'ouverture du menu ; les chiffres déjà lus sont réutilisés pendant 5 minutes.
  let ouvert = false, lu = 0;
  new MutationObserver(() => {
    const visible = !root.classList.contains('hidden');
    if (visible && !ouvert) { const ancien = Date.now() - lu > 300000; if (ancien) cache.clear(); lu = ancien ? Date.now() : lu; charger(false); }
    ouvert = visible;
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  window.MelecAudience = { periodes, SITES };
})();
