/* Espace enseignant — menu « Audience » (Établissement › Audience).
   Fréquentation des sites MELEC, mesurée sans cookie par audience.js (totaux anonymes par jour,
   site et page, fonction audience_resume réservée à l'enseignant avec Authenticator).
   Tableau de bord : cartes avec mini-courbe et tendance, courbes d'évolution par site,
   anneau de répartition, jours de la semaine, pages par visite, appareils (téléphone, tablette,
   ordinateur), origine des visites (pays, régions, départements) et pages les plus vues.
   Les données ne sont demandées qu'à l'ouverture du menu ou sur « Actualiser » : aucune
   interrogation en arrière-plan. */
(function () {
  'use strict';
  const root = document.getElementById('audienceView');
  if (!root) return;
  const SITES = [
    { id: 'atelier', nom: 'L’Atelier MELEC', court: 'L’Atelier', couleur: '#ff8a1e', url: 'https://latelier.melec-addict.fr' },
    { id: 'melec-addict', nom: 'MELEC-Addict', court: 'MELEC-Addict', couleur: '#f2cf4a', url: 'https://www.melec-addict.fr' },
    { id: 'habil-melec', nom: 'Habil-MELEC', court: 'Habil-MELEC', couleur: '#6ba9df', url: 'https://www.habil-melec.fr' },
    { id: 'carnet', nom: 'Carnet de compétences', court: 'Carnet', couleur: '#68b18b', url: 'https://carnet.habil-melec.fr' },
    { id: 'scimathtech', nom: 'SciMathTech', court: 'SciMathTech', couleur: '#c27ae0', url: 'https://scimathtech.melec-addict.fr' }
  ];
  const APPAREILS = [
    { id: 'telephone', nom: 'Téléphone', couleur: '#4fb3ff' }, { id: 'tablette', nom: 'Tablette', couleur: '#3fe08a' },
    { id: 'ordinateur', nom: 'Ordinateur', couleur: '#ffb347' }, { id: 'inconnu', nom: 'Non renseigné', couleur: '#5a7393' }
  ];
  const DEPARTEMENTS = Object.fromEntries(('01 Ain|02 Aisne|03 Allier|04 Alpes-de-Haute-Provence|05 Hautes-Alpes|06 Alpes-Maritimes|07 Ardèche|08 Ardennes|09 Ariège|10 Aube|11 Aude|12 Aveyron|13 Bouches-du-Rhône|14 Calvados|15 Cantal|16 Charente|17 Charente-Maritime|18 Cher|19 Corrèze|2A Corse-du-Sud|2B Haute-Corse|21 Côte-d’Or|22 Côtes-d’Armor|23 Creuse|24 Dordogne|25 Doubs|26 Drôme|27 Eure|28 Eure-et-Loir|29 Finistère|30 Gard|31 Haute-Garonne|32 Gers|33 Gironde|34 Hérault|35 Ille-et-Vilaine|36 Indre|37 Indre-et-Loire|38 Isère|39 Jura|40 Landes|41 Loir-et-Cher|42 Loire|43 Haute-Loire|44 Loire-Atlantique|45 Loiret|46 Lot|47 Lot-et-Garonne|48 Lozère|49 Maine-et-Loire|50 Manche|51 Marne|52 Haute-Marne|53 Mayenne|54 Meurthe-et-Moselle|55 Meuse|56 Morbihan|57 Moselle|58 Nièvre|59 Nord|60 Oise|61 Orne|62 Pas-de-Calais|63 Puy-de-Dôme|64 Pyrénées-Atlantiques|65 Hautes-Pyrénées|66 Pyrénées-Orientales|67 Bas-Rhin|68 Haut-Rhin|69 Rhône|70 Haute-Saône|71 Saône-et-Loire|72 Sarthe|73 Savoie|74 Haute-Savoie|75 Paris|76 Seine-Maritime|77 Seine-et-Marne|78 Yvelines|79 Deux-Sèvres|80 Somme|81 Tarn|82 Tarn-et-Garonne|83 Var|84 Vaucluse|85 Vendée|86 Vienne|87 Haute-Vienne|88 Vosges|89 Yonne|90 Territoire de Belfort|91 Essonne|92 Hauts-de-Seine|93 Seine-Saint-Denis|94 Val-de-Marne|95 Val-d’Oise|971 Guadeloupe|972 Martinique|973 Guyane|974 La Réunion|976 Mayotte').split('|').map(l => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)]));
  const VUES_LIEU = [{ id: 'pays', nom: 'Pays' }, { id: 'regions', nom: 'Régions' }, { id: 'departements', nom: 'Départements' }, { id: 'villes', nom: 'Villes' }];
  let nomsPays = null;
  try { nomsPays = new Intl.DisplayNames(['fr'], { type: 'region' }); } catch (e) { /* ancien navigateur */ }
  const nomPays = code => { if (!code) return 'Non déterminé'; try { return nomsPays?.of(code) || code; } catch (e) { return code; } };
  const drapeau = code => /^[A-Z]{2}$/.test(code || '') ? String.fromCodePoint(...[...code].map(c => 0x1f1a5 + c.charCodeAt(0))) : '🌐';
  const PERIODES = [{ jours: 7, nom: '7 jours' }, { jours: 30, nom: '30 jours' }, { jours: 365, nom: '12 mois' }];
  const JOURS_SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  let jours = 30, donnees = null, vueLieu = 'pays', focus = null; // focus : site affiché seul (vue détaillée)
  const caches = new Set(), cache = new Map();

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nombre = n => Number(n || 0).toLocaleString('fr-FR');
  const iso = d => d.toISOString().slice(0, 10);
  const somme = (p, ids) => ids.reduce((s, id) => s + p.v[id], 0);
  const visibles = () => focus ? SITES.filter(s => s.id === focus) : SITES.filter(s => !caches.has(s.id));
  // Lignes des courbes : un trait par site, ou visites et pages vues du site affiché seul.
  const lignes = () => { const f = SITES.find(s => s.id === focus); return f ? [{ id: 'visites', court: 'Visites', couleur: f.couleur }, { id: 'vues', court: 'Pages vues', couleur: '#e9f1fb' }] : visibles(); };
  const valeur = (p, id) => focus ? (id === 'vues' ? p.w[focus] : p.v[focus]) : p.v[id];

  // Totaux regroupés par jour (7 et 30 jours) ou par mois (12 mois), chaque période présente même vide.
  function periodes(data, n) {
    const depuis = new Date(data.depuis + 'T12:00:00Z'), cles = [];
    if (n > 60) {
      const d = new Date(Date.UTC(depuis.getUTCFullYear(), depuis.getUTCMonth(), 1));
      for (let i = 0; i < 13; i++) {
        cles.push({ cle: iso(d).slice(0, 7), nom: MOIS[d.getUTCMonth()] + (d.getUTCMonth() === 0 || i === 0 ? ' ' + String(d.getUTCFullYear()).slice(2) : ''), long: MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() });
        d.setUTCMonth(d.getUTCMonth() + 1);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const d = new Date(depuis.getTime() + i * 864e5);
        cles.push({ cle: iso(d), nom: d.getUTCDate() + (n <= 7 || d.getUTCDate() === 1 || i === 0 ? ' ' + MOIS[d.getUTCMonth()] : ''),
          long: JOURS_SEMAINE[(d.getUTCDay() + 6) % 7] + ' ' + d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()] });
      }
    }
    const index = new Map(cles.map((c, i) => [c.cle, i]));
    const valeurs = cles.map(() => Object.fromEntries(SITES.map(s => [s.id, 0]))), vues = cles.map(() => Object.fromEntries(SITES.map(s => [s.id, 0])));
    for (const j of data.jours) {
      const i = index.get(n > 60 ? j.jour.slice(0, 7) : j.jour);
      if (i !== undefined && j.site in valeurs[i]) { valeurs[i][j.site] += j.visites; vues[i][j.site] += j.vues; }
    }
    return cles.map((c, i) => ({ ...c, v: valeurs[i], w: vues[i] }));
  }

  // Moyenne des visites par jour de la semaine (lundi → dimanche), sur les jours de la période.
  function semaine(data) {
    const total = Array(7).fill(0), nb = Array(7).fill(0), ids = visibles().map(s => s.id);
    const depuis = new Date(data.depuis + 'T12:00:00Z'), fin = new Date();
    for (let d = new Date(depuis); d <= fin; d = new Date(d.getTime() + 864e5)) nb[(d.getUTCDay() + 6) % 7]++;
    for (const j of data.jours) if (ids.includes(j.site)) total[(new Date(j.jour + 'T12:00:00Z').getUTCDay() + 6) % 7] += j.visites;
    return total.map((t, i) => (nb[i] ? t / nb[i] : 0));
  }

  // Courbe lissée sans dépassement (interpolation monotone) : jamais sous zéro entre deux points.
  function lisse(points) {
    if (points.length < 2) return points.length ? `M${points[0][0]},${points[0][1]}` : '';
    const n = points.length, dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = points[i + 1][0] - points[i][0]; m[i] = (points[i + 1][1] - points[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
      if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const [x0, y0] = points[i], [x1, y1] = points[i + 1], h = dx[i] / 3;
      d += `C${(x0 + h).toFixed(1)},${(y0 + t[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    }
    return d;
  }
  // Graduation « ronde » : 4 intervalles de 1, 2, 2,5 ou 5 × 10ⁿ, toujours entiers.
  const echelle = max => { const brut = Math.max(1, max) / 4, p = Math.pow(10, Math.floor(Math.log10(brut))); return 4 * Math.max(1, (p >= 10 ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10]).find(m => m * p >= brut) * p); };

  function sparkline(valeurs, couleur, id) {
    const W = 120, H = 34, max = Math.max(1, ...valeurs), n = valeurs.length;
    const pts = valeurs.map((v, i) => [n > 1 ? (i / (n - 1)) * W : W / 2, H - 3 - (v / max) * (H - 6)]);
    const ligne = lisse(pts);
    return `<svg class="aud-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="sp-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${couleur}" stop-opacity=".45"/><stop offset="1" stop-color="${couleur}" stop-opacity="0"/></linearGradient></defs>
      <path d="${ligne}L${W},${H}L0,${H}Z" fill="url(#sp-${id})"/><path d="${ligne}" fill="none" stroke="${couleur}" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function tendance(actuel, avant) {
    if (!avant && !actuel) return '<span class="aud-tend aud-neutre">—</span>';
    if (!avant) return '<span class="aud-tend aud-hausse" title="Aucune visite sur la période précédente">nouveau</span>';
    const p = Math.round(((actuel - avant) / avant) * 100);
    const cls = p > 0 ? 'aud-hausse' : p < 0 ? 'aud-baisse' : 'aud-neutre';
    return `<span class="aud-tend ${cls}" title="Par rapport à la période précédente (${nombre(avant)} visites)">${p > 0 ? '▲ +' : p < 0 ? '▼ ' : '= '}${p}&nbsp;%</span>`;
  }

  function courbes(series) {
    const W = 1000, H = 260, bas = 26, haut = 14, gauche = 44, droite = 12, sites = lignes();
    const max = echelle(Math.max(0, ...series.flatMap(p => sites.map(s => valeur(p, s.id)))));
    const n = series.length, x = i => gauche + (n > 1 ? (i / (n - 1)) * (W - gauche - droite) : (W - gauche - droite) / 2);
    const y = v => H - bas - (v / max) * (H - bas - haut);
    let svg = '<defs>' + sites.map(s => `<linearGradient id="cb-${s.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.couleur}" stop-opacity=".32"/><stop offset="1" stop-color="${s.couleur}" stop-opacity="0"/></linearGradient>`).join('') + '</defs>';
    for (const f of [0, 0.25, 0.5, 0.75, 1]) svg += `<line x1="${gauche}" x2="${W - droite}" y1="${y(max * f)}" y2="${y(max * f)}" class="${f ? 'aud-grille' : 'aud-axe'}"/>` + (f ? `<text x="${gauche - 8}" y="${y(max * f) + 4}" text-anchor="end">${nombre(Math.round(max * f))}</text>` : '');
    const pasEtiquette = Math.ceil(n / 12);
    series.forEach((p, i) => { if (i % pasEtiquette === 0) svg += `<text x="${x(i)}" y="${H - 7}" text-anchor="middle">${esc(p.nom)}</text>`; });
    for (const s of sites) {
      const ligne = lisse(series.map((p, i) => [x(i), y(valeur(p, s.id))]));
      svg += `<path d="${ligne}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="url(#cb-${s.id})"/>`;
      svg += `<path d="${ligne}" class="aud-ligne" stroke="${s.couleur}"/>`;
    }
    svg += `<line class="aud-guide" x1="0" x2="0" y1="${haut}" y2="${H - bas}" visibility="hidden"/>`;
    svg += sites.map(s => `<circle class="aud-point" data-site="${s.id}" r="4.5" fill="${s.couleur}" visibility="hidden"/>`).join('');
    return `<div class="aud-courbe" data-n="${n}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution des visites par ${jours > 60 ? 'mois' : 'jour'} et par site">${svg}</svg><div class="aud-bulle" hidden></div></div>`;
  }

  // Anneau : parts = [{ nom, couleur, valeur }] ; total affiché au centre avec sa légende.
  function anneau(parts, total, legende = 'visites', titre = 'Répartition des visites par site') {
    const R = 70, r = 46, C = 90;
    if (!total) return `<svg class="aud-anneau" viewBox="0 0 180 180" aria-hidden="true"><circle cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="#1e4569" stroke-width="${R - r}"/><text x="${C}" y="${C + 6}" text-anchor="middle" class="aud-anneau-total">0</text></svg>`;
    let a = -Math.PI / 2, arcs = '';
    for (const s of parts) {
      const v = s.valeur;
      if (!v) continue;
      // Une seule part à 100 % : un anneau entier (un arc de 360° ne se dessine pas).
      if (v === total) { arcs += `<circle cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="${s.couleur}" stroke-width="${R - r}"><title>${esc(s.nom)} : 100 %</title></circle>`; continue; }
      const b = a + (v / total) * Math.PI * 2, grand = b - a > Math.PI ? 1 : 0;
      const p = (rad, ang) => `${(C + rad * Math.cos(ang)).toFixed(2)},${(C + rad * Math.sin(ang)).toFixed(2)}`;
      arcs += `<path d="M${p(R, a)}A${R},${R} 0 ${grand} 1 ${p(R, b)}L${p(r, b)}A${r},${r} 0 ${grand} 0 ${p(r, a)}Z" fill="${s.couleur}"><title>${esc(s.nom)} : ${Math.round((v / total) * 100)} %</title></path>`;
      a = b;
    }
    return `<svg class="aud-anneau" viewBox="0 0 180 180" role="img" aria-label="${esc(titre)}">${arcs}
      <text x="${C}" y="${C + 4}" text-anchor="middle" class="aud-anneau-total">${nombre(total)}</text><text x="${C}" y="${C + 22}" text-anchor="middle" class="aud-anneau-legende">${esc(legende)}</text></svg>`;
  }

  function histogramme(moyennes) {
    const W = 420, H = 190, bas = 24, haut = 18, max = Math.max(0.1, ...moyennes), larg = W / 7, barre = larg * 0.56;
    let svg = '<defs><linearGradient id="aud-hj" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb3ff"/><stop offset="1" stop-color="#1e4569"/></linearGradient></defs>';
    moyennes.forEach((v, i) => {
      const h = (v / max) * (H - bas - haut), x = i * larg + (larg - barre) / 2, top = H - bas - h;
      svg += `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${barre.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="4" fill="url(#aud-hj)"${v === max && v > 0 ? ' class="aud-pic"' : ''}><title>${JOURS_SEMAINE[i]} : ${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} visites en moyenne</title></rect>`;
      if (v > 0) svg += `<text x="${(x + barre / 2).toFixed(1)}" y="${(top - 5).toFixed(1)}" text-anchor="middle" class="aud-val">${v.toLocaleString('fr-FR', { maximumFractionDigits: v < 10 ? 1 : 0 })}</text>`;
      svg += `<text x="${(x + barre / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${JOURS_SEMAINE[i]}</text>`;
    });
    return `<svg class="aud-semaine" viewBox="0 0 ${W} ${H}" role="img" aria-label="Visites moyennes par jour de la semaine">${svg}</svg>`;
  }

  // Classement des origines (pays, régions, départements ou villes) pour les sites affichés.
  function classementLieux(lieux, vue, ids) {
    const groupes = new Map();
    for (const l of lieux) {
      if (!ids.includes(l.site)) continue;
      let cle, nom, code = l.pays;
      if (vue === 'pays') { cle = l.pays; nom = nomPays(l.pays); }
      else if (vue === 'regions') { if (!l.pays) continue; cle = l.pays + '|' + l.region; nom = l.region ? (l.region === '(autres)' ? 'Autres régions' : l.region) + (l.pays === 'FR' ? '' : ' (' + nomPays(l.pays) + ')') : nomPays(l.pays) + ' (région non déterminée)'; }
      else if (vue === 'villes') { if (!l.ville) continue; cle = l.pays + '|' + l.ville; nom = l.ville + (l.pays === 'FR' ? '' : ' (' + nomPays(l.pays) + ')'); }
      else { if (!l.departement) continue; cle = l.departement; nom = l.departement + ' · ' + (DEPARTEMENTS[l.departement] || ''); }
      const g = groupes.get(cle) || { nom, code, visites: 0, vues: 0 };
      g.visites += l.visites; g.vues += l.vues; groupes.set(cle, g);
    }
    return [...groupes.values()].sort((a, b) => b.visites - a.visites || b.vues - a.vues);
  }

  function blocsProfils(data) {
    const ids = visibles().map(s => s.id), appareils = (data.appareils || []).filter(a => ids.includes(a.site)), lieux = data.lieux || [];
    const parType = APPAREILS.map(a => ({ ...a, valeur: appareils.filter(x => x.appareil === a.id).reduce((t, x) => t + x.visites, 0) })).filter(a => a.valeur);
    const total = parType.reduce((t, a) => t + a.valeur, 0);
    if (!total && !lieux.length) return '<p class="aud-vide">Appareils et origine des visites : mesurés depuis le 7 décembre 2026, ils apparaîtront au fil des prochaines visites.</p>';
    const classement = classementLieux(lieux, vueLieu, ids), totalLieux = classement.reduce((t, g) => t + g.visites, 0), max = Math.max(1, ...classement.map(g => g.visites));
    const nbPays = new Set(lieux.filter(l => ids.includes(l.site) && l.pays).map(l => l.pays)).size;
    return `<div class="aud-grille2 aud-grille-profils">
        <div class="aud-bloc aud-repartition"><h3 class="aud-titre">Appareils utilisés</h3>
          ${anneau(parType, total, 'visites', 'Visites par type d’appareil')}
          <ul class="aud-parts">${parType.map(a => `<li style="--aud:${a.couleur}"><i></i>${esc(a.nom)}<b>${Math.round((a.valeur / total) * 100)}&nbsp;%</b></li>`).join('')}</ul></div>
        <div class="aud-bloc aud-lieux"><div class="aud-bloc-tete"><h3 class="aud-titre">Origine des visites <small>(${nbPays} pays)</small></h3>
          <div class="aud-legende" role="group" aria-label="Niveau de détail">${VUES_LIEU.map(v => `<button type="button" class="aud-lieu-vue${v.id === vueLieu ? ' actif' : ''}" data-vue="${v.id}" aria-pressed="${v.id === vueLieu}">${v.nom}</button>`).join('')}</div></div>
          ${classement.length ? `<ol class="aud-classement">${classement.slice(0, 12).map(g => `<li><span class="aud-drapeau" aria-hidden="true">${drapeau(g.code)}</span><span class="aud-lieu-nom">${esc(g.nom)}</span><span class="aud-lieu-barre"><b style="width:${Math.max(3, Math.round((g.visites / max) * 100))}%"></b></span><em>${nombre(g.visites)}</em><small>${totalLieux ? Math.round((g.visites / totalLieux) * 100) : 0}&nbsp;%</small></li>`).join('')}</ol>`
            : '<p class="teach-help">Aucune origine connue à ce niveau de détail pour l’instant.</p>'}
          ${vueLieu === 'departements' ? '<p class="teach-help aud-note">Départements (France et outre-mer) : estimation approximative, à lire comme une tendance.</p>' : ''}
          ${vueLieu === 'villes' ? '<p class="teach-help aud-note">Villes : celle du fournisseur d’accès, souvent la grande ville la plus proche ; mesurées depuis le 7 décembre 2026 au soir.</p>' : ''}</div>
      </div>`;
  }

  function afficher(data) {
    donnees = data;
    const series = periodes(data, jours), precedent = data.precedent || {};
    const totaux = Object.fromEntries(SITES.map(s => [s.id, { vues: 0, visites: 0 }]));
    for (const j of data.jours) if (totaux[j.site]) { totaux[j.site].vues += j.vues; totaux[j.site].visites += j.visites; }
    const vis = visibles(), site = SITES.find(s => s.id === focus);
    const tout = { vues: vis.reduce((t, s) => t + totaux[s.id].vues, 0), visites: vis.reduce((t, s) => t + totaux[s.id].visites, 0) };
    const toutAvant = vis.reduce((t, s) => t + (precedent[s.id]?.visites || 0), 0);
    const vide = !data.jours.length;
    const carte = (s, t, avant, valeurs, cls = '') => `<div class="aud-carte ${cls}" style="--aud:${s.couleur}"${s.id !== 'tout' ? ` data-site="${s.id}"` : ''}>
        <span class="aud-nom">${s.id !== 'tout' ? '<i></i>' : ''}${esc(s.nom)}</span>
        <div class="aud-chiffre"><strong>${nombre(t.visites)}</strong>${tendance(t.visites, avant)}</div>
        <small>visites · ${nombre(t.vues)} pages vues</small>${sparkline(valeurs, s.couleur, s.id)}</div>`;
    root.innerHTML = `<section class="teach-card aud">
      <div class="aud-tete">
        <div><h2>Audience des sites</h2>
        <p class="teach-help">Visites et pages vues, mesurées sans cookie ni donnée personnelle.</p></div>
        <div class="aud-actions" role="group" aria-label="Période">
          ${PERIODES.map(p => `<button type="button" class="aud-periode${p.jours === jours ? ' actif' : ''}" data-jours="${p.jours}" aria-pressed="${p.jours === jours}">${p.nom}</button>`).join('')}
          <button type="button" class="aud-actualiser" title="Actualiser">↻ Actualiser</button>
        </div>
      </div>
      <div class="aud-vues" role="group" aria-label="Site affiché">
        <button type="button" class="aud-focus${focus ? '' : ' actif'}" data-focus="" aria-pressed="${!focus}">Tous les sites</button>
        ${SITES.map(s => `<button type="button" class="aud-focus${focus === s.id ? ' actif' : ''}" data-focus="${s.id}" style="--aud:${s.couleur}" aria-pressed="${focus === s.id}"><i></i>${esc(s.court)}</button>`).join('')}
      </div>
      <div class="aud-cartes">${site ? (() => {
        // Vue d'un seul site : visites, pages vues, pages par visite, part dans l'ensemble des sites.
        const t = totaux[site.id], tousSites = SITES.reduce((x, s2) => x + totaux[s2.id].visites, 0);
        const fiche = (nom, valeurTexte, avantTexte, sousTitre, valeurs, couleur, cls = '') => `<div class="aud-carte ${cls}" style="--aud:${couleur}">
          <span class="aud-nom"><i></i>${esc(nom)}</span><div class="aud-chiffre"><strong>${valeurTexte}</strong>${avantTexte}</div>
          <small>${sousTitre}</small>${valeurs ? sparkline(valeurs, couleur, site.id + nom.length) : '<span class="aud-spark-vide"></span>'}</div>`;
        return fiche('Visites', nombre(t.visites), tendance(t.visites, precedent[site.id]?.visites || 0), esc(site.nom), series.map(p => p.v[site.id]), site.couleur, 'aud-total')
          + fiche('Pages vues', nombre(t.vues), tendance(t.vues, precedent[site.id]?.vues || 0), 'toutes pages confondues', series.map(p => p.w[site.id]), '#e9f1fb')
          + fiche('Pages par visite', t.visites ? (t.vues / t.visites).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : '—', '', 'plus c’est haut, plus on explore', null, '#3fe08a')
          + fiche('Part des visites', tousSites ? Math.round((t.visites / tousSites) * 100) + '&nbsp;%' : '—', '', 'de l’ensemble des sites MELEC', null, '#f2cf4a');
      })() : `
        ${carte({ id: 'tout', nom: 'Tous les sites', couleur: '#e9f1fb' }, tout, toutAvant, series.map(p => somme(p, vis.map(s => s.id))), 'aud-total')}
        ${SITES.map(s => carte(s, totaux[s.id], precedent[s.id]?.visites || 0, series.map(p => p.v[s.id]), caches.has(s.id) ? 'aud-off' : '')).join('')}`}
      </div>
      ${vide ? '<p class="aud-vide">Aucune visite enregistrée sur cette période pour l’instant. Les chiffres apparaissent au fil des visites des cinq sites.</p>' : `
      <div class="aud-grille2">
        <div class="aud-bloc"><div class="aud-bloc-tete"><h3 class="aud-titre">Évolution des visites</h3>
          <div class="aud-legende">${site ? lignes().map(l => `<span class="aud-leg" style="--aud:${l.couleur}"><i></i>${esc(l.court)}</span>`).join('') : SITES.map(s => `<button type="button" class="aud-leg${caches.has(s.id) ? ' off' : ''}" data-site="${s.id}" style="--aud:${s.couleur}" aria-pressed="${!caches.has(s.id)}" title="Afficher ou masquer ${esc(s.nom)}"><i></i>${esc(s.court)}</button>`).join('')}</div></div>
          ${courbes(series)}</div>
        ${(() => {
          // Vue d'un site : sa part face aux autres sites ; sinon répartition entre les sites affichés.
          const parts = site ? [{ nom: site.court, couleur: site.couleur, valeur: totaux[site.id].visites }, { nom: 'Autres sites MELEC', couleur: '#1e4569', valeur: SITES.reduce((x, s2) => x + (s2.id === site.id ? 0 : totaux[s2.id].visites), 0) }]
            : vis.map(s => ({ nom: s.court, couleur: s.couleur, valeur: totaux[s.id].visites }));
          const total = parts.reduce((x, q) => x + q.valeur, 0);
          return `<div class="aud-bloc aud-repartition"><h3 class="aud-titre">${site ? 'Part dans les visites MELEC' : 'Répartition des visites'}</h3>
          ${anneau(parts, total, 'visites', site ? 'Part du site dans les visites MELEC' : 'Répartition des visites par site')}
          <ul class="aud-parts">${parts.map(q => `<li style="--aud:${q.couleur}"><i></i>${esc(q.nom)}<b>${total ? Math.round((q.valeur / total) * 100) : 0}&nbsp;%</b></li>`).join('')}</ul></div>`;
        })()}
      </div>
      <div class="aud-grille2 aud-grille-egale">
        <div class="aud-bloc"><h3 class="aud-titre">Jour de la semaine <small>(moyenne des visites)</small></h3>${histogramme(semaine(data))}</div>
        <div class="aud-bloc"><h3 class="aud-titre">Pages vues par visite</h3>
          <div class="aud-jauges">${(() => {
            const ratios = SITES.map(s => totaux[s.id].visites ? totaux[s.id].vues / totaux[s.id].visites : 0), m = Math.max(1, ...ratios);
            return SITES.map((s, i) => `<div class="aud-jauge" style="--aud:${s.couleur}"><span><i></i>${esc(s.court)}</span><div><b style="width:${Math.round((ratios[i] / m) * 100)}%"></b></div><em>${ratios[i].toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</em></div>`).join('');
          })()}</div>
          <p class="teach-help">Plus le chiffre est élevé, plus les visiteurs consultent de pages à chaque visite.</p></div>
      </div>
      ${blocsProfils(data)}
      <h3 class="aud-titre">Pages les plus vues</h3>
      <div class="aud-pages">${vis.map(s => {
        const pages = data.pages.filter(p => p.site === s.id);
        if (!pages.length) return '';
        const max = Math.max(...pages.map(p => p.vues));
        return `<div class="aud-site" style="--aud:${s.couleur}"><h4><i></i>${esc(s.nom)}</h4><ol>${pages.map(p => `<li><a href="${esc(s.url + (p.page.startsWith('/') ? p.page.replace(/…/g, '') : '/'))}" target="_blank" rel="noopener">${esc(p.page)}</a><span class="aud-barre" style="width:${Math.max(4, Math.round(p.vues / max * 100))}%"></span><b>${nombre(p.vues)}</b></li>`).join('')}</ol></div>`;
      }).join('')}</div>`}
      <p class="teach-help aud-note">Une visite = une ouverture du site dans un onglet ; chaque page chargée compte une page vue. Tendance : comparaison avec la période précédente de même durée. Vos propres passages sont comptés. Les navigateurs qui demandent à ne pas être suivis ne sont pas comptés. Origine estimée par Cloudflare au moment de la visite, sans garder l’adresse IP : le pays est fiable, la région l’est moins, le département et la ville sont approximatifs (ceux du fournisseur d’accès). Totaux conservés 13 mois.</p>
    </section>`;
    brancherCourbe(series);
  }

  // Survol de la courbe : ligne verticale, points et bulle avec le détail de la période.
  function brancherCourbe(series) {
    const boite = root.querySelector('.aud-courbe');
    if (!boite) return;
    const svg = boite.querySelector('svg'), bulle = boite.querySelector('.aud-bulle'), guide = svg.querySelector('.aud-guide');
    const W = 1000, H = 260, bas = 26, haut = 14, gauche = 44, droite = 12, n = series.length, sites = lignes();
    const max = echelle(Math.max(0, ...series.flatMap(p => sites.map(s => valeur(p, s.id)))));
    const x = i => gauche + (n > 1 ? (i / (n - 1)) * (W - gauche - droite) : (W - gauche - droite) / 2);
    const y = v => H - bas - (v / max) * (H - bas - haut);
    const cacher = () => { bulle.hidden = true; guide.setAttribute('visibility', 'hidden'); svg.querySelectorAll('.aud-point').forEach(c => c.setAttribute('visibility', 'hidden')); };
    svg.addEventListener('pointermove', event => {
      const r = svg.getBoundingClientRect(), vx = ((event.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.round(((vx - gauche) / (W - gauche - droite)) * (n - 1))));
      const p = series[i];
      guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.setAttribute('visibility', 'visible');
      svg.querySelectorAll('.aud-point').forEach(c => { c.setAttribute('cx', x(i)); c.setAttribute('cy', y(valeur(p, c.dataset.site))); c.setAttribute('visibility', 'visible'); });
      bulle.innerHTML = `<strong>${esc(p.long)}</strong>${sites.map(s => `<span style="--aud:${s.couleur}"><i></i>${esc(s.court)}<b>${nombre(valeur(p, s.id))}</b></span>`).join('')}${focus ? '' : `<span class="aud-bulle-total">Total<b>${nombre(somme(p, sites.map(s => s.id)))}</b></span>`}`;
      bulle.hidden = false;
      const px = (x(i) / W) * r.width, droiteBulle = px > r.width * 0.62;
      bulle.style.left = droiteBulle ? '' : `${px + 14}px`;
      bulle.style.right = droiteBulle ? `${r.width - px + 14}px` : '';
    });
    svg.addEventListener('pointerleave', cacher);
  }

  async function charger(forcer) {
    const n = jours;
    if (!forcer && cache.has(n)) { afficher(cache.get(n)); return; }
    if (!root.querySelector('.aud')) root.innerHTML = '<div class="teach-card">Chargement de l’audience…</div>';
    root.querySelector('.aud')?.classList.add('aud-charge');
    try {
      const data = await window.MelecPortal.rest('rpc/audience_resume', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_jours: n }) });
      cache.set(n, data);
      if (n === jours && !root.classList.contains('hidden')) afficher(data);
    } catch (error) {
      root.innerHTML = `<div class="teach-card"><h2>Audience des sites</h2><p>Lecture impossible : ${esc(error.message || error)}</p><button type="button" class="aud-actualiser">Réessayer</button></div>`;
    }
  }

  root.addEventListener('click', event => {
    const periode = event.target.closest('.aud-periode');
    const site = event.target.closest('.aud-leg, .aud-carte[data-site]');
    const lieu = event.target.closest('.aud-lieu-vue');
    const choix = event.target.closest('.aud-focus');
    if (choix) { focus = choix.dataset.focus || null; if (donnees) afficher(donnees); return; }
    const fiche = event.target.closest('.aud-carte[data-site]');
    if (fiche && !focus) { focus = fiche.dataset.site; if (donnees) afficher(donnees); return; }
    if (lieu) { vueLieu = lieu.dataset.vue; if (donnees) afficher(donnees); return; }
    if (periode) { jours = Number(periode.dataset.jours); charger(false); }
    else if (site) {
      // Légende ou carte : masque ou réaffiche un site dans les graphiques (au moins un reste affiché).
      const id = site.dataset.site;
      if (caches.has(id)) caches.delete(id); else if (caches.size < SITES.length - 1) caches.add(id);
      if (donnees) afficher(donnees);
    } else if (event.target.closest('.aud-actualiser')) charger(true);
  });
  // Chargement à l'ouverture du menu ; les chiffres déjà lus sont réutilisés pendant 5 minutes.
  let ouvert = false, lu = 0;
  new MutationObserver(() => {
    const visible = !root.classList.contains('hidden');
    if (visible && !ouvert) { if (Date.now() - lu > 300000) { cache.clear(); lu = Date.now(); } charger(false); }
    ouvert = visible;
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  // Code chargé à l'ouverture du menu : la vue est déjà visible, on lit les chiffres tout de suite.
  if (!root.classList.contains('hidden')) { ouvert = true; lu = Date.now(); charger(false); }
  window.MelecAudience = { periodes, semaine, lisse, classementLieux, SITES };
})();
