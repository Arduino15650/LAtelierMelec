/* L'Atelier MELEC · Mes outils : traduction complète d'un CV ou d'une lettre (français → anglais ou espagnol).
   Seuls les textes changent : la mise en forme (organisation, thème, couleurs, polices, photo, ordre
   des rubriques, options) est recopiée telle quelle. Les noms propres (entreprise, établissement, lieu,
   nom, adresse, téléphone, e-mail, liens) ne sont jamais traduits.
   Moteur : le traducteur intégré du navigateur (API Translator de Chrome, sur l'ordinateur, sans envoi
   du texte à un serveur). Un lexique du métier passe avant lui pour les intitulés proposés dans l'outil. */
(function () {
  'use strict';

  // Lexique : intitulés proposés dans l'outil (suggestions, modèles) traduits à la main.
  const LEXIQUE = {
    en: {
      'Bac Pro MELEC (Métiers de l’électricité et de ses environnements connectés)': 'Vocational Baccalaureate MELEC (Electrical trades and connected environments)',
      'Bac Pro MELEC': 'Vocational Baccalaureate MELEC (electrical trades)', 'Diplôme national du brevet': 'National secondary school diploma (Brevet)', 'CAP Électricien': 'Vocational certificate in electrical installation (CAP)',
      'Stage d’observation': 'Observation internship', 'Électricien stagiaire (PFMP)': 'Trainee electrician (work placement)',
      'Sauveteur secouriste du travail (SST)': 'Workplace first aider (SST)', 'Travail en hauteur': 'Working at height', 'PRAP': 'PRAP (safe manual handling)',
      'Câblage d’armoires et de tableaux': 'Wiring of control cabinets and switchboards', 'Lecture de schémas électriques': 'Reading electrical diagrams',
      'Pose de chemins de câbles': 'Installing cable trays', 'Consignation et mise en sécurité': 'Lockout and isolation', 'Mise en service et essais': 'Commissioning and testing',
      'Mesures électriques': 'Electrical measurements', 'Domotique KNX': 'KNX home automation', 'Réseaux VDI': 'Voice, data and video networks (VDI)',
      'Photovoltaïque': 'Solar photovoltaics', 'Bornes de recharge (IRVE)': 'EV charging points (IRVE)', 'Automatismes industriels': 'Industrial automation', 'Dépannage': 'Troubleshooting',
      'Rigueur': 'Thoroughness', 'Ponctualité': 'Punctuality', 'Esprit d’équipe': 'Team spirit', 'Sens de la sécurité': 'Safety awareness', 'Autonomie': 'Independence',
      'Curiosité': 'Curiosity', 'Sens du contact': 'People skills', 'Organisation': 'Organisation', 'Motivation': 'Motivation', 'Sérieux': 'Reliability', 'Dynamisme': 'Energy',
      'Multimètre et pince ampèremétrique': 'Multimeter and clamp meter', 'Contrôleur d’installation': 'Installation tester',
      'Français': 'French', 'Anglais': 'English', 'Espagnol': 'Spanish', 'Allemand': 'German', 'Arabe': 'Arabic', 'Portugais': 'Portuguese', 'Italien': 'Italian',
      'Langue maternelle': 'Native language', 'Bilingue': 'Bilingual', 'Courant': 'Fluent', 'Notions': 'Basic knowledge',
      'Permis B': 'Driving licence (category B)', 'Permis B en cours': 'Driving licence (category B) in progress', 'Permis AM': 'Moped licence (AM)',
      'Véhiculé': 'Own vehicle', 'Mobile sur toute la région': 'Willing to travel across the region',
      'Football en club': 'Club football', 'Musique': 'Music', 'Bricolage électronique': 'Electronics DIY projects', 'Jeux vidéo': 'Video games',
      'Cuisine': 'Cooking', 'Randonnée': 'Hiking', 'Mécanique': 'Mechanics',
      'Pièce jointe : curriculum vitae': 'Enclosure: CV', 'Pièce jointe : CV': 'Enclosure: CV',
      'Madame, Monsieur,': 'Dear Sir or Madam,', 'Madame,': 'Dear Madam,', 'Monsieur,': 'Dear Sir,',
      'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.': 'Yours faithfully,',
      'Veuillez recevoir, Madame, Monsieur, mes sincères salutations.': 'Yours sincerely,', 'Bien cordialement,': 'Kind regards,', 'Cordialement,': 'Kind regards,'
    },
    es: {
      'Bac Pro MELEC (Métiers de l’électricité et de ses environnements connectés)': 'Bachillerato profesional MELEC (Oficios de la electricidad y sus entornos conectados)',
      'Bac Pro MELEC': 'Bachillerato profesional MELEC (oficios de la electricidad)', 'Diplôme national du brevet': 'Diploma nacional del Brevet (fin de secundaria)', 'CAP Électricien': 'Certificado profesional de electricista (CAP)',
      'Stage d’observation': 'Prácticas de observación', 'Électricien stagiaire (PFMP)': 'Electricista en prácticas (FCT)',
      'Sauveteur secouriste du travail (SST)': 'Socorrista en el trabajo (SST)', 'Travail en hauteur': 'Trabajo en altura', 'PRAP': 'PRAP (prevención de riesgos por actividad física)',
      'Câblage d’armoires et de tableaux': 'Cableado de armarios y cuadros eléctricos', 'Lecture de schémas électriques': 'Lectura de esquemas eléctricos',
      'Pose de chemins de câbles': 'Instalación de bandejas portacables', 'Consignation et mise en sécurité': 'Consignación y puesta en seguridad', 'Mise en service et essais': 'Puesta en marcha y pruebas',
      'Mesures électriques': 'Mediciones eléctricas', 'Domotique KNX': 'Domótica KNX', 'Réseaux VDI': 'Redes de voz, datos e imagen (VDI)',
      'Photovoltaïque': 'Energía fotovoltaica', 'Bornes de recharge (IRVE)': 'Puntos de recarga de vehículos eléctricos (IRVE)', 'Automatismes industriels': 'Automatismos industriales', 'Dépannage': 'Reparación de averías',
      'Rigueur': 'Rigor', 'Ponctualité': 'Puntualidad', 'Esprit d’équipe': 'Trabajo en equipo', 'Sens de la sécurité': 'Sentido de la seguridad', 'Autonomie': 'Autonomía',
      'Curiosité': 'Curiosidad', 'Sens du contact': 'Don de gentes', 'Organisation': 'Organización', 'Motivation': 'Motivación', 'Sérieux': 'Seriedad', 'Dynamisme': 'Dinamismo',
      'Multimètre et pince ampèremétrique': 'Multímetro y pinza amperimétrica', 'Contrôleur d’installation': 'Comprobador de instalaciones',
      'Français': 'Francés', 'Anglais': 'Inglés', 'Espagnol': 'Español', 'Allemand': 'Alemán', 'Arabe': 'Árabe', 'Portugais': 'Portugués', 'Italien': 'Italiano',
      'Langue maternelle': 'Lengua materna', 'Bilingue': 'Bilingüe', 'Courant': 'Fluido', 'Notions': 'Nociones',
      'Permis B': 'Permiso de conducir B', 'Permis B en cours': 'Permiso de conducir B en curso', 'Permis AM': 'Permiso AM',
      'Véhiculé': 'Vehículo propio', 'Mobile sur toute la région': 'Disponibilidad para desplazarse por toda la región',
      'Football en club': 'Fútbol en club', 'Musique': 'Música', 'Bricolage électronique': 'Proyectos de electrónica', 'Jeux vidéo': 'Videojuegos',
      'Cuisine': 'Cocina', 'Randonnée': 'Senderismo', 'Mécanique': 'Mecánica',
      'Pièce jointe : curriculum vitae': 'Adjunto: currículum vítae', 'Pièce jointe : CV': 'Adjunto: currículum vítae',
      'Madame, Monsieur,': 'Estimados señores:', 'Madame,': 'Estimada señora:', 'Monsieur,': 'Estimado señor:',
      'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.': 'Atentamente,',
      'Veuillez recevoir, Madame, Monsieur, mes sincères salutations.': 'Reciban un cordial saludo.', 'Bien cordialement,': 'Saludos cordiales,', 'Cordialement,': 'Saludos cordiales,'
    }
  };
  const HABILITATION = { en: 'Electrical safety authorisation', es: 'Habilitación eléctrica' };
  const norm = s => String(s).trim().replace(/'/g, '’').replace(/\s+/g, ' ').toLowerCase();
  const LEX = {};
  for (const lang of Object.keys(LEXIQUE)) LEX[lang] = new Map(Object.entries(LEXIQUE[lang]).map(([k, v]) => [norm(k), v]));
  function fromLexicon(text, lang) {
    const hit = LEX[lang]?.get(norm(text));
    if (hit) return hit;
    const hab = /^habilitation(?:s)?(?: électrique)?\s+([A-Z0-9][A-Za-z0-9 ,\-/]*)$/i.exec(String(text).trim());
    if (hab && HABILITATION[lang]) return HABILITATION[lang] + ' ' + hab[1];
    return null;
  }

  // Dates (« sept. 2024 », « juin 2025 », « en cours ») : converties sans le traducteur.
  const MONTHS = {
    en: ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'],
    es: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.']
  };
  const MONTHS_LONG = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  };
  const FR_MONTHS = [['janvier', 'janv', 'jan'], ['février', 'fevrier', 'févr', 'fevr', 'fév', 'fev'], ['mars'], ['avril', 'avr'], ['mai'], ['juin'], ['juillet', 'juil'], ['août', 'aout'], ['septembre', 'sept', 'sep'], ['octobre', 'oct'], ['novembre', 'nov'], ['décembre', 'decembre', 'déc', 'dec']];
  const WORDS = {
    en: [[/^(en cours|aujourd’hui|aujourd'hui|à ce jour|a ce jour|actuellement|maintenant)$/i, 'present'], [/^depuis$/i, 'since'], [/^(à|a|au)$/i, 'to'], [/^(de|du)$/i, 'from'], [/^et$/i, 'and'], [/^ans?$/i, 'years old'], [/^le$/i, '']],
    es: [[/^(en cours|aujourd’hui|aujourd'hui|à ce jour|a ce jour|actuellement|maintenant)$/i, 'actualidad'], [/^depuis$/i, 'desde'], [/^(à|a|au)$/i, 'a'], [/^(de|du)$/i, 'de'], [/^et$/i, 'y'], [/^ans?$/i, 'años'], [/^le$/i, '']]
  };
  const MONTH_RE = new RegExp('(' + FR_MONTHS.flat().sort((a, b) => b.length - a.length).join('|') + ')(\\.?)', 'gi');
  // Renvoie la date convertie, ou null si le texte n'est pas une simple date.
  function convertDate(text, lang) {
    const s = String(text).trim();
    if (!s) return s;
    if (WORDS[lang]) for (const [re, out] of WORDS[lang]) if (re.test(s)) return out ? (s[0] === s[0].toUpperCase() ? out[0].toUpperCase() + out.slice(1) : out) : s;
    const tokens = s.replace(/en cours|à ce jour|a ce jour/gi, m => m.replace(/ /g, '\u0001')).split(/(\s+|[–—\-/,()])/);
    let changed = false;
    const out = [];
    for (const raw of tokens) {
      const tok = raw.replace(/\u0001/g, ' ');
      if (!tok || /^(\s+|[–—\-/,()]|\d+(er)?|\d+[./]\d+([./]\d+)?)$/.test(tok)) { out.push(tok === '1er' ? '1' : tok); continue; }
      const m = /^([A-Za-zÀ-ÿ]+)(\.?)$/.exec(tok);
      const idx = m ? FR_MONTHS.findIndex(list => list.includes(m[1].toLowerCase())) : -1;
      if (idx >= 0) {
        const long = FR_MONTHS[idx][0] === m[1].toLowerCase() || (FR_MONTHS[idx].length === 1);
        let w = (long ? MONTHS_LONG : MONTHS)[lang][idx];
        if (lang === 'es' && m[1][0] === m[1][0].toUpperCase()) w = w[0].toUpperCase() + w.slice(1);
        out.push(w); changed = true; continue;
      }
      const word = WORDS[lang]?.find(([re]) => re.test(tok));
      if (word) { const cap = tok[0] === tok[0].toUpperCase() && word[1]; out.push(cap ? word[1][0].toUpperCase() + word[1].slice(1) : word[1]); changed = true; continue; }
      return null;
    }
    return changed ? out.join('').replace(/\s{2,}/g, ' ').trim() : s;
  }

  // Doit-on envoyer ce texte au traducteur ? (pas les sigles seuls, les niveaux A1-C2, les liens, les nombres)
  const needs = text => {
    const s = String(text || '').trim();
    if (!s) return false;
    if (/^(https?:\/\/|www\.)\S+$/i.test(s) || /^\S+@\S+\.\S+$/.test(s)) return false;
    if (/^[A-C][12](\s*[-–/]\s*[A-C][12])?$/i.test(s)) return false;
    return /[a-zà-ÿ]{2,}/.test(s);
  };

  // Traduit un document entier. engine.translate(texte) → texte traduit (une ligne à la fois).
  async function translateDoc(kind, source, lang, engine, onProgress) {
    const d = JSON.parse(JSON.stringify(source));
    const jobs = [];
    // Chaque champ est découpé en lignes : puces « - », retours à la ligne et lignes vides restent à leur place.
    const text = (get, set) => jobs.push({ get, set, mode: 'text' });
    const date = (get, set) => jobs.push({ get, set, mode: 'date' });
    if (kind === 'cv') {
      text(() => d.person.title, v => { d.person.title = v; });
      date(() => d.person.birth, v => { d.person.birth = v; });
      for (const id of Object.keys(d.sections || {})) {
        const s = d.sections[id];
        if (s.title) text(() => s.title, v => { s.title = v; });
        if (typeof s.text === 'string') text(() => s.text, v => { s.text = v; });
        if (Array.isArray(s.items)) for (const it of s.items) {
          if ('name' in it) { text(() => it.role, v => { it.role = v; }); continue; }
          text(() => it.title, v => { it.title = v; });
          text(() => it.desc, v => { it.desc = v; });
          date(() => it.start, v => { it.start = v; });
          date(() => it.end, v => { it.end = v; });
        }
        if (Array.isArray(s.tags) && id !== 'liens') s.tags.forEach((t, i) => text(() => s.tags[i], v => { s.tags[i] = v; }));
        if (Array.isArray(s.levels)) for (const l of s.levels) { text(() => l.label, v => { l.label = v; }); text(() => l.detail, v => { l.detail = v; }); }
      }
    } else {
      text(() => d.person.title, v => { d.person.title = v; });
      text(() => d.recipient.service, v => { d.recipient.service = v; });
      text(() => d.recipient.contact, v => { d.recipient.contact = v; });
      date(() => d.date, v => { d.date = v; });
      text(() => d.object, v => { d.object = v; });
      text(() => d.ps, v => { d.ps = v; });
      text(() => d.pj, v => { d.pj = v; });
      for (const id of Object.keys(d.blocks || {})) text(() => d.blocks[id].text, v => { d.blocks[id].text = v; });
    }
    const cache = new Map();
    const one = async line => {
      const lex = fromLexicon(line, lang);
      if (lex) return lex;
      if (!needs(line)) return line;
      if (!cache.has(line)) cache.set(line, Promise.resolve(engine.translate(line)).then(r => String(r ?? '').trim() || line));
      return cache.get(line);
    };
    const lineOf = async raw => {
      const m = /^(\s*(?:[-•*–]\s*)?)(.*?)(\s*)$/.exec(raw);
      if (!m[2]) return raw;
      return m[1] + await one(m[2]) + m[3];
    };
    let done = 0;
    for (const job of jobs) {
      const value = job.get();
      if (typeof value === 'string' && value.trim()) {
        let out;
        if (job.mode === 'date') out = convertDate(value, lang) ?? await lineOf(value);
        else {
          const whole = fromLexicon(value, lang);
          out = whole || (await Promise.all(value.split('\n').map(lineOf))).join('\n');
        }
        job.set(out);
      }
      done++;
      onProgress?.(done / jobs.length);
    }
    d.lang = lang;
    return d;
  }

  // Moteur du navigateur. Doit être créé directement après le clic de l'élève (téléchargement du modèle).
  async function browserEngine(lang, onDownload) {
    const T = globalThis.Translator;
    if (!T || typeof T.create !== 'function') throw new Error('La traduction automatique demande Google Chrome à jour (version 138 ou plus) sur ordinateur. Ouvrez votre document dans Chrome pour le traduire.');
    const opts = { sourceLanguage: 'fr', targetLanguage: lang };
    let translator;
    try {
      translator = await T.create({ ...opts, monitor(m) { m.addEventListener('downloadprogress', e => onDownload?.(e.loaded)); } });
    } catch (error) {
      const state = await T.availability?.(opts).catch(() => '');
      if (state === 'unavailable') throw new Error('Ce navigateur ne propose pas la traduction du français vers cette langue.');
      throw new Error('Traducteur indisponible pour le moment (' + (error.message || error) + '). Réessayez dans un instant.');
    }
    return translator;
  }

  const api = { translateDoc, browserEngine, convertDate, fromLexicon, needs, LEXIQUE };
  if (typeof window !== 'undefined') window.MelecOutilsTraduction = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
