/* L'Atelier MELEC · Mes outils : import d'un CV ou d'une lettre existants (PDF ou Word .docx).
   Le fichier est lu dans le navigateur (rien n'est envoyé à un serveur) : on en tire les lignes de texte,
   puis on reconnaît les rubriques (identité, profil, expériences, formation, compétences, langues…) ou les
   parties de la lettre. La lecture est approchée : l'élève relit et complète ensuite dans l'éditeur. */
(function () {
  'use strict';

  // ───── Outils de texte ─────
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[’']/g, "'").replace(/&/g, ' et ').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const clean = s => String(s || '').replace(/ /g, ' ').replace(/[​﻿]/g, '').replace(/\s+/g, ' ').trim();
  const BULLET = /^\s*(?:[•\-–—▪▫►▸●○◦*✓✔→➢➤■□◆♦·]|\d{1,2}[.)])\s+/;
  const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
  const PHONE = /(?:(?:\+|00)33\s?\(?0?\)?\s?|0)[1-9](?:[\s.\-]?\d{2}){4}/;
  const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\blinkedin\.com\/\S+/i;
  const CITY = /\b(\d{5})\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ'’\- ]{1,40}?)(?:\s*(?:,|\||$|\(|·|–|-\s))/;
  const STREET = /\b\d{1,4}\s?(?:bis|ter)?,?\s+(?:rue|avenue|av\.?|boulevard|bd|chemin|all[ée]e|place|impasse|route|cours|quai|r[ée]sidence|square|lotissement|lot\.?|hameau|cit[ée]|sentier|voie|esplanade)\b/i;
  const MONTHS = 'été|ete|hiver|printemps|automne|janvier|janv|jan|fevrier|février|fevr|févr|fev|fév|mars|avril|avr|mai|juin|juillet|juil|aout|août|septembre|sept|sep|octobre|oct|novembre|nov|decembre|décembre|dec|déc';
  const DT = `(?:(?:${MONTHS})\\.?\\s+(?:19|20)\\d{2}|\\d{1,2}\\s*[/.]\\s*(?:19|20)\\d{2}|(?:19|20)\\d{2})`;
  const NOW = "aujourd['’]hui|en cours|actuellement|pr[ée]sent|maintenant|ce jour|à ce jour";
  const RANGE = new RegExp(`(?:depuis\\s+(${DT})|(?:de\\s+|du\\s+)?(${DT})(?:\\s*(?:-|–|—|à|au|a|>|→)\\s*(${DT}|${NOW}))?)`, 'i');

  // ───── Rubriques reconnues (titres usuels des CV, normalisés sans accents) ─────
  const HEADINGS = [
    ['profil', ['profil', 'profil professionnel', 'a propos', 'a propos de moi', 'presentation', 'objectif', 'objectif professionnel', 'resume', 'qui suis je', 'mon profil', 'projet professionnel', 'mon projet', 'summary', 'profile']],
    ['experiences', ['experiences professionnelles', 'experience professionnelle', 'experiences', 'experience', 'parcours professionnel', 'stages', 'stage', 'emplois', 'experiences en entreprise', 'pfmp', 'periodes de formation en milieu professionnel', 'work experience']],
    ['formation', ['formation', 'formations', 'diplomes', 'diplome', 'etudes', 'scolarite', 'cursus', 'parcours scolaire', 'education', 'diplomes et formations', 'formation et diplomes', 'parcours de formation']],
    ['projets', ['projets', 'realisations', 'projets realises', 'chef d oeuvre', "chef d'oeuvre"]],
    ['engagement', ['benevolat', 'engagements', 'engagement', 'vie associative', 'activites extra scolaires', 'activites associatives']],
    ['habilitations', ['habilitations', 'habilitation', 'certifications', 'habilitations et certifications', 'certificats', 'habilitations electriques']],
    ['logiciels', ['logiciels', 'informatique', 'outils', 'logiciels et outils', 'competences informatiques', 'bureautique', 'outils informatiques']],
    ['competences', ['competences', 'competences techniques', 'competences professionnelles', 'savoir faire', 'aptitudes', 'competences cles', 'domaines de competences', 'skills']],
    ['savoiretre', ['qualites', 'savoir etre', 'soft skills', 'atouts', 'qualites personnelles', 'points forts', 'mes qualites', 'mes atouts']],
    ['langues', ['langues', 'langues etrangeres', 'langue', 'languages']],
    ['permis', ['permis', 'permis et mobilite', 'mobilite', 'permis de conduire']],
    ['interets', ["centres d'interet", "centres d'interets", "centre d'interet", 'loisirs', 'passions', 'hobbies', 'activites', 'interets', 'centres d interet']],
    ['references', ['references']],
    ['liens', ['liens', 'reseaux sociaux', 'portfolio']],
    ['_contact', ['contact', 'coordonnees', 'informations personnelles', 'infos', 'mes coordonnees', 'informations']]
  ];
  function headingOf(line, styled = true) {
    const t = clean(line.text ?? line);
    if (!t || t.length > 48 || /\d{3}/.test(t) || EMAIL.test(t)) return null;
    const n = norm(t).replace(/^(mes|ma|mon)\s+/, '');
    if (!n) return null;
    for (const [id, list] of HEADINGS) for (const k of list) {
      if (n === k || n === k + 's') return id;
      if (styled && k.length >= 6 && n.startsWith(k + ' ') && n.length <= k.length + 22 && !/[.!?]$/.test(t)) return id;
    }
    return null;
  }

  // ───── Lignes → contenu ─────
  const isContact = t => EMAIL.test(t) || PHONE.test(t) || URL_RE.test(t) || STREET.test(t) || CITY.test(t + ' ');
  function contactParts(lines) {
    const out = { email: '', phone: '', web: '', address: '', city: '', birth: '', permis: [] };
    for (const l of lines) {
      const parts = clean(l.text).split(/\s*[|•·◆]\s*|\s{3,}/).filter(Boolean);
      for (const raw of parts) {
        const p = raw.replace(/^(?:e-?mail|mail|courriel|t[ée]l(?:[ée]phone)?|portable|mobile|adresse|t)\s*:?\s*/i, '').trim();
        const mail = p.match(EMAIL), tel = p.match(PHONE), url = !mail && p.match(URL_RE);
        if (mail && !out.email) out.email = mail[0];
        if (tel && !out.phone) out.phone = tel[0].replace(/^(?:\+|00)33\s?\(?0?\)?\s?/, '0').replace(/[\s.\-]/g, '').replace(/(\d{2})(?=\d)/g, '$1 ');
        if (url && !out.web) out.web = url[0];
        if (mail || tel || url) continue;
        if (STREET.test(p)) {
          const city = (p + ' ').match(CITY);
          if (city && !out.city) { out.city = city[1] + ' ' + clean(city[2]); out.address = out.address || clean(p.slice(0, city.index)).replace(/[,\s–-]+$/, ''); }
          else if (!out.address) out.address = clean(p).replace(/[,\s]+$/, '');
          continue;
        }
        const city = (p + ' ').match(CITY); if (city && !out.city && p.length < 60) { out.city = city[1] + ' ' + clean(city[2]); continue; }
        const age = p.match(/^(\d{2})\s*ans$/i) || p.match(/n[ée]e?\s+le\s+(.{6,24})$/i);
        if (age && !out.birth) { out.birth = /ans$/i.test(p) ? age[1] + ' ans' : clean(age[1]); continue; }
        if (/^permis\s+[a-z0-9]/i.test(p) || /^v[ée]hicul[ée]e?$/i.test(p)) out.permis.push(p);
      }
    }
    return out;
  }
  function nameParts(text) {
    const words = clean(text).split(' ');
    const caps = w => w.length > 1 && w === w.toUpperCase() && /[A-ZÀ-Ý]/.test(w);
    const up = words.filter(caps), low = words.filter(w => !caps(w));
    const nice = w => w.toLowerCase().replace(/(^|[-'’ ])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
    if (up.length && low.length) return { first: low.join(' '), last: up.join(' ') };
    if (up.length) return { first: nice(words[0]), last: words.slice(1).join(' ') };
    return { first: words[0], last: words.slice(1).join(' ') };
  }
  const looksLikeName = t => {
    const s = clean(t);
    if (s.length < 4 || s.length > 40 || /\d|@|:/.test(s) || headingOf(s)) return false;
    if (/curriculum|vitae|\bcv\b|lettre|motivation|candidature/i.test(s)) return false;
    const words = s.split(' ');
    const particle = w => /^(?:de|du|des|da|di|le|la|van|von|ben|bin|el|al|d['’][A-ZÀ-Ýa-zà-ÿ].*)$/.test(w);
    return words.length >= 2 && words.length <= 4 && words.every(w => /^[A-Za-zÀ-ÿ'’\-]+$/.test(w) && (/^[A-ZÀ-Ý]/.test(w) || particle(w))) && /^[A-ZÀ-Ý]/.test(s);
  };
  function paragraph(lines) {
    const out = [];
    for (const l of lines) {
      const t = clean(l.text);
      if (!t) continue;
      if (BULLET.test(t)) { out.push('- ' + t.replace(BULLET, '')); continue; }
      if (out.length && !l.gap && !out[out.length - 1].startsWith('- ')) out[out.length - 1] = (out[out.length - 1].endsWith('-') ? out[out.length - 1].slice(0, -1) : out[out.length - 1] + ' ') + t;
      else out.push(t);
    }
    return out.join('\n');
  }
  function splitPlace(text) {
    const t = clean(text);
    const seps = [' – ', ' — ', ' - ', ' | ', ' · ', ', ', ' • '];
    let best = -1, sep = '';
    for (const s of seps) { const i = t.lastIndexOf(s); if (i > best) { best = i; sep = s; } }
    if (best > 0) {
      const place = t.slice(best + sep.length).replace(/[()]/g, '').trim();
      if (place.length <= 32 && place.split(' ').length <= 4 && /^[A-ZÀ-Ý0-9]/.test(place) && !/\d{4}/.test(place)) return { org: t.slice(0, best).trim(), place };
    }
    const paren = t.match(/^(.*?)\s*\(([^)]{2,30})\)$/);
    if (paren) return { org: paren[1], place: paren[2] };
    return { org: t, place: '' };
  }
  const NOW_RE = new RegExp('^(?:' + NOW + ')$', 'i');
  function tidyDate(s) {
    const t = clean(s);
    return NOW_RE.test(t) ? 'en cours' : t.replace(/^(\w)/, m => m.toLowerCase());
  }
  function listItems(lines) {
    const items = [];
    let cur = null;
    const base = Math.min(...lines.map(l => l.x || 0));
    const fresh = () => { cur = { title: '', org: '', place: '', start: '', end: '', desc: [], dated: false }; items.push(cur); return cur; };
    let lastPlain = null;
    for (const l of lines) {
      let t = clean(l.text);
      if (!t) continue;
      const stealable = lastPlain; lastPlain = null;
      const bullet = BULLET.test(t) || ((l.x || 0) - base > 0.012 && (l.x || 0) - base < 0.08 && !l.bold && !RANGE.test(t));
      const m = !bullet && t.match(RANGE);
      if (m && (m[1] || m[2])) {
        if (!cur || cur.dated || cur.desc.length) {
          // Date placée sous un titre que la boucle a pris pour une description : le titre passe au nouvel élément.
          const stolen = stealable && stealable === cur && cur.desc.length && !cur.desc[cur.desc.length - 1].startsWith('- ') ? cur.desc.pop() : '';
          fresh();
          if (stolen) cur.title = stolen;
        }
        cur.dated = true;
        if (m[1]) { cur.start = tidyDate(m[1]); cur.end = 'en cours'; }
        else { cur.start = tidyDate(m[2]); cur.end = m[3] ? tidyDate(m[3]) : ''; }
        t = clean(t.replace(m[0], ' ')).replace(/^[\s,|:–—\-·•]+|[\s,|:–—\-·•]+$/g, '').replace(/\(\s*\)/g, '').trim();
        if (!t) continue;
        if (!cur.title) {
          const two = t.match(/^(.{3,80}?)\s+(?:–|—|-|\|)\s+(.{3,})$/);
          if (two) { cur.title = two[1]; Object.assign(cur, splitPlace(two[2])); } else cur.title = t;
          continue;
        }
        if (!cur.org) { Object.assign(cur, splitPlace(t)); continue; }
        cur.desc.push(t); continue;
      }
      if (bullet) { (cur || fresh()).desc.push('- ' + t.replace(BULLET, '')); continue; }
      if (!cur || ((cur.desc.length || (l.bold && cur.title && (cur.org || cur.dated))) && (l.bold || l.gap) && t.length <= 90)) { fresh().title = t; continue; }
      if (!cur.title) { cur.title = t; continue; }
      if (!cur.org && !cur.desc.length && t.length <= 90 && !/[.!?]$/.test(t)) { Object.assign(cur, splitPlace(t)); continue; }
      if (cur.desc.length && !cur.desc[cur.desc.length - 1].startsWith('- ') && !l.gap && !/[.!?:]$/.test(cur.desc[cur.desc.length - 1])) cur.desc[cur.desc.length - 1] += ' ' + t;
      else { cur.desc.push(t); lastPlain = cur; }
    }
    return items.filter(i => i.title || i.desc.length).slice(0, 12)
      .map(i => ({ title: i.title || i.desc.shift()?.replace(/^- /, '') || '', org: i.org, place: i.place, start: i.start, end: i.end, desc: i.desc.join('\n') }));
  }
  // Découpe une ligne en éléments (puces, « · », « | », « ; », et virgules hors parenthèses si comma).
  function pieces(text, comma, dash = true) {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of text) {
      if (ch === '(') depth++;
      if (ch === ')') depth = Math.max(0, depth - 1);
      if (!depth && ('•·|;▪●'.includes(ch) || (comma && ch === ','))) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur);
    return (dash ? out.flatMap(p => p.split(/\s[-–]\s/)) : out).map(p => p.trim());
  }
  function tags(lines, comma = true, dash = true) {
    const out = [];
    const joined = [];
    for (const l of lines) {
      const t = clean(l.text);
      // Suite d'un élément coupé en fin de ligne (« … en » / « transports », « … travail » / « (SST) »).
      if (joined.length && !l.gap && /^[a-zà-ÿ(]/.test(t) && !BULLET.test(t)) joined[joined.length - 1] = { ...joined[joined.length - 1], text: joined[joined.length - 1].text + ' ' + t };
      else joined.push({ ...l, text: t });
    }
    for (const l of joined) {
      for (const part of pieces(clean(l.text).replace(BULLET, ''), comma, dash)) {
        const t = part.replace(BULLET, '').replace(/[.,]$/, '').trim();
        if (t.length >= 2 && !out.some(x => norm(x) === norm(t))) out.push(t);
      }
    }
    return out.slice(0, 16);
  }
  const LEVELS = [[/maternelle|natif|native|langue d'origine/, 5, 'Langue maternelle'], [/bilingue/, 5, 'Bilingue'], [/\bc2\b/, 5, ''], [/\bc1\b|courant|fluent/, 4, ''],
    [/\bb2\b|avance/, 4, ''], [/\bb1\b|intermediaire|bon niveau/, 3, ''], [/\ba2\b|scolaire|notions|bases/, 2, ''], [/\ba1\b|debutant/, 1, '']];
  const LEVEL_WORD = /^(?:langue maternelle|maternelle|natif|native|bilingue|courant|lu,? (?:écrit|ecrit),? parlé|notions?|scolaire|intermédiaire|intermediaire|débutant|debutant|avancé|avance|bon niveau|[ABC][12])$/i;
  function levelItems(lines, lang, comma = true) {
    const list = [];
    for (const t of tags(lines, comma, false)) {
      // Niveau écrit à part (« Français » puis « Langue maternelle ») : il rejoint la langue précédente.
      if (lang && list.length && LEVEL_WORD.test(t) && !/[:(–—]/.test(list[list.length - 1])) list[list.length - 1] += ' : ' + t;
      else list.push(t);
    }
    return list.slice(0, 14).map(t => {
      const m = t.match(/^(.+?)\s*(?:[:(–—]|\s-\s)\s*(.+?)\)?$/);
      const label = clean(m ? m[1] : t), detail = clean(m ? m[2] : '');
      let level = 3, extra = '';
      const n = norm(detail || (lang ? t : ''));
      for (const [re, lv, txt] of LEVELS) if (re.test(n)) { level = lv; extra = txt; break; }
      const cefr = (detail || t).match(/\b[ABC][12]\b/i);
      return { label: label.slice(0, 80), level, detail: (cefr ? cefr[0].toUpperCase() : extra || detail).slice(0, 40) };
    }).filter(l => l.label);
  }
  function refItems(lines) {
    const blocks = [];
    for (const l of lines) { if (!blocks.length || l.gap) blocks.push([]); blocks[blocks.length - 1].push(clean(l.text)); }
    return blocks.slice(0, 4).map(b => {
      const contact = b.filter(isContact).join(' · ');
      const rest = b.filter(t => !isContact(t));
      return { name: rest[0] || '', role: rest[1] || '', org: rest.slice(2).join(', '), contact };
    }).filter(r => r.name);
  }

  // ───── CV ─────
  const SECTION_TYPE = { profil: 'text', experiences: 'list', formation: 'list', projets: 'list', engagement: 'list', references: 'refs', habilitations: 'tags', savoiretre: 'tags', permis: 'tags', interets: 'tags', liens: 'tags', competences: 'levels', logiciels: 'levels', langues: 'levels' };
  function parseCv(lines) {
    lines = lines.map(l => ({ ...l, text: clean(l.text) })).filter(l => l.text);
    const found = { person: {}, sections: {} };
    // Rubriques : chaque titre reconnu ouvre une rubrique jusqu'au titre suivant.
    const sizes = lines.map(l => l.size || 0).sort((a, b) => a - b);
    const median = sizes[Math.floor(sizes.length / 2)] || 0;
    const styled = l => l.bold || (l.size || 0) > median * 1.08 || (l.text === l.text.toUpperCase() && /[A-ZÀ-Ý]{3}/.test(l.text));
    const groups = [{ id: '_head', lines: [] }];
    let lastHead = null;
    for (const l of lines) {
      const h = headingOf(l, styled(l));
      if (h) { groups.push({ id: h, lines: [] }); lastHead = l; continue; }
      const g = groups[groups.length - 1];
      // Titre sur deux lignes (« COMPÉTENCES » / « TECHNIQUES ») : la seconde ligne n'est pas un contenu.
      if (lastHead && !g.lines.length && !l.gap && l.text.length <= 24 && Math.abs((l.size || 0) - (lastHead.size || 0)) < 0.3 && l.text === l.text.toUpperCase() && /[A-ZÀ-Ý]{3}/.test(l.text)) { lastHead = null; continue; }
      lastHead = null;
      groups[groups.length - 1].lines.push(l);
    }
    // Coordonnées : partout dans le document.
    const contactLines = lines.filter(l => isContact(l.text) || /^(?:\d{2}\s*ans|n[ée]e?\s+le\b|permis\s)/i.test(l.text));
    const c = contactParts(contactLines);
    // Nom : la plus grande ligne « Prénom NOM » parmi les premières lignes.
    const candidates = lines.filter(l => looksLikeName(l.text) && !isContact(l.text));
    const best = candidates.map((l, i) => [l, i]).sort((a, b) => ((b[0].size || 0) - (a[0].size || 0)) || (a[1] - b[1]))[0]?.[0];
    if (best) Object.assign(found.person, nameParts(best.text));
    // Titre : ligne courte juste après le nom.
    if (best) {
      const i = lines.indexOf(best);
      const next = lines.slice(i + 1, i + 4).find(l => !isContact(l.text) && !headingOf(l) && l.text.length <= 120 && l.text.length >= 6);
      if (next && !/[.!?]$/.test(next.text)) {
        found.person.title = next.text; next.used = true;
        const after = lines[lines.indexOf(next) + 1];
        if (after && !after.gap && !after.used && Math.abs((after.size || 0) - (next.size || 0)) < 0.3 && !isContact(after.text) && !headingOf(after) && (found.person.title + after.text).length <= 110) {
          found.person.title += ' · ' + after.text; after.used = true;
        }
      }
      best.used = true;
    }
    Object.assign(found.person, Object.fromEntries(Object.entries(c).filter(([k, v]) => k !== 'permis' && v)));
    for (const g of groups) {
      const content = g.lines.filter(l => !l.used && !(isContact(l.text) && l.text.length < 90));
      let id = g.id;
      if (id === '_contact') { if (c.permis.length && !found.sections.permis) found.sections.permis = { tags: c.permis }; continue; }
      if (id === '_head') {
        const prose = content.filter(l => l.text.length > 50 || /[.!?]$/.test(l.text));
        if (prose.length && !groups.some(x => x.id === 'profil')) found.sections.profil = { text: paragraph(prose) };
        continue;
      }
      if (!content.length) continue;
      const type = SECTION_TYPE[id];
      const prev = found.sections[id];
      let part;
      if (type === 'text') part = { text: paragraph(content) };
      else if (type === 'list') part = { items: listItems(content) };
      else if (type === 'refs') part = { items: refItems(content) };
      else if (type === 'tags') part = { tags: id === 'permis' ? tags(content).filter(t => !EMAIL.test(t)) : tags(content) };
      else part = { levels: levelItems(content, id === 'langues', id !== 'logiciels') };
      if (!prev) found.sections[id] = part;
      else for (const k of Object.keys(part)) prev[k] = typeof part[k] === 'string' ? (prev[k] + '\n' + part[k]).trim() : [...prev[k], ...part[k]];
    }
    if (c.permis.length && !found.sections.permis) found.sections.permis = { tags: c.permis };
    for (const [id, s] of Object.entries(found.sections)) {
      if ((s.items && !s.items.length) || (s.tags && !s.tags.length) || (s.levels && !s.levels.length) || (s.text !== undefined && !s.text.trim())) delete found.sections[id];
    }
    return found;
  }

  // ───── Lettre de motivation ─────
  function paragraphsOf(lines) {
    const out = [];
    for (const l of lines) {
      const t = clean(l.text);
      if (!t) continue;
      const last = out[out.length - 1];
      const prevText = last?.lines[last.lines.length - 1] || '';
      // Nouveau paragraphe : blanc, changement d'alignement, ou (Word) paragraphe long ou après une phrase longue.
      const split = !last || l.gap || ((l.x || 0) > 0.42) !== last.right || (l.para && (t.length > 70 || prevText.length > 70));
      if (split) out.push({ lines: [], x: l.x || 0, right: (l.x || 0) > 0.42 });
      out[out.length - 1].lines.push(t);
    }
    return out;
  }
  function parseLetter(lines) {
    const found = { person: {}, recipient: {}, blocks: {} };
    const paras = paragraphsOf(lines);
    const textOf = p => p.lines.join(' ').replace(/- (?=[a-zà-ÿ])/g, '');
    const isSalut = p => p.lines.length <= 2 && /^(madame|monsieur|mesdames|messieurs|cher|ch[èe]re|bonjour)\b[^.]{0,60},?$/i.test(textOf(p));
    const isPolite = p => /(veuillez (?:agr|recevoir|croire)|je vous prie (?:d'|d’)agr|salutations|cordialement|sinc[eè]res|respectueuses)/i.test(textOf(p));
    let salut = paras.findIndex(isSalut);
    let polite = -1;
    for (let i = paras.length - 1; i > Math.max(salut, 0); i--) if (isPolite(paras[i])) { polite = i; break; }
    const head = paras.slice(0, salut >= 0 ? salut : 0);
    const takeLine = (re) => {
      for (const p of paras) for (let i = 0; i < p.lines.length; i++) { const m = p.lines[i].match(re); if (m) { p.lines.splice(i, 1); return m; } }
      return null;
    };
    const obj = takeLine(/^objet\s*:\s*(.+)$/i); if (obj) found.object = clean(obj[1]);
    const ref = takeLine(/^r[ée]f(?:[ée]rence)?\.?(?:\s+de l['’]offre)?\s*:\s*(.+)$/i); if (ref) found.ref = clean(ref[1]);
    const date = takeLine(/^(?:(?:fait\s+)?[àa]\s+)?(?:([A-ZÀ-Ý][A-Za-zÀ-ÿ'’\- ]{1,40}),\s*)?le\s+(\d{1,2}(?:er)?\s+[a-zéû]+\.?\s+(?:19|20)\d{2})\.?$/i);
    if (date) { if (date[1]) found.place = clean(date[1]); found.date = clean(date[2]); }
    const ps = takeLine(/^p\.?\s?-?s\.?\s*:?\s*(.+)$/i); if (ps) found.ps = clean(ps[1]);
    const pj = takeLine(/^((?:pi[eè]ces?\s+jointes?|p\.?\s?j\.?)\s*:.*)$/i); if (pj) found.pj = clean(pj[1]);
    // Expéditeur : le bloc d'en-tête qui contient l'e-mail ou le téléphone de l'élève ; destinataire : l'autre bloc.
    const blocks = head.filter(p => p.lines.length);
    const senderIdx = blocks.findIndex(p => p.lines.some(t => EMAIL.test(t) || PHONE.test(t)));
    const sender = senderIdx >= 0 ? blocks[senderIdx] : blocks.find(p => !p.right);
    if (sender) {
      const c = contactParts(sender.lines.map(text => ({ text })));
      const nameLine = sender.lines.find(t => looksLikeName(t));
      if (nameLine) Object.assign(found.person, nameParts(nameLine));
      for (const k of ['email', 'phone', 'address', 'city']) if (c[k]) found.person[k] = c[k];
    }
    const rec = blocks.filter(p => p !== sender && p.lines.some(t => t.trim()));
    if (rec.length) {
      const lines2 = rec.flatMap(p => p.lines);
      const c = contactParts(lines2.map(text => ({ text })));
      const rest = lines2.filter(t => !STREET.test(t) && !CITY.test(t + ' ') && !EMAIL.test(t) && !PHONE.test(t));
      const contactLine = rest.find(t => /^(?:[àa]\s+l['’]attention\s+de\s+|madame\s|monsieur\s|m\.\s|mme\s)/i.test(t));
      if (contactLine) found.recipient.contact = clean(contactLine.replace(/^[àa]\s+l['’]attention\s+de\s+/i, ''));
      const others = rest.filter(t => t !== contactLine);
      if (others[0]) found.recipient.company = clean(others[0]);
      if (others[1]) found.recipient.service = clean(others.slice(1).join(', '));
      if (c.address) found.recipient.address = c.address;
      if (c.city) found.recipient.city = c.city;
    }
    // Corps : entre la formule d'appel et la formule de politesse.
    if (salut >= 0) found.blocks.appel = textOf(paras[salut]);
    const body = paras.slice(salut >= 0 ? salut + 1 : blocks.length, polite >= 0 ? polite : paras.length)
      .filter(p => p.lines.length && !(p.lines.length === 1 && looksLikeName(p.lines[0]))).map(textOf).filter(t => t.length > 20);
    if (polite >= 0) found.blocks.politesse = textOf(paras[polite]);
    if (body.length === 1) found.blocks.moi = body[0];
    else if (body.length === 2) { found.blocks.accroche = body[0]; found.blocks.moi = body[1]; }
    else if (body.length >= 3) {
      found.blocks.accroche = body[0];
      found.blocks.conclusion = body[body.length - 1];
      const mid = body.slice(1, -1);
      if (mid.length === 1) found.blocks.moi = mid[0];
      else if (mid.length === 2) { found.blocks.vous = mid[0]; found.blocks.moi = mid[1]; }
      else { found.blocks.vous = mid[0]; found.blocks.moi = mid.slice(1, -1).join('\n'); found.blocks.nous = mid[mid.length - 1]; }
    }
    return found;
  }

  // ───── Lecture des fichiers ─────
  // Word (.docx) : archive ZIP ; on lit word/document.xml sans bibliothèque (DecompressionStream du navigateur).
  async function unzip(buffer, wanted) {
    const view = new DataView(buffer);
    let eocd = -1;
    for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 66000); i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('fichier Word illisible (archive abîmée).');
    const count = view.getUint16(eocd + 10, true);
    let p = view.getUint32(eocd + 16, true);
    const dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      if (view.getUint32(p, true) !== 0x02014b50) break;
      const method = view.getUint16(p + 10, true), size = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true), extraLen = view.getUint16(p + 30, true), commentLen = view.getUint16(p + 32, true);
      const local = view.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(buffer, p + 46, nameLen));
      p += 46 + nameLen + extraLen + commentLen;
      if (name !== wanted) continue;
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = new Uint8Array(buffer, start, size);
      if (method === 0) return dec.decode(data);
      if (method !== 8) throw new Error('compression Word non prise en charge.');
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    }
    throw new Error('ce fichier n’est pas un document Word (.docx).');
  }
  async function docxLines(buffer) {
    const xml = await unzip(buffer, 'word/document.xml');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const lines = [];
    let gap = true;
    const kids = (n, name) => [...n.childNodes].filter(c => c.localName === name);
    const ownerP = n => { let e = n.parentNode; while (e && e.localName !== 'p') e = e.parentNode; return e; };
    // Lit un paragraphe (sans le texte des zones de texte qu'il contient, lues à part).
    function para(p) {
      let text = '', size = 0, boldAll = true, any = false;
      const pPr = kids(p, 'pPr')[0];
      const style = pPr ? kids(pPr, 'pStyle')[0]?.getAttributeNS(W, 'val') || '' : '';
      const jc = pPr ? kids(pPr, 'jc')[0]?.getAttributeNS(W, 'val') || '' : '';
      const ind = Number(pPr ? kids(pPr, 'ind')[0]?.getAttributeNS(W, 'left') || 0 : 0);
      const list = pPr && (kids(pPr, 'numPr').length || /list|liste|puce|bullet/i.test(style));
      for (const r of p.getElementsByTagNameNS(W, 'r')) {
        if (ownerP(r) !== p) continue;
        let t = '';
        for (const c of r.childNodes) {
          if (c.localName === 't') t += c.textContent;
          else if (c.localName === 'tab') t += '   ';
          else if (c.localName === 'br' || c.localName === 'cr') t += '\n';
        }
        if (!t) continue;
        any = any || /\S/.test(t);
        text += t;
        const rPr = kids(r, 'rPr')[0];
        const sz = Number(rPr ? kids(rPr, 'sz')[0]?.getAttributeNS(W, 'val') || 0 : 0) / 2;
        if (sz > size) size = sz;
        const b = rPr ? kids(rPr, 'b')[0] : null;
        if (/\S/.test(t) && !(b && !/^(0|false)$/.test(b.getAttributeNS(W, 'val') || ''))) boldAll = false;
      }
      const heading = /heading|titre|title/i.test(style);
      return { text, any, size: size || (heading ? 14 : 11), bold: (boldAll && any) || heading, list, x: jc === 'right' || jc === 'end' ? 0.7 : ind > 4000 ? 0.55 : 0 };
    }
    function push(info) {
      if (!info.any) { gap = true; return; }
      info.text.split('\n').forEach((t, i) => { if (t.trim()) lines.push({ text: (info.list && i === 0 ? '• ' : '') + t, size: info.size, bold: info.bold, gap: i === 0 && gap, x: info.x, para: i === 0 }); });
      gap = false;
    }
    function boxes(p) { for (const box of p.getElementsByTagNameNS(W, 'txbxContent')) if (ownerP(box) === p) walk(box); }
    function table(tbl) {
      for (const tr of kids(tbl, 'tr')) {
        const cells = kids(tr, 'tc').map(tc => kids(tc, 'p').map(para).filter(x => x.any));
        const filled = cells.filter(c => c.length);
        // Petite ligne de tableau (« Anglais | B1 », « 2024 | Bac Pro ») : une seule ligne de texte.
        if (filled.length >= 2 && filled.every(c => c.length <= 2) && !kids(tr, 'tc').some(tc => tc.getElementsByTagNameNS(W, 'tbl').length)) {
          push({ text: filled.map(c => c.map(x => x.text.trim()).join(' ')).join(' : '), any: true, size: Math.max(...filled.flat().map(x => x.size)), bold: filled.flat().every(x => x.bold), list: false, x: 0 });
        } else for (const tc of kids(tr, 'tc')) { gap = true; walk(tc); }
      }
      gap = true;
    }
    function walk(node) {
      for (const c of node.childNodes) {
        if (c.nodeType !== 1 || c.localName === 'Fallback') continue;
        if (c.localName === 'p') { push(para(c)); boxes(c); }
        else if (c.localName === 'tbl') table(c);
        else walk(c);
      }
    }
    walk(doc.getElementsByTagNameNS(W, 'body')[0] || doc.documentElement);
    return lines;
  }
  // PDF : texte de chaque page, regroupé en lignes ; deux colonnes (CV avec colonne latérale) lues l'une après l'autre.
  async function pdfLines(buffer, kind) {
    const base = document.querySelector('script[src*="outils"]')?.src || document.baseURI;
    const pdfjs = await import(new URL('pdf.min.mjs', base).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href;
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
    const all = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 4); n++) {
      const page = await pdf.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      try { await page.getOperatorList(); } catch { /* polices non chargées : gras inconnu */ }
      const content = await page.getTextContent();
      const items = content.items.filter(i => i.str && i.str.trim()).map(i => {
        let font = '';
        try { font = page.commonObjs.get(i.fontName)?.name || ''; } catch { /* police inconnue */ }
        const h = Math.hypot(i.transform[2], i.transform[3]) || i.height || 10;
        return { str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h, bold: /bold|black|heavy|semibold|demi/i.test(font) };
      });
      all.push(...pageLines(items, vp.width, kind).map(l => ({ ...l, page: n })));
    }
    return all;
  }
  function pageLines(items, width, kind) {
    // Lignes : éléments de même hauteur (y), découpés en segments quand un grand blanc les sépare.
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of items) {
      const row = rows.find(r => Math.abs(r.y - it.y) <= Math.max(2, it.h * 0.45));
      if (row) row.items.push(it); else rows.push({ y: it.y, items: [it] });
    }
    const segs = [];
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      let cur = null;
      for (const it of r.items) {
        if (cur && it.x - (cur.x1) > Math.max(9, it.h * 1.1)) { segs.push(cur); cur = null; }
        if (!cur) cur = { y: r.y, x0: it.x, x1: it.x + it.w, text: it.str, h: it.h, bold: it.bold };
        else { cur.text += (it.x - cur.x1 > it.h * 0.15 && !/\s$/.test(cur.text) && !/^\s/.test(it.str) ? ' ' : '') + it.str; cur.x1 = it.x + it.w; cur.h = Math.max(cur.h, it.h); cur.bold = cur.bold && it.bold; }
      }
      if (cur) segs.push(cur);
    }
    // Colonnes : un couloir vertical vide entre 20 % et 70 % de la largeur sépare deux colonnes (CV seulement).
    let split = null;
    if (kind === 'cv' && segs.length > 12) {
      const bins = new Array(Math.ceil(width / 4)).fill(0);
      for (const s of segs) for (let x = Math.max(0, Math.floor(s.x0 / 4)); x <= Math.min(bins.length - 1, Math.floor(s.x1 / 4)); x++) bins[x]++;
      let bestLen = 0, bestAt = -1, run = 0;
      const limit = Math.max(1, segs.length * 0.04);
      for (let b = Math.floor(bins.length * 0.2); b < Math.floor(bins.length * 0.7); b++) {
        if (bins[b] <= limit) { run++; if (run > bestLen) { bestLen = run; bestAt = b - run + 1; } } else run = 0;
      }
      if (bestLen * 4 >= 10) {
        const at = (bestAt + bestLen / 2) * 4;
        const left = segs.filter(s => s.x1 <= at).length, right = segs.filter(s => s.x0 >= at).length;
        if (left >= segs.length * 0.15 && right >= segs.length * 0.15) split = at;
      }
    }
    const order = split === null ? [segs] : [segs.filter(s => s.x0 < split && s.x1 > split), segs.filter(s => s.x1 <= split), segs.filter(s => s.x0 >= split)];
    const out = [];
    for (const group of order) {
      group.sort((a, b) => b.y - a.y || a.x0 - b.x0);
      let prev = null;
      for (const s of group) {
        const gap = !prev || (prev.y - s.y) > Math.max(s.h, prev.h) * 1.75;
        out.push({ text: s.text, size: Math.round(s.h * 10) / 10, bold: s.bold, gap, x: s.x0 / width });
        prev = s;
      }
    }
    return out;
  }
  async function readFile(file, kind) {
    if (!file) throw new Error('aucun fichier choisi.');
    if (file.size > 15 * 1024 * 1024) throw new Error('fichier trop lourd (15 Mo au plus).');
    const name = file.name.toLowerCase();
    const buffer = await file.arrayBuffer();
    let lines;
    if (name.endsWith('.pdf') || file.type === 'application/pdf') lines = await pdfLines(buffer, kind);
    else if (name.endsWith('.docx')) lines = await docxLines(buffer);
    else if (name.endsWith('.doc') || name.endsWith('.odt') || name.endsWith('.pages')) throw new Error('ce format n’est pas lu. Dans Word ou LibreOffice, choisissez « Enregistrer sous » au format .docx ou PDF, puis importez ce fichier.');
    else throw new Error('choisissez un fichier PDF ou Word (.docx).');
    const words = lines.reduce((n, l) => n + l.text.split(/\s+/).length, 0);
    if (words < 15) throw new Error('aucun texte lisible dans ce fichier. S’il s’agit d’une photo ou d’un scan, le texte ne peut pas être lu : exportez plutôt votre CV en PDF depuis Word, Canva ou le site qui l’a créé.');
    return { lines, data: kind === 'cv' ? parseCv(lines) : parseLetter(lines) };
  }

  const api = { readFile, parseCv, parseLetter, pageLines, headingOf, contactParts, listItems, levelItems, nameParts };
  if (typeof window !== 'undefined') window.MelecOutilsImport = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
