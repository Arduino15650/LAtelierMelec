/* L'Atelier MELEC · Mes outils : modèles de CV et de lettre de motivation.
   Ce fichier ne contient que les données (thèmes, organisations, rubriques) et la fabrication
   de la page A4 (794 × 1123 px à 96 ppp). La même page sert à l'aperçu et au PDF
   (outils-pdf.js la redessine en texte vectoriel). Les polices sont choisies pour avoir
   exactement les mêmes largeurs que les polices intégrées au PDF (Helvetica, Times, Courier). */
(function () {
  'use strict';
  const PAGE_W = 794, PAGE_H = 1123;
  // Polices : trois polices légères (intégrées à tous les lecteurs PDF) et douze polices
  // embarquées (fichiers dans /fonts, chargés seulement quand on les choisit).
  const FONT_LIST = [
    ['arial', 'Arial (très léger)', 'sans'], ['times', 'Times (très léger)', 'serif'], ['courier', 'Courier (très léger)', 'mono'],
    ['archivo', 'Archivo', 'sans', 'rbi'], ['roboto', 'Roboto', 'sans', 'rbi'], ['opensans', 'Open Sans', 'sans', 'rbi'], ['montserrat', 'Montserrat', 'sans', 'rbi'],
    ['poppins', 'Poppins', 'sans', 'rbi'], ['sourcesans', 'Source Sans 3', 'sans', 'rbi'], ['lora', 'Lora', 'serif', 'rbi'], ['merriweather', 'Merriweather', 'serif', 'rbi'],
    ['playfair', 'Playfair Display', 'serif', 'rbi'], ['oswald', 'Oswald (titres)', 'sans', 'rb'], ['bigshoulders', 'Big Shoulders (titres)', 'sans', 'rb'], ['jetbrains', 'JetBrains Mono', 'mono', 'rbi']
  ];
  const CORE = {
    arial: 'Arimo, Arial, Helvetica, "Liberation Sans", sans-serif',
    times: 'Tinos, "Times New Roman", Times, "Liberation Serif", serif',
    courier: 'Cousine, "Courier New", Courier, "Liberation Mono", monospace'
  };
  const fontStack = key => { const f = FONT_LIST.find(x => x[0] === key) || FONT_LIST[0]; return f[3] ? '"OT-' + f[0] + '", ' + CORE[f[2] === 'serif' ? 'times' : f[2] === 'mono' ? 'courier' : 'arial'] : CORE[f[0]]; };
  const FONTS = Object.fromEntries(FONT_LIST.map(f => [f[0], fontStack(f[0])]));
  const FONT_LABELS = Object.fromEntries([['', 'Celle du thème'], ...FONT_LIST.map(f => [f[0], f[1]])]);
  // Anciennes valeurs (première version) : sans / serif / mono.
  const OLD_FONT = { sans: 'arial', serif: 'times', mono: 'courier' };

  // 12 thèmes, du plus simple au plus professionnel. side : couleur de la colonne ; sideInk : texte de la colonne.
  const THEMES = [
    { id: 'sobre', name: 'Sobre', level: 'Simple', ats: true, accent: '#222222', side: '#f2f2f2', sideInk: '#222222', head: 'arial', body: 'arial', title: 'rule', caps: false, photo: 'rounded', desc: 'Noir et blanc, une seule police : passe partout et s’imprime parfaitement.' },
    { id: 'classique', name: 'Classique', level: 'Simple', ats: true, accent: '#1f3b63', side: '#eef2f7', sideInk: '#1f3b63', head: 'lora', body: 'archivo', title: 'rule', caps: false, photo: 'rounded', desc: 'Titres à empattements bleu marine, le CV « bien élevé ».' },
    { id: 'harvard', name: 'Épuré ATS', level: 'Simple', ats: true, accent: '#111111', side: '#ffffff', sideInk: '#111111', head: 'times', body: 'times', title: 'caps', caps: true, photo: 'none', desc: 'Inspiré des CV universitaires : sans couleur, lu sans erreur par les logiciels de recrutement.' },
    { id: 'moderne', name: 'Moderne', level: 'Moderne', ats: false, accent: '#0b7f74', side: '#0b7f74', sideInk: '#ffffff', head: 'archivo', body: 'archivo', title: 'bar', caps: false, photo: 'round', desc: 'Colonne colorée, photo ronde, barres de niveau : le standard actuel.' },
    { id: 'suisse', name: 'Minimal suisse', level: 'Moderne', ats: true, accent: '#d62839', side: '#ffffff', sideInk: '#222222', head: 'archivo', body: 'archivo', title: 'caps', caps: false, photo: 'square', desc: 'Grille stricte, grand nom en gras, une seule couleur vive.' },
    { id: 'nordique', name: 'Nordique', level: 'Moderne', ats: false, accent: '#4a6fa5', side: '#e9eff6', sideInk: '#2c3e57', head: 'archivo', body: 'archivo', title: 'pill', caps: false, photo: 'rounded', desc: 'Tons doux, titres en pastilles, beaucoup d’air.' },
    { id: 'technique', name: 'Technique', level: 'Professionnel', ats: true, accent: '#3b5bdb', side: '#edf1ff', sideInk: '#26346e', head: 'jetbrains', body: 'archivo', title: 'code', caps: false, photo: 'rounded', desc: 'Esprit bureau d’études : titres techniques, repères bleus, très lisible.' },
    { id: 'pro', name: 'Électrique pro', level: 'Professionnel', ats: false, accent: '#e07a10', ink: '#0f2846', side: '#0f2846', sideInk: '#e9f1fb', head: 'bigshoulders', body: 'archivo', title: 'bar', caps: true, photo: 'rounded', desc: 'Le style de L’Atelier : bleu nuit et orange, très affirmé.' },
    { id: 'corporate', name: 'Corporate', level: 'Professionnel', ats: true, accent: '#0d3b66', side: '#0d3b66', sideInk: '#ffffff', head: 'montserrat', body: 'opensans', title: 'rule', caps: true, photo: 'square', desc: 'Bleu profond et sobre, pour l’alternance et les grands groupes.' },
    { id: 'elegant', name: 'Élégant', level: 'Professionnel', ats: true, accent: '#8a6d3b', side: '#faf6ee', sideInk: '#5b4523', head: 'lora', body: 'archivo', title: 'caps', caps: false, photo: 'round', desc: 'Filets dorés, mise en page aérée et raffinée.' },
    { id: 'creatif', name: 'Créatif', level: 'Créatif', ats: false, accent: '#7b2cbf', side: '#f3e8ff', sideInk: '#4a1c7a', head: 'poppins', body: 'poppins', title: 'pill', caps: false, photo: 'round', desc: 'Violet franc et pastilles, pour se démarquer.' },
    { id: 'executif', name: 'Exécutif', level: 'Professionnel', ats: true, accent: '#1f2937', side: '#ffffff', sideInk: '#1f2937', head: 'playfair', body: 'sourcesans', title: 'rule', caps: true, photo: 'square', desc: 'Noir profond, nom en capitales à empattements : très sérieux, pour les grands groupes.' },
    { id: 'ardoise', name: 'Ardoise', level: 'Professionnel', ats: true, accent: '#334155', side: '#f1f5f9', sideInk: '#1e293b', head: 'montserrat', body: 'opensans', title: 'caps', caps: false, photo: 'rounded', desc: 'Gris ardoise discret, colonne claire : professionnel sans être austère.' },
    { id: 'cuivre', name: 'Cuivre', level: 'Professionnel', ats: true, accent: '#b45309', ink: '#7c2d12', side: '#fff7ed', sideInk: '#7c2d12', head: 'oswald', body: 'roboto', title: 'rule', caps: true, photo: 'rounded', desc: 'La couleur du cuivre des conducteurs : chaleureux et professionnel.' },
    { id: 'bordeaux', name: 'Bordeaux', level: 'Professionnel', ats: true, accent: '#7f1d1d', side: '#fdf2f2', sideInk: '#5b1414', head: 'merriweather', body: 'opensans', title: 'caps', caps: false, photo: 'round', desc: 'Rouge profond et titres élégants : distingué et sobre.' },
    { id: 'ocean', name: 'Océan', level: 'Moderne', ats: false, accent: '#0077b6', side: '#023e8a', sideInk: '#ffffff', head: 'poppins', body: 'opensans', title: 'bar', caps: false, photo: 'round', desc: 'Bleus profonds, colonne marine : moderne et rassurant.' },
    { id: 'foret', name: 'Forêt', level: 'Moderne', ats: true, accent: '#2d6a4f', side: '#e3f4e8', sideInk: '#1b4332', head: 'montserrat', body: 'roboto', title: 'pill', caps: false, photo: 'round', desc: 'Vert nature, idéal pour les métiers de l’énergie renouvelable.' },
    { id: 'chantier', name: 'Chantier', level: 'Créatif', ats: false, accent: '#f2b705', ink: '#1f1f1f', side: '#1f1f1f', sideInk: '#fafafa', head: 'oswald', body: 'roboto', title: 'bar', caps: true, photo: 'square', desc: 'Noir et jaune sécurité : un CV qui se remarque, esprit terrain.' },
    { id: 'electro', name: 'Électro', level: 'Créatif', ats: false, accent: '#0891b2', ink: '#0e7490', side: '#0f172a', sideInk: '#e2e8f0', head: 'jetbrains', body: 'roboto', title: 'code', caps: false, photo: 'rounded', desc: 'Bleu nuit et cyan, titres techniques : esprit électronique et réseaux.' },
    { id: 'minuit', name: 'Minuit', level: 'Créatif', ats: false, accent: '#8b5cf6', ink: '#5b21b6', side: '#111827', sideInk: '#f3f4f6', head: 'poppins', body: 'poppins', title: 'pill', caps: false, photo: 'round', desc: 'Colonne nuit et violet lumineux : original et moderne.' },
    { id: 'pastel', name: 'Pastel', level: 'Simple', ats: true, accent: '#3d7ea6', side: '#f4f8fb', sideInk: '#2a5470', head: 'opensans', body: 'opensans', title: 'rule', caps: false, photo: 'round', desc: 'Bleu doux et fond très clair : simple, lisible et agréable.' },
    { id: 'graphite', name: 'Graphite', level: 'Créatif', ats: false, accent: '#ef8354', ink: '#b84a22', side: '#2b2d42', sideInk: '#edf2f4', head: 'bigshoulders', body: 'archivo', title: 'bar', caps: true, photo: 'round', desc: 'Colonne anthracite et corail, très graphique.' }
  ];
  const THEME_LEVELS = ['Simple', 'Moderne', 'Professionnel', 'Créatif'];
  const ACCENTS = [['', 'Couleur du thème'], ['#e07a10', 'Orange'], ['#f2b705', 'Jaune'], ['#d62839', 'Rouge'], ['#c2562b', 'Terre cuite'], ['#8c1c3a', 'Bordeaux'], ['#db2777', 'Framboise'], ['#7b2cbf', 'Violet'],
    ['#4338ca', 'Indigo'], ['#1f6feb', 'Bleu'], ['#0d3b66', 'Marine'], ['#0891b2', 'Cyan'], ['#0b7f74', 'Sarcelle'], ['#2f855a', 'Vert'], ['#65a30d', 'Vert pomme'], ['#8a6d3b', 'Bronze'], ['#334155', 'Ardoise'], ['#222222', 'Noir']];
  const SIDE_COLORS = [['', 'Couleur du thème'], ['#ffffff', 'Blanc'], ['#f3f5f8', 'Gris très clair'], ['#e9eff6', 'Bleu pâle'], ['#e3f4e8', 'Vert pâle'], ['#faf6ee', 'Crème'], ['#f3e8ff', 'Lavande'],
    ['#0f2846', 'Bleu nuit'], ['#13294b', 'Marine'], ['#023e8a', 'Bleu profond'], ['#0b7f74', 'Sarcelle'], ['#1f4d3a', 'Vert sapin'], ['#2b2d42', 'Anthracite'], ['#1f1f1f', 'Noir'], ['#5b1414', 'Bordeaux'], ['#3b2f63', 'Prune']];
  // Palettes prêtes : couleur principale, colonne ou bandeau, titres et nom.
  const PALETTES = [
    { id: 'nuit-orange', name: 'Bleu nuit et orange', accent: '#e07a10', side: '#0f2846', title: '#0f2846' },
    { id: 'marine-dore', name: 'Marine et doré', accent: '#b08d3c', side: '#13294b', title: '#13294b' },
    { id: 'anthracite-corail', name: 'Anthracite et corail', accent: '#ef8354', side: '#2b2d42', title: '#2b2d42' },
    { id: 'sapin-sable', name: 'Vert sapin et sable', accent: '#b8955c', side: '#1f4d3a', title: '#1f4d3a' },
    { id: 'bordeaux-gris', name: 'Bordeaux et gris perle', accent: '#8c1c3a', side: '#f1f1f3', title: '#8c1c3a' },
    { id: 'acier', name: 'Bleu acier', accent: '#2f6690', side: '#e8f0f7', title: '#16425b' },
    { id: 'sarcelle', name: 'Sarcelle', accent: '#0b7f74', side: '#0b7f74', title: '#0b5f57' },
    { id: 'lavande', name: 'Violet et lavande', accent: '#6d28d9', side: '#f1ebff', title: '#4c1d95' },
    { id: 'securite', name: 'Noir et jaune sécurité', accent: '#f2b705', side: '#1f1f1f', title: '#1f1f1f' },
    { id: 'electrique', name: 'Gris et bleu électrique', accent: '#1f6feb', side: '#f3f4f6', title: '#111827' },
    { id: 'terre', name: 'Terre cuite', accent: '#c2562b', side: '#fbf1ea', title: '#7c2d12' },
    { id: 'mono', name: 'Monochrome', accent: '#222222', side: '#ffffff', title: '#111111' }
  ];
  const TITLE_STYLES = [['', 'Celui du thème'], ['rule', 'Filet'], ['caps', 'Capitales espacées'], ['bar', 'Barre'], ['pill', 'Pastille'], ['code', 'Technique']];
  const STYLE_KEYS = ['theme', 'accent', 'sideColor', 'titleColor', 'levelColor', 'palette', 'headFont', 'bodyFont', 'textSize', 'nameSize', 'titleStyle', 'icons', 'sideWidth'];
  const HEX = /^#[0-9a-f]{6}$/i;
  // Contraste (WCAG) entre deux couleurs.
  function luminance(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); }
  function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  const LAYOUTS = [
    { id: 'lateral', name: 'Colonne à gauche', hint: 'Photo, coordonnées et compétences dans une colonne ; parcours à droite. Le plus répandu.' },
    { id: 'lateral-d', name: 'Colonne à droite', hint: 'Le parcours d’abord, la colonne d’informations à droite.' },
    { id: 'ats', name: 'Une colonne (ATS)', hint: 'Tout sur une seule colonne : lu sans erreur par les logiciels de recrutement.' },
    { id: 'bandeau', name: 'Bandeau', hint: 'Un grand bandeau en haut avec nom, photo et coordonnées, puis deux colonnes.' },
    { id: 'deux', name: 'Deux colonnes', hint: 'Deux colonnes équilibrées sous l’en-tête : expériences à gauche, formation et atouts à droite.' },
    { id: 'frise', name: 'Frise chronologique', hint: 'Expériences et formations sur une ligne de temps : le parcours se lit d’un coup d’œil.' },
    { id: 'bento', name: 'Cartes (bento)', hint: 'Chaque rubrique dans une carte : très moderne et aéré.' },
    { id: 'hybride', name: 'Hybride', hint: 'Compétences clés en tête, puis le parcours : idéal quand on a peu d’expérience.' },
    { id: 'competences', name: 'Par compétences', hint: 'Compétences regroupées par domaine en premier, parcours résumé ensuite.' },
    { id: 'europass', name: 'Europass', hint: 'Titres des rubriques à gauche, contenu à droite, à la manière du format européen.' },
    { id: 'infographie', name: 'Infographique', hint: 'Chiffres clés en haut et grandes barres de compétences : très visuel.' },
    { id: 'centre', name: 'En-tête centré', hint: 'Photo et nom centrés, deux colonnes dessous : équilibré et élégant.' },
    { id: 'minimal', name: 'Minimaliste', hint: 'Sans aplat de couleur, grandes marges, filets fins : sobre et chic.' },
    { id: 'asym', name: 'Original asymétrique', hint: 'Bande verticale colorée, colonnes décalées : pour se démarquer.' }
  ];

  // Rubriques du CV. zone : main (parcours) ou side (atouts). type : text, list, tags, levels, refs.
  const CV_SECTIONS = [
    { id: 'profil', label: 'Profil', type: 'text', zone: 'main', on: true, help: '2 à 3 phrases : qui vous êtes, ce que vous cherchez, votre point fort.' },
    { id: 'experiences', label: 'Expériences professionnelles', type: 'list', zone: 'main', on: true, help: 'Stages (PFMP), jobs d’été, apprentissage : du plus récent au plus ancien.' },
    { id: 'formation', label: 'Formation', type: 'list', zone: 'main', on: true, help: 'Diplôme préparé, établissement, années. Le plus récent en premier.' },
    { id: 'projets', label: 'Réalisations et projets', type: 'list', zone: 'main', on: false, help: 'Chef-d’œuvre, projet d’atelier, installation réalisée…' },
    { id: 'engagement', label: 'Engagements et bénévolat', type: 'list', zone: 'main', on: false, help: 'Association, délégué de classe, club sportif, sapeur-pompier volontaire…' },
    { id: 'autre', label: 'Rubrique personnalisée', type: 'list', zone: 'main', on: false, custom: true, help: 'Donnez-lui le titre de votre choix (Prix, Séjours à l’étranger, Sport de haut niveau…).' },
    { id: 'perso2', label: 'Rubrique personnalisée 2', type: 'list', zone: 'main', on: false, custom: true, help: 'Donnez-lui le titre de votre choix.' },
    { id: 'perso3', label: 'Rubrique personnalisée 3', type: 'list', zone: 'main', on: false, custom: true, help: 'Donnez-lui le titre de votre choix.' },
    { id: 'references', label: 'Références', type: 'refs', zone: 'main', on: false, help: 'Tuteur de stage ou employeur qui accepte d’être contacté.' },
    { id: 'habilitations', label: 'Habilitations et certifications', type: 'tags', zone: 'side', on: true, help: 'Habilitations électriques, SST, CACES… Une par ligne.' },
    { id: 'competences', label: 'Compétences techniques', type: 'levels', zone: 'side', on: true, help: 'Ce que vous savez faire, avec votre niveau.' },
    { id: 'savoiretre', label: 'Qualités', type: 'tags', zone: 'side', on: true, help: 'Vos qualités professionnelles (3 à 6).' },
    { id: 'logiciels', label: 'Logiciels et outils', type: 'levels', zone: 'side', on: false, help: 'Logiciels de schéma, bureautique, appareils de mesure…' },
    { id: 'langues', label: 'Langues', type: 'levels', zone: 'side', on: true, help: 'Niveau : A1 à C2 ou « langue maternelle ».' },
    { id: 'permis', label: 'Permis et mobilité', type: 'tags', zone: 'side', on: false, help: 'Permis B (en cours), véhiculé, mobile sur la région…' },
    { id: 'interets', label: 'Centres d’intérêt', type: 'tags', zone: 'side', on: true, help: 'Précis et vrais : « football en club depuis 6 ans » plutôt que « sport ».' },
    { id: 'liens', label: 'Liens', type: 'tags', zone: 'side', on: false, help: 'Profil LinkedIn, portfolio… (adresse complète).' }
  ];
  const SUGGESTIONS = {
    habilitations: ['Habilitation électrique B1V', 'Habilitation électrique B2V', 'Habilitation électrique BR', 'Habilitation électrique BC', 'Habilitation électrique H0V', 'Habilitation électrique BE Manœuvre', 'Sauveteur secouriste du travail (SST)', 'Travail en hauteur', 'PRAP'],
    competences: ['Câblage d’armoires et de tableaux', 'Lecture de schémas électriques', 'Pose de chemins de câbles', 'Consignation et mise en sécurité', 'Mise en service et essais', 'Mesures électriques', 'Domotique KNX', 'Réseaux VDI', 'Photovoltaïque', 'Bornes de recharge (IRVE)', 'Automatismes industriels', 'Dépannage'],
    savoiretre: ['Rigueur', 'Ponctualité', 'Esprit d’équipe', 'Sens de la sécurité', 'Autonomie', 'Curiosité', 'Sens du contact', 'Organisation', 'Motivation'],
    logiciels: ['Word, Excel', 'SEE Electrical', 'QElectroTech', 'AutoCAD', 'Caneco', 'ETS (KNX)', 'Multimètre et pince ampèremétrique', 'Contrôleur d’installation'],
    langues: ['Français', 'Anglais', 'Espagnol', 'Allemand', 'Arabe', 'Portugais', 'Italien'],
    permis: ['Permis B', 'Permis B en cours', 'Permis AM', 'Véhiculé', 'Mobile sur toute la région'],
    interets: ['Football en club', 'Musique', 'Bricolage électronique', 'Jeux vidéo', 'Cuisine', 'Randonnée', 'Mécanique']
  };
  const LEVEL_NAMES = ['', 'Notions', 'Intermédiaire', 'Bon niveau', 'Très bon niveau', 'Expert'];
  // Langue des titres et mentions (le texte de l'élève n'est jamais traduit).
  const LANGS = [['fr', 'Français'], ['en', 'Anglais'], ['es', 'Espagnol']];
  const I18N = {
    en: { profil: 'Profile', experiences: 'Work experience', formation: 'Education', projets: 'Projects', engagement: 'Volunteering', autre: 'Additional information', perso2: 'Additional information', perso3: 'Additional information', references: 'References',
      habilitations: 'Certifications', competences: 'Technical skills', savoiretre: 'Soft skills', logiciels: 'Software and tools', langues: 'Languages', permis: 'Driving licence and mobility', interets: 'Interests', liens: 'Links',
      levels: ['', 'Basic', 'Intermediate', 'Good', 'Very good', 'Expert'], keys: ['Key figures', 'experiences', 'certifications', 'skills', 'languages'], key: 'Key skills',
      object: 'Subject: ', ref: 'Ref.: ', ps: 'P.S.: ', on: ', ', date: 'en-GB', blank: ['Name', 'Phone', 'Email', 'Address'] },
    es: { profil: 'Perfil', experiences: 'Experiencia profesional', formation: 'Formación', projets: 'Proyectos', engagement: 'Voluntariado', autre: 'Otros datos', perso2: 'Otros datos', perso3: 'Otros datos', references: 'Referencias',
      habilitations: 'Certificaciones', competences: 'Competencias técnicas', savoiretre: 'Cualidades', logiciels: 'Programas y herramientas', langues: 'Idiomas', permis: 'Permiso de conducir y movilidad', interets: 'Aficiones', liens: 'Enlaces',
      levels: ['', 'Nociones', 'Intermedio', 'Buen nivel', 'Muy buen nivel', 'Experto'], keys: ['Datos clave', 'experiencias', 'certificaciones', 'competencias', 'idiomas'], key: 'Competencias clave',
      object: 'Asunto: ', ref: 'Ref.: ', ps: 'P. D.: ', on: ', a ', date: 'es-ES', blank: ['Nombre', 'Teléfono', 'Correo', 'Dirección'] },
    fr: { levels: LEVEL_NAMES, keys: ['Chiffres clés', 'expériences', 'habilitations', 'compétences', 'langues'], key: 'Compétences clés', object: 'Objet : ', ref: 'Réf. : ', ps: 'P.-S. : ', on: ', le ', date: 'fr-FR', blank: ['Nom et prénom', 'Téléphone', 'E-mail', 'Adresse'] }
  };
  const tr = d => I18N[d.lang] || I18N.fr;
  // Pays visé : conseils propres à chaque marché du travail.
  const COUNTRIES = [['fr', 'France'], ['uk', 'Royaume-Uni'], ['us', 'États-Unis'], ['ca', 'Canada'], ['ch', 'Suisse'], ['eu', 'Europe (Europass)']];

  // Lettre de motivation : organisations, types et blocs.
  const LETTER_LAYOUTS = [
    { id: 'fr', name: 'Française classique', hint: 'Vos coordonnées à gauche, le destinataire à droite, puis lieu, date et objet : la présentation attendue en France.' },
    { id: 'bandeau', name: 'En-tête moderne', hint: 'Votre nom dans un bandeau de couleur, comme sur un CV moderne.' },
    { id: 'cv', name: 'Assortie au CV', hint: 'Le même en-tête que votre CV : les deux documents forment un ensemble.' },
    { id: 'lateral', name: 'Colonne latérale', hint: 'Vos coordonnées dans une colonne colorée, la lettre à droite.' },
    { id: 'minimal', name: 'Minimaliste', hint: 'Nom centré, filet fin, beaucoup d’air : sobre et élégant.' },
    { id: 'mail', name: 'Message e-mail', hint: 'Version courte à coller dans un e-mail ou une plateforme, avec le CV en pièce jointe.' }
  ];
  const LETTER_TYPES = {
    pfmp: { name: 'Stage (PFMP)', object: 'Demande de stage (PFMP) du [date de début] au [date de fin]',
      accroche: 'Élève en [classe] Bac Pro MELEC au lycée [nom du lycée], je recherche une entreprise d’accueil pour ma période de formation en milieu professionnel de [nombre] semaines, du [date de début] au [date de fin].' },
    apprentissage: { name: 'Apprentissage', object: 'Candidature à un contrat d’apprentissage · [formation visée]',
      accroche: 'Je prépare un [diplôme] et je souhaite poursuivre en [formation visée] en alternance : je serais heureux de le faire au sein de votre entreprise comme apprenti.' },
    emploi: { name: 'Premier emploi', object: 'Candidature au poste de [intitulé du poste]',
      accroche: 'Titulaire du Bac Pro MELEC, je souhaite mettre au service de votre entreprise les compétences acquises au lycée et lors de mes stages.' },
    spontanee: { name: 'Candidature spontanée', object: 'Candidature spontanée · [métier visé]',
      accroche: 'Passionné par les installations électriques, je me permets de vous proposer ma candidature, même si aucun poste n’est publié aujourd’hui.' },
    offre: { name: 'Réponse à une offre', object: 'Réponse à votre offre « [intitulé de l’offre] »',
      accroche: 'Votre offre d’[intitulé du poste] publiée sur [site] le [date] a retenu toute mon attention : mon profil correspond à vos attentes.' },
    etudes: { name: 'Poursuite d’études', object: 'Candidature en [formation visée]',
      accroche: 'Élève en terminale Bac Pro MELEC, je souhaite intégrer votre [formation visée] pour approfondir [domaine].' }
  };
  const LETTER_BLOCKS = [
    { id: 'appel', label: 'Formule d’appel', model: 'Madame, Monsieur,', tips: ['Madame,', 'Monsieur,', 'Madame, Monsieur,'] },
    { id: 'accroche', label: 'Accroche', help: 'Pourquoi vous écrivez, en une ou deux phrases.', tips: ['Votre annonce a retenu toute mon attention…', 'Élève en Bac Pro MELEC, je…', 'Sur les conseils de…'] },
    { id: 'vous', label: 'Vous · l’entreprise', help: 'Ce que vous savez d’elle et pourquoi vous la choisissez.', model: 'Votre entreprise intervient sur [type de chantiers] et est reconnue pour [point fort] : c’est l’environnement dans lequel je veux progresser.', tips: ['Votre entreprise est reconnue pour…', 'J’ai découvert vos chantiers…', 'Vos valeurs de…'] },
    { id: 'moi', label: 'Moi · mes atouts', help: 'Vos compétences, avec des preuves concrètes (stage, réalisation).', model: 'Lors de ma dernière période de stage chez [entreprise], j’ai [réalisation précise]. Je sais [compétence] et je suis titulaire de l’habilitation [niveau].', tips: ['Lors de mon stage chez…', 'Je suis titulaire de l’habilitation…', 'J’ai appris à…'] },
    { id: 'nous', label: 'Nous · le projet commun', help: 'Ce que vous apporterez et ce que vous apprendrez.', model: 'Rejoindre votre équipe me permettrait de progresser en [domaine], tout en vous apportant mon sérieux, ma ponctualité et ma motivation.', tips: ['Je souhaite contribuer à…', 'Ce stage me permettra de…'] },
    { id: 'dispo', label: 'Disponibilités', on: false, help: 'Dates, mobilité, permis.', model: 'Je suis disponible à partir du [date] et peux me déplacer sur [secteur].', tips: ['Je suis disponible à partir du…', 'Je suis mobile sur…'] },
    { id: 'conclusion', label: 'Conclusion', help: 'Demandez un entretien.', model: 'Je serais heureux de vous présenter ma motivation lors d’un entretien, à la date qui vous conviendra.', tips: ['Je me tiens à votre disposition…', 'Dans l’attente de votre réponse…'] },
    { id: 'libre1', label: 'Paragraphe libre', on: false, custom: true, help: 'Un paragraphe en plus, à placer où vous voulez.', tips: ['Par ailleurs,', 'Je souhaite également préciser que…'] },
    { id: 'libre2', label: 'Paragraphe libre 2', on: false, custom: true, help: 'Un paragraphe en plus, à placer où vous voulez.', tips: ['Enfin,', 'Je tiens à ajouter que…'] },
    { id: 'politesse', label: 'Formule de politesse', model: 'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.', tips: ['Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.', 'Veuillez recevoir, Madame, Monsieur, mes sincères salutations.', 'Bien cordialement,'] }
  ];
  const LETTER_OPTIONAL = [
    { id: 'expediteur', label: 'Mes coordonnées' }, { id: 'destinataire', label: 'Destinataire' }, { id: 'date', label: 'Lieu et date' },
    { id: 'objet', label: 'Objet' }, { id: 'ref', label: 'Référence de l’offre' }, { id: 'signature', label: 'Signature' },
    { id: 'ps', label: 'P.-S.' }, { id: 'pj', label: 'Pièce jointe' }
  ];

  // Caractères que le PDF ne sait pas écrire avec ses polices intégrées : remplacés partout,
  // pour que l'aperçu et le PDF soient identiques.
  const MAP = { '‑': '-', '‐': '-', '−': '-', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '→': '>', '←': '<', '✓': 'v', '✔': 'v', '★': '*', '•': '•', '″': '"', '′': '\'', '―': '—', 'ﬁ': 'fi', 'ﬂ': 'fl', 'œ': 'œ' };
  const ALLOWED = /[\x20-\x7e\xa0-\xffŒœŠšŸŽžƒˆ˜–—‘’‚“”„†‡•…‰‹›€™\n]/;
  function safe(text) {
    let out = '';
    for (const char of String(text ?? '').normalize('NFC')) {
      if (MAP[char] !== undefined) out += MAP[char];
      else if (ALLOWED.test(char)) out += char;
      else {
        const base = char.normalize('NFD').replace(/[̀-ͯ]/g, '');
        out += base && ALLOWED.test(base[0]) ? base : '';
      }
    }
    return out;
  }
  const str = (value, max = 2000) => String(value ?? '').slice(0, max);
  const tid = () => Math.random().toString(36).slice(2, 10);
  const pick = (value, list, fallback) => (list.includes(value) ? value : fallback);

  // ───── Données : valeurs par défaut et nettoyage (tout ce qui vient de la base est vérifié) ─────
  const emptyItem = () => ({ id: tid(), title: '', org: '', place: '', start: '', end: '', desc: '' });
  function newCv(person = {}) {
    const sections = {};
    for (const s of CV_SECTIONS) sections[s.id] = { on: s.on, title: '' , ...(s.type === 'text' ? { text: '' } : s.type === 'list' || s.type === 'refs' ? { items: [] } : s.type === 'tags' ? { tags: [] } : { levels: [] }) };
    sections.experiences.items = [emptyItem()];
    sections.formation.items = [{ ...emptyItem(), title: 'Bac Pro MELEC (Métiers de l’électricité et de ses environnements connectés)' }];
    sections.langues.levels = [{ label: 'Français', level: 5, detail: 'Langue maternelle' }, { label: 'Anglais', level: 2, detail: 'A2' }];
    return clean('cv', {
      v: 1, layout: 'lateral', theme: 'moderne', accent: '', photoShape: '', levelStyle: 'bars', density: 'normal', fit: true,
      person: { first: person.first || '', last: person.last || '', title: '', email: person.email || '', phone: '', city: '', country: '', address: '', birth: '', web: '' },
      photo: '', order: CV_SECTIONS.map(s => s.id), sections
    });
  }
  function newLetter(person = {}, type = 'pfmp') {
    const blocks = {};
    for (const b of LETTER_BLOCKS) blocks[b.id] = { on: b.on !== false, text: '' };
    return clean('lm', {
      v: 1, layout: 'fr', theme: 'moderne', accent: '', type, justify: true,
      person: { first: person.first || '', last: person.last || '', title: '', email: person.email || '', phone: '', address: '', city: '', country: '' },
      recipient: { company: '', contact: '', service: '', address: '', city: '', country: '' },
      place: '', date: '', object: '', ref: '', ps: '', pj: 'Pièce jointe : curriculum vitae',
      sign: { mode: 'typed', image: '' },
      show: { expediteur: true, destinataire: true, date: true, objet: true, ref: false, signature: true, ps: false, pj: true },
      order: LETTER_BLOCKS.map(b => b.id), blocks
    });
  }
  const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  function cleanImage(value, max) { return typeof value === 'string' && value.length <= max && IMG.test(value) ? value : ''; }
  function cleanOrder(order, ids) {
    const seen = new Set();
    const list = (Array.isArray(order) ? order : []).filter(id => ids.includes(id) && !seen.has(id) && seen.add(id));
    return [...list, ...ids.filter(id => !seen.has(id))];
  }
  function cleanStyle(d) {
    const keys = FONT_LIST.map(f => f[0]);
    const old = OLD_FONT[d.font] || '';
    return {
      sideColor: HEX.test(d.sideColor || '') ? d.sideColor : '', titleColor: HEX.test(d.titleColor || '') ? d.titleColor : '',
      levelColor: HEX.test(d.levelColor || '') ? d.levelColor : '', palette: PALETTES.some(p => p.id === d.palette) ? d.palette : '',
      headFont: pick(d.headFont ?? old, ['', ...keys], ''), bodyFont: pick(d.bodyFont ?? old, ['', ...keys], ''),
      textSize: pick(d.textSize, ['s', 'm', 'l'], 'm'), nameSize: pick(d.nameSize, ['s', 'm', 'l'], 'm'),
      titleStyle: pick(d.titleStyle, ['', 'rule', 'caps', 'bar', 'pill', 'code'], ''), icons: d.icons !== false,
      sideWidth: pick(d.sideWidth, ['narrow', 'normal', 'wide'], 'normal')
    };
  }
  function clean(kind, raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    const themeIds = THEMES.map(t => t.id);
    const common = {
      v: 1, theme: pick(d.theme, themeIds, 'moderne'), accent: /^#[0-9a-f]{6}$/i.test(d.accent || '') ? d.accent : '',
      ...cleanStyle(d),
      lang: pick(d.lang, ['fr', 'en', 'es'], 'fr'), country: pick(d.country, COUNTRIES.map(c => c[0]), 'fr')
    };
    const p = d.person || {};
    if (kind === 'cv') {
      const sections = {};
      const src = d.sections || {};
      for (const s of CV_SECTIONS) {
        const x = src[s.id] || {};
        const base = { on: x.on === undefined ? s.on : Boolean(x.on), title: str(x.title, 60) };
        if (s.type === 'text') base.text = str(x.text, 1200);
        else if (s.type === 'list') base.items = (Array.isArray(x.items) ? x.items : []).slice(0, 12).map(i => ({ id: str(i?.id, 12) || tid(), title: str(i?.title, 160), org: str(i?.org, 120), place: str(i?.place, 80), start: str(i?.start, 30), end: str(i?.end, 30), desc: str(i?.desc, 900) }));
        else if (s.type === 'refs') base.items = (Array.isArray(x.items) ? x.items : []).slice(0, 4).map(i => ({ id: str(i?.id, 12) || tid(), name: str(i?.name, 80), role: str(i?.role, 100), org: str(i?.org, 100), contact: str(i?.contact, 120) }));
        else if (s.type === 'tags') base.tags = (Array.isArray(x.tags) ? x.tags : []).slice(0, 16).map(t => str(t, 120));
        else base.levels = (Array.isArray(x.levels) ? x.levels : []).slice(0, 14).map(l => ({ label: str(l?.label, 80), level: Math.min(5, Math.max(1, Math.round(Number(l?.level) || 3))), detail: str(l?.detail, 40) }));
        sections[s.id] = base;
      }
      return {
        ...common, layout: pick(d.layout, LAYOUTS.map(l => l.id), 'lateral'),
        photoShape: pick(d.photoShape, ['', 'round', 'rounded', 'square', 'none'], ''),
        levelStyle: pick(d.levelStyle, ['bars', 'dots', 'text'], 'bars'),
        photoSize: pick(d.photoSize, ['s', 'm', 'l'], 'm'), photoBorder: Boolean(d.photoBorder),
        density: pick(d.density, ['airy', 'normal', 'compact'], 'normal'), fit: d.fit !== false,
        person: { first: str(p.first, 60), last: str(p.last, 60), title: str(p.title, 120), email: str(p.email, 120), phone: str(p.phone, 30), city: str(p.city, 80), country: str(p.country, 60), address: str(p.address, 160), birth: str(p.birth, 40), web: str(p.web, 160) },
        photo: cleanImage(d.photo, 200000),
        photoPos: { x: Math.min(100, Math.max(0, Number(d.photoPos?.x ?? 50))), y: Math.min(100, Math.max(0, Number(d.photoPos?.y ?? 50))) },
        order: cleanOrder(d.order, CV_SECTIONS.map(s => s.id)), sections
      };
    }
    const blocks = {};
    for (const b of LETTER_BLOCKS) blocks[b.id] = { on: d.blocks?.[b.id]?.on === undefined ? b.on !== false : Boolean(d.blocks[b.id].on), text: str(d.blocks?.[b.id]?.text, 1500) };
    const r = d.recipient || {};
    const show = {};
    for (const o of LETTER_OPTIONAL) show[o.id] = d.show?.[o.id] === undefined ? !['ref', 'ps'].includes(o.id) : Boolean(d.show[o.id]);
    return {
      ...common, layout: pick(d.layout, LETTER_LAYOUTS.map(l => l.id), 'fr'), type: pick(d.type, Object.keys(LETTER_TYPES), 'pfmp'),
      justify: d.justify !== false,
      person: { first: str(p.first, 60), last: str(p.last, 60), title: str(p.title, 120), email: str(p.email, 120), phone: str(p.phone, 30), address: str(p.address, 160), city: str(p.city, 80), country: str(p.country, 60) },
      recipient: { company: str(r.company, 120), contact: str(r.contact, 120), service: str(r.service, 120), address: str(r.address, 160), city: str(r.city, 80), country: str(r.country, 60) },
      place: str(d.place, 60), date: str(d.date, 40), object: str(d.object, 200), ref: str(d.ref, 80), ps: str(d.ps, 400), pj: str(d.pj, 120),
      sign: { mode: pick(d.sign?.mode, ['typed', 'drawn', 'image'], 'typed'), image: cleanImage(d.sign?.image, 120000) },
      show, order: cleanOrder(d.order, LETTER_BLOCKS.map(b => b.id)), blocks
    };
  }

  // Textes de la lettre (pour le correcteur et le compteur de mots).
  const words = text => (String(text || '').match(/[\p{L}\p{N}’'-]+/gu) || []).length;
  function letterWords(d) { return d.order.filter(id => d.blocks[id].on).reduce((n, id) => n + words(d.blocks[id].text), 0); }
  // Score de complétude du CV (0 à 100) et conseils.
  function cvScore(d) {
    const tips = [];
    let score = 0;
    const p = d.person;
    if (p.first && p.last) score += 10; else tips.push('Indiquez votre prénom et votre nom.');
    if (p.title) score += 10; else tips.push('Ajoutez un titre sous votre nom (ex. : « Électricien · recherche stage PFMP »).');
    if (p.email && p.phone) score += 10; else tips.push('Un e-mail et un téléphone sont indispensables.');
    if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(p.email || '') || !p.email) score += 0; else tips.push('L’adresse e-mail semble incorrecte.');
    const on = id => d.sections[id].on;
    if (on('profil') && d.sections.profil.text.trim().length > 60) score += 15; else tips.push('Rédigez un profil de 2 à 3 phrases.');
    const exp = d.sections.experiences.items.filter(i => i.title.trim());
    if (on('experiences') && exp.length) score += 15; else tips.push('Ajoutez au moins une expérience (stage, job d’été).');
    if (exp.length && exp.every(i => i.desc.trim())) score += 10; else if (exp.length) tips.push('Décrivez vos missions sous chaque expérience.');
    if (on('formation') && d.sections.formation.items.some(i => i.title.trim())) score += 10; else tips.push('Indiquez votre formation.');
    if (on('competences') && d.sections.competences.levels.filter(l => l.label.trim()).length >= 3) score += 10; else tips.push('Listez au moins 3 compétences techniques.');
    if (on('habilitations') && d.sections.habilitations.tags.filter(t => t.trim()).length) score += 5; else tips.push('Vos habilitations électriques sont un vrai atout : ajoutez-les.');
    if (d.photo || resolved(d).photo === 'none') score += 5;
    return { score: Math.min(100, score), tips: tips.slice(0, 4) };
  }

  // Contrôles de qualité affichés à côté de l'aperçu (✓ réussi, ! à améliorer).
  function cvChecks(d, pages = 1) {
    const r = resolved(d), out = [];
    const on = id => d.sections[id].on;
    out.push([pages === 1, pages === 1 ? '1 page' : pages + ' pages : visez une seule page (densité compacte, rubriques à masquer)']);
    const hab = on('habilitations') && d.sections.habilitations.tags.some(t => t.trim());
    out.push([hab, hab ? 'Habilitations visibles' : 'Ajoutez vos habilitations électriques (B1V, BR…)']);
    const ats = r.t.ats || d.layout === 'ats';
    out.push([ats, ats ? 'Lisible par les logiciels de recrutement (ATS)' : 'Thème graphique : pour une grande entreprise, préférez un thème « ATS »']);
    const exps = d.sections.experiences.items.filter(i => i.title.trim());
    exps.forEach((item, index) => { if (!/\d/.test(item.desc)) out.push([false, 'Ajoutez un résultat chiffré à l’expérience ' + (index + 1) + ' (« 12 logements raccordés »)']); });
    if (exps.length && exps.every(i => /\d/.test(i.desc))) out.push([true, 'Résultats chiffrés dans les expériences']);
    const lines = exps.flatMap(i => i.desc.split('\n').filter(l => /^\s*[-•*]/.test(l)).map(l => l.replace(/^\s*[-•*]\s*/, '')));
    if (lines.length) { const weak = lines.filter(l => /^(je|j’|j'|il|on|nous)\b/i.test(l) || /^[a-zà-ÿ]/.test(l) || l.split(/\s+/).length < 3); out.push([weak.length === 0, weak.length ? 'Rédigez chaque mission comme une action précise, sans « je » (« Câblage de 8 tableaux… »)' : 'Missions rédigées comme des actions précises']); }
    const p = d.person;
    if (['uk', 'us', 'ca'].includes(d.country)) {
      const ok = !d.photo && !p.birth;
      out.push([ok, ok ? 'Sans photo ni âge, comme attendu au ' + (d.country === 'ca' ? 'Canada' : d.country === 'us' ? 'États-Unis' : 'Royaume-Uni') : 'Pour ce pays, retirez la photo et l’âge (risque de discrimination à l’embauche)']);
      if (d.lang === 'fr' && d.country !== 'ca') out.push([false, 'Choisissez l’anglais comme langue des titres']);
    }
    if (d.country === 'ch') out.push([Boolean(d.photo && p.birth), d.photo && p.birth ? 'Photo et âge présents, comme attendu en Suisse' : 'En Suisse, ajoutez une photo, votre âge et votre nationalité ou permis de travail']);
    if (d.country === 'eu') out.push([d.layout === 'europass', d.layout === 'europass' ? 'Organisation Europass' : 'Choisissez l’organisation « Europass »']);
    out.push([Boolean(p.email && p.phone), p.email && p.phone ? 'E-mail et téléphone présents' : 'E-mail et téléphone indispensables']);
    if (p.email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(p.email)) out.push([false, 'Adresse e-mail à vérifier']);
    return out;
  }
  function letterChecks(d, cvText = '') {
    const out = [];
    const body = d.order.filter(id => d.blocks[id].on).map(id => d.blocks[id].text).join('\n');
    const n = letterWords(d);
    out.push([n >= 250 && n <= 400, n + ' mots ' + (n < 250 ? '(un peu court : visez 250 à 400)' : n > 400 ? '(trop long : visez 250 à 400)' : '(longueur idéale)')]);
    const company = d.recipient.company.trim();
    const cited = company ? body.toLocaleLowerCase('fr').split(company.toLocaleLowerCase('fr')).length - 1 : 0;
    out.push([cited >= 1, !company ? 'Indiquez l’entreprise destinataire' : cited ? 'Entreprise citée ' + cited + ' fois' : 'Citez l’entreprise dans la lettre (paragraphe « Vous »)']);
    const objectOk = d.show.objet && d.object.trim().length > 12 && !/\[/.test(d.object);
    out.push([objectOk, objectOk ? 'Objet précis' : 'Précisez l’objet (dates, poste visé)']);
    const interview = /entretien|rencontr|interview|meet|entrevista|reuni/i.test(body);
    out.push([interview, interview ? 'Demande d’entretien' : 'Demandez un entretien dans la conclusion']);
    const holes = (body + d.object).match(/\[[^\]]{2,60}\]/g);
    if (holes) out.push([false, 'Passages entre crochets à compléter : ' + [...new Set(holes)].slice(0, 3).join(', ')]);
    if (cvText) {
      const sentences = cvText.split(/[\n.]/).map(x => x.trim().toLocaleLowerCase('fr')).filter(x => x.length > 35);
      const copied = sentences.some(x => body.toLocaleLowerCase('fr').includes(x));
      out.push([!copied, copied ? 'Évitez de recopier le CV mot pour mot : racontez une situation' : 'Pas de copie du CV mot pour mot']);
    }
    return out;
  }

  function resolved(d) {
    const t = THEMES.find(x => x.id === d.theme) || THEMES[3];
    const side = d.sideColor || t.side;
    return {
      t, accent: d.accent || t.accent, side, sideInk: d.sideColor ? (isDark(d.sideColor) ? '#ffffff' : '#1d2530') : t.sideInk,
      title: d.titleColor || (!d.accent && t.ink ? t.ink : d.accent || t.accent),
      level: d.levelColor || '', titleStyle: d.titleStyle || t.title,
      headKey: d.headFont || t.head, bodyKey: d.bodyFont || t.body,
      head: FONTS[d.headFont || t.head], body: FONTS[d.bodyFont || t.body],
      photo: d.photoShape || t.photo
    };
  }
  // Alertes de lisibilité (contraste insuffisant).
  function styleWarnings(d) {
    const r = resolved(d), out = [];
    if ((d.accent || d.titleColor) && contrast(r.title, '#ffffff') < 3) out.push('Les titres et le nom sont peu lisibles sur le fond blanc : choisissez une couleur de titres plus foncée.');
    if (contrast(r.accent, '#ffffff') < 2 && r.titleStyle === 'pill') out.push('Le texte blanc des pastilles de titre est peu lisible sur cette couleur principale.');
    if ((d.accent || d.sideColor) && r.side !== '#ffffff' && contrast(r.accent, r.side) < 1.6) out.push('La couleur principale se confond avec la colonne (icônes et barres peu visibles).');
    if (r.level && contrast(r.level, isDark(r.side) ? r.side : '#ffffff') < 1.6) out.push('Les barres de niveau se voient mal : choisissez une autre couleur de barres.');
    return out;
  }

  // ───── Fabrication de la page ─────
  function h(tag, cls, ...children) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === '') continue;
      node.append(typeof child === 'string' ? safe(child) : child);
    }
    return node;
  }
  const ICONS = {
    mail: 'M3 6h18v12H3z M3 6l9 7 9-7', phone: 'M6 3h4l1 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 1v4a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z',
    pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', cake: 'M4 21h16v-8H4z M4 16c2.7 1.5 5.3 1.5 8 0s5.3-1.5 8 0 M12 13V9 M12 6.5v-2',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'od-ico'); svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICONS[name]); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    return svg;
  }
  // Texte sur plusieurs lignes : les lignes commençant par « - » ou « • » deviennent une liste à puces.
  function richText(text, cls = 'od-p') {
    const lines = String(text || '').split('\n').map(l => l.trimEnd()).filter(l => l.trim());
    const out = [];
    let list = null;
    for (const line of lines) {
      const bullet = line.match(/^\s*[-•*]\s+(.*)$/);
      if (bullet) { if (!list) { list = h('ul', 'od-ul'); out.push(list); } list.append(h('li', 'od-keep', h('span', 'od-bullet'), bullet[1])); }
      else { list = null; out.push(h('p', cls + ' od-keep', line)); }
    }
    return out;
  }
  // Adresse : une ligne par retour à la ligne saisi par l'élève (lignes vides ignorées).
  const textLines = text => String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const withBreaks = list => list.flatMap((l, i) => i ? [document.createElement('br'), l] : [l]);
  // Adresse, puis code postal et ville, puis pays : chacun sur sa ligne (comme sur une enveloppe).
  function addressLines(p) {
    return [...textLines(p.address), ...textLines(p.city), ...textLines(p.country)];
  }
  function contactLines(p, withIcons = true) {
    const rows = [['mail', p.email], ['phone', p.phone], ['pin', addressLines(p)], ['cake', p.birth], ['link', p.web]];
    return rows.filter(([, v]) => Array.isArray(v) ? v.length : v && v.trim()).map(([k, v]) => h('div', 'od-contact' + (Array.isArray(v) && v.length > 1 ? ' od-contact-multi' : ''), withIcons ? icon(k) : null, h('span', 'od-contact-t', Array.isArray(v) ? withBreaks(v) : v)));
  }
  function photoNode(d, shape) {
    if (!d.photo || shape === 'none') return null;
    const img = document.createElement('img');
    img.className = 'od-photo od-photo-' + shape;
    img.src = d.photo; img.alt = '';
    img.style.objectPosition = (d.photoPos?.x ?? 50) + '% ' + (d.photoPos?.y ?? 50) + '%';
    return img;
  }
  function sectionTitle(d, s) { return (d.sections[s.id].title || '').trim() || tr(d)[s.id] || s.label; }
  function levelNode(d, l) {
    const name = l.detail || tr(d).levels[l.level];
    if (d.levelStyle === 'text') return h('div', 'od-level od-keep', h('span', 'od-level-l', l.label), h('span', 'od-level-d', ' — ' + name));
    const meter = d.levelStyle === 'dots'
      ? h('div', 'od-dots', [1, 2, 3, 4, 5].map(i => h('span', 'od-dot' + (i <= l.level ? ' on' : ''))))
      : h('div', 'od-bar', h('span', 'od-bar-in'));
    if (d.levelStyle !== 'dots') meter.firstChild.style.width = (l.level * 20) + '%';
    return h('div', 'od-level od-keep', h('div', 'od-level-row', h('span', 'od-level-l', l.label), l.detail ? h('span', 'od-level-d', l.detail) : null), meter);
  }
  function dates(i) { return [i.start, i.end].filter(x => x && x.trim()).join(' – '); }
  function sectionBody(d, s, opts = {}) {
    const x = d.sections[s.id];
    if (s.type === 'text') return x.text.trim() ? richText(x.text) : null;
    if (s.type === 'tags') {
      const tags = x.tags.filter(t => t.trim());
      if (!tags.length) return null;
      if (opts.inline) return h('p', 'od-p od-keep', tags.join(' · '));
      if (s.id === 'habilitations' || s.id === 'liens' || s.id === 'permis') return h('ul', 'od-ul od-ul-side', tags.map(t => h('li', 'od-keep', h('span', 'od-bullet'), t)));
      return h('div', 'od-tags od-keep', tags.map(t => h('span', 'od-tag', t)));
    }
    if (s.type === 'levels') {
      const levels = x.levels.filter(l => l.label.trim());
      if (!levels.length) return null;
      if (opts.inline) return h('p', 'od-p od-keep', levels.map(l => l.label + ' (' + (l.detail || tr(d).levels[l.level]).toLowerCase() + ')').join(' · '));
      return h('div', 'od-levels', levels.map(l => levelNode(d, l)));
    }
    if (s.type === 'refs') {
      const items = x.items.filter(i => i.name.trim());
      if (!items.length) return null;
      return h('div', 'od-refs', items.map(i => h('div', 'od-ref od-keep', h('strong', 'od-item-t', i.name), h('div', 'od-item-o', [i.role, i.org].filter(Boolean).join(' · ')), i.contact ? h('div', 'od-item-m', i.contact) : null)));
    }
    const items = x.items.filter(i => i.title.trim() || i.org.trim() || i.desc.trim());
    if (!items.length) return null;
    return h('div', 'od-items' + (opts.timeline ? ' od-timeline' : '') + (opts.compact ? ' od-compact' : ''), items.map(i => h('div', 'od-item od-keep',
      opts.timeline ? h('div', 'od-item-date', dates(i)) : null,
      h('div', 'od-item-body', opts.timeline ? h('span', 'od-tl-dot') : null,
        h('div', 'od-item-head', h('strong', 'od-item-t', i.title), !opts.timeline && dates(i) ? h('span', 'od-item-date', dates(i)) : null),
        i.org || i.place ? h('div', 'od-item-o', [i.org, i.place].filter(x => x && x.trim()).join(' · ')) : null,
        i.desc.trim() ? h('div', 'od-item-d', richText(i.desc, 'od-p')) : null))));
  }
  function section(d, s, opts = {}) {
    const body = sectionBody(d, s, opts);
    if (!body) return null;
    const node = h('section', 'od-sec od-sec-' + s.zone + ' od-sec-' + s.id + (opts.card ? ' od-card' : ''), h('h2', 'od-h od-keep od-keep-next', resolved(d).titleStyle === 'code' ? h('span', 'od-code-mark', '> ') : null, sectionTitle(d, s)), body);
    return node;
  }
  function visibleSections(d, zone) {
    return d.order.map(id => CV_SECTIONS.find(s => s.id === id)).filter(s => s && d.sections[s.id].on && (!zone || s.zone === zone));
  }
  function nameBlock(p, cls = '') {
    return h('div', 'od-namebox ' + cls, h('h1', 'od-name', h('span', 'od-first', p.first), p.first && p.last ? ' ' : '', h('span', 'od-last', p.last)), p.title ? h('p', 'od-title', p.title) : null);
  }
  const TALL_FONTS = ['oswald', 'bigshoulders'];
  const SIZE = { s: 0.94, m: 1, l: 1.07 }, NAME = { s: 0.82, m: 1, l: 1.18 }, PHOTO = { s: 0.8, m: 1, l: 1.2 }, SIDE_W = { narrow: 232, normal: 268, wide: 304 };
  function applyVars(page, d, r) {
    page.style.setProperty('--a', r.accent);
    page.style.setProperty('--side', r.side);
    page.style.setProperty('--side-ink', r.sideInk);
    page.style.setProperty('--ff-h', r.head);
    page.style.setProperty('--ff-b', r.body);
    page.style.setProperty('--a-ink', r.title);
    page.style.setProperty('--lv', r.level || r.accent);
    page.style.setProperty('--name-k', String(NAME[d.nameSize] || 1));
    page.style.setProperty('--photo-k', String(PHOTO[d.photoSize] || 1));
    page.style.setProperty('--side-w', (SIDE_W[d.sideWidth] || 268) + 'px');
    // Polices hautes (Oswald, Big Shoulders) : un peu plus d'interligne pour les titres sur deux lignes.
    page.style.setProperty('--lh-h', TALL_FONTS.includes(r.headKey) ? '1.5' : '1.34');
    page.dataset.size = String(SIZE[d.textSize] || 1);
    page.classList.toggle('od-side-dark', isDark(r.side));
    page.classList.toggle('od-side-tinted', r.side !== '#ffffff');
    page.classList.toggle('od-no-icons', d.icons === false);
    page.classList.toggle('od-lvc', Boolean(r.level));
    page.classList.toggle('od-photo-bordered', Boolean(d.photoBorder));
    page.classList.toggle('od-custom-side', Boolean(d.sideColor));
  }
  function isDark(hex) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) < 140;
  }
  function renderCv(d, options = {}) {
    d = clean('cv', d);
    const r = resolved(d);
    const page = h('div', 'od-page od-cv od-l-' + d.layout + ' od-t-' + r.t.id + ' od-title-' + r.titleStyle + (r.t.caps ? ' od-caps' : '') + ' od-lv-' + d.levelStyle + ' od-d-' + d.density);
    applyVars(page, d, r);
    page.style.setProperty('--k', String(options.scale || 1));
    const p = d.person;
    const photo = () => photoNode(d, r.photo);
    const mainSecs = (opts) => visibleSections(d, 'main').map(s => section(d, s, opts));
    const sideSecs = (opts) => visibleSections(d, 'side').map(s => section(d, s, opts));
    const L = d.layout;
    if (L === 'lateral' || L === 'lateral-d') {
      const side = h('aside', 'od-side', photo(), h('div', 'od-contacts', contactLines(p)), sideSecs());
      const main = h('main', 'od-main', nameBlock(p), mainSecs());
      page.append(h('div', 'od-grid', L === 'lateral' ? [side, main] : [main, side]));
    } else if (L === 'ats') {
      page.append(h('header', 'od-head od-head-ats', nameBlock(p, 'od-center'), h('div', 'od-contacts od-contacts-line', contactLines(p, false))),
        h('main', 'od-main od-one', mainSecs(), sideSecs({ inline: true })));
    } else if (L === 'bandeau') {
      page.append(h('header', 'od-band', photo(), h('div', 'od-band-txt', nameBlock(p), h('div', 'od-contacts od-contacts-line', contactLines(p)))),
        h('div', 'od-grid od-grid-band', h('main', 'od-main', mainSecs()), h('aside', 'od-side od-side-plain', sideSecs())));
    } else if (L === 'deux') {
      const left = visibleSections(d, 'main').filter(s => s.id !== 'formation').map(s => section(d, s));
      const right = [section(d, CV_SECTIONS.find(s => s.id === 'formation')), ...sideSecs()].filter(Boolean);
      if (!d.sections.formation.on) right.shift();
      page.append(h('header', 'od-head od-head-two', nameBlock(p), photo(), h('div', 'od-contacts od-contacts-line', contactLines(p))),
        h('div', 'od-grid od-grid-two', h('main', 'od-main', left), h('aside', 'od-side od-side-plain', d.sections.formation.on ? right : right)));
    } else if (L === 'frise') {
      page.append(h('header', 'od-head od-head-frise', photo(), nameBlock(p), h('div', 'od-contacts od-contacts-line', contactLines(p))),
        h('div', 'od-grid od-grid-frise', h('main', 'od-main', visibleSections(d, 'main').map(s => section(d, s, { timeline: s.type === 'list' }))), h('aside', 'od-side od-side-soft', sideSecs())));
    } else if (L === 'hybride') {
      const keyIds = ['competences', 'habilitations'];
      const key = visibleSections(d, 'side').filter(s => keyIds.includes(s.id)).map(s => section(d, s, { card: true }));
      const rest = visibleSections(d, 'side').filter(s => !keyIds.includes(s.id)).map(s => section(d, s, { inline: true }));
      page.append(h('header', 'od-head od-head-two', nameBlock(p), photo(), h('div', 'od-contacts od-contacts-line', contactLines(p))),
        h('div', 'od-hyb-key', key), h('main', 'od-main od-one', mainSecs(), h('div', 'od-hyb-rest', rest)));
    } else if (L === 'competences') {
      const skillIds = ['competences', 'habilitations', 'logiciels', 'savoiretre'];
      const skills = visibleSections(d, 'side').filter(s => skillIds.includes(s.id)).map(s => section(d, s, { card: true }));
      const profil = d.sections.profil.on ? section(d, CV_SECTIONS[0]) : null;
      const main = visibleSections(d, 'main').filter(s => s.id !== 'profil').map(s => section(d, s, { compact: true }));
      const rest = visibleSections(d, 'side').filter(s => !skillIds.includes(s.id)).map(s => section(d, s, { inline: true }));
      page.append(h('header', 'od-head od-head-two', nameBlock(p), photo(), h('div', 'od-contacts od-contacts-line', contactLines(p))),
        h('main', 'od-main od-one', profil, h('div', 'od-skill-grid', skills), main, h('div', 'od-hyb-rest', rest)));
    } else if (L === 'europass') {
      const rows = [...visibleSections(d, 'main'), ...visibleSections(d, 'side')].map(s => { const body = sectionBody(d, s, { inline: s.zone === 'side' && s.type !== 'levels' }); return body ? h('section', 'od-eu-row od-sec-' + s.id, h('h2', 'od-h od-eu-h od-keep od-keep-next', sectionTitle(d, s)), h('div', 'od-eu-body', body)) : null; });
      page.append(h('header', 'od-eu-head', h('div', 'od-eu-left', photo()), h('div', 'od-eu-id', nameBlock(p), h('div', 'od-contacts', contactLines(p)))), h('main', 'od-eu-main', rows));
    } else if (L === 'infographie') {
      const S = d.sections, t = tr(d);
      const count = (id, f) => S[id].on ? f(S[id]) : 0;
      const figures = [[count('experiences', x => x.items.filter(i => i.title.trim()).length), t.keys[1]], [count('habilitations', x => x.tags.filter(v => v.trim()).length), t.keys[2]], [count('competences', x => x.levels.filter(v => v.label.trim()).length), t.keys[3]], [count('langues', x => x.levels.filter(v => v.label.trim()).length), t.keys[4]]].filter(f => f[0] > 0);
      page.append(h('header', 'od-band od-band-info', photo(), h('div', 'od-band-txt', nameBlock(p), h('div', 'od-contacts od-contacts-line', contactLines(p)))),
        figures.length ? h('div', 'od-figures od-keep', figures.map(([n, label]) => h('div', 'od-figure', h('strong', 'od-figure-n', String(n)), h('span', 'od-figure-l', label)))) : null,
        h('div', 'od-grid od-grid-band', h('main', 'od-main', mainSecs()), h('aside', 'od-side od-side-plain', sideSecs())));
    } else if (L === 'centre') {
      page.append(h('header', 'od-head od-head-centre', photo(), nameBlock(p, 'od-center'), h('div', 'od-contacts od-contacts-line od-center', contactLines(p))),
        h('div', 'od-grid od-grid-centre', h('main', 'od-main', mainSecs()), h('aside', 'od-side od-side-plain', sideSecs())));
    } else if (L === 'minimal') {
      page.append(h('header', 'od-head od-head-minimal', h('div', 'od-min-id', nameBlock(p), h('div', 'od-contacts od-contacts-line', contactLines(p, false))), photo()),
        h('main', 'od-main od-one od-min-main', mainSecs(), h('div', 'od-min-side', sideSecs())));
    } else if (L === 'asym') {
      page.append(h('div', 'od-asym-band'), h('header', 'od-head od-head-asym', h('div', 'od-min-id', nameBlock(p), h('div', 'od-contacts od-contacts-line', contactLines(p))), photo()),
        h('div', 'od-grid od-grid-asym', h('main', 'od-main', mainSecs()), h('aside', 'od-side od-side-soft', sideSecs())));
    } else {
      page.append(h('header', 'od-head od-head-bento', photo(), nameBlock(p), h('div', 'od-contacts od-contacts-line', contactLines(p))),
        h('div', 'od-grid od-grid-bento', h('div', 'od-col', mainSecs({ card: true })), h('div', 'od-col', sideSecs({ card: true }))));
    }
    return page;
  }

  // ───── Lettre de motivation ─────
  function longDate(value, locale = 'fr-FR') {
    if (value && value.trim()) return value;
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  }
  function renderLetter(d, options = {}) {
    d = clean('lm', d);
    const r = resolved(d);
    const page = h('div', 'od-page od-lm od-ll-' + d.layout + ' od-t-' + r.t.id + ' od-title-' + r.titleStyle + (r.t.caps ? ' od-caps' : '') + (d.justify ? ' od-justify' : ''));
    applyVars(page, d, r);
    page.style.setProperty('--k', String(options.scale || 1));
    const p = d.person, rc = d.recipient, show = d.show, L = d.layout;
    const sender = () => h('div', 'od-sender od-keep', h('strong', 'od-sender-n', [p.first, p.last].filter(Boolean).join(' ')), addressLines(p).map(l => h('div', '', l)), p.phone ? h('div', '', p.phone) : null, p.email ? h('div', '', p.email) : null);
    const recipient = () => show.destinataire && (rc.company || rc.contact || rc.address) ? h('div', 'od-recipient od-keep', rc.company ? h('strong', '', rc.company) : null, rc.service ? h('div', '', rc.service) : null, rc.contact ? h('div', '', rc.contact) : null, addressLines(rc).map(l => h('div', '', l))) : null;
    const t = tr(d);
    const date = () => show.date ? h('div', 'od-date od-keep', d.lang === 'fr' ? (d.place ? d.place + ', le ' : 'Le ') + longDate(d.date) : (d.place ? d.place + ', ' : '') + longDate(d.date, t.date)) : null;
    const object = () => show.objet && d.object ? h('div', 'od-object od-keep', h('strong', '', t.object), d.object) : null;
    const ref = () => show.ref && d.ref ? h('div', 'od-ref-line od-keep', t.ref + d.ref) : null;
    const body = d.order.filter(id => d.blocks[id].on && d.blocks[id].text.trim()).map(id => h('div', 'od-block od-block-' + id, richText(d.blocks[id].text, 'od-lp')));
    const fullName = [p.first, p.last].filter(Boolean).join(' ');
    let signature = null;
    if (show.signature) {
      const img = d.sign.mode !== 'typed' && d.sign.image ? Object.assign(document.createElement('img'), { className: 'od-sign-img', src: d.sign.image, alt: '' }) : null;
      signature = h('div', 'od-sign od-keep', img, h('div', 'od-sign-n' + (img ? '' : ' od-sign-typed'), fullName));
    }
    const tail = [signature, show.ps && d.ps.trim() ? h('p', 'od-ps od-keep', t.ps + d.ps) : null, show.pj && d.pj.trim() && L !== 'mail' ? h('p', 'od-pj od-keep', d.pj) : null];
    const contactsInline = () => h('div', 'od-contacts od-contacts-line', contactLines(p));
    if (L === 'mail') {
      page.append(h('div', 'od-mail', object() ? h('div', 'od-mail-obj od-keep', h('span', 'od-mail-k', t.object.replace(/[ :]+$/, '')), d.object) : null, ref(), h('div', 'od-body', body), tail[0], h('div', 'od-mail-sig', p.phone ? h('div', '', p.phone) : null, p.email ? h('div', '', p.email) : null), tail[1]));
      return page;
    }
    let head = null;
    if (show.expediteur) {
      if (L === 'bandeau') head = h('header', 'od-band od-band-lm', nameBlock(p), contactsInline());
      else if (L === 'cv') head = h('header', 'od-head od-head-cvlm', nameBlock(p), contactsInline());
      else if (L === 'minimal') head = h('header', 'od-head od-head-min', nameBlock(p, 'od-center'), h('div', 'od-rule'), h('div', 'od-contacts od-contacts-line od-center', contactLines(p, false)));
    }
    const letter = h('div', 'od-letter',
      L === 'fr' && show.expediteur ? sender() : null,
      recipient(), date(), object(), ref(), h('div', 'od-body', body), tail);
    if (L === 'lateral') {
      page.append(h('div', 'od-grid od-grid-lm', show.expediteur ? h('aside', 'od-side', nameBlock(p), h('div', 'od-contacts', contactLines(p))) : h('aside', 'od-side'), h('main', 'od-main', letter)));
    } else page.append(...[head, letter].filter(Boolean));
    return page;
  }

  // Versions vierges à imprimer et remplir à la main (mêmes couleurs et polices que le document).
  function lines(n, cls = '') { return h('div', 'od-lines ' + cls, Array.from({ length: n }, () => h('div', 'od-line od-keep'))); }
  function renderBlank(kind, style = {}) {
    if (kind === 'lm') {
      const d = clean('lm', { ...style, layout: 'fr' });
      const r = resolved(d), t = tr(d);
      const page = h('div', 'od-page od-lm od-blank od-t-' + r.t.id + ' od-title-' + r.titleStyle);
      applyVars(page, d, r);
      page.append(h('div', 'od-letter',
        h('div', 'od-blank-sender', t.blank.map(l => h('div', 'od-blank-field', h('span', '', l), h('div', 'od-line')))),
        h('div', 'od-recipient od-blank-to', lines(4)), h('div', 'od-date', lines(1)),
        h('div', 'od-object', h('strong', '', t.object), h('div', 'od-line od-inline-line')), lines(20, 'od-lines-body'), h('div', 'od-sign', lines(2))));
      return page;
    }
    const d = clean('cv', { ...style, layout: 'ats' });
    const r = resolved(d), t = tr(d);
    const page = h('div', 'od-page od-cv od-blank od-t-' + r.t.id + ' od-title-' + r.titleStyle);
    applyVars(page, d, r);
    const sec = (id, n) => h('section', 'od-sec', h('h2', 'od-h od-keep od-keep-next', t[id] || CV_SECTIONS.find(s => s.id === id).label), lines(n));
    page.append(h('header', 'od-head od-blank-head', h('div', 'od-blank-photo', 'Photo'), h('div', 'od-blank-id', t.blank.map(l => h('div', 'od-blank-field', h('span', '', l), h('div', 'od-line'))))),
      h('main', 'od-main od-one', sec('profil', 3), sec('experiences', 7), sec('formation', 4), h('div', 'od-blank-cols', sec('competences', 4), sec('habilitations', 4), sec('savoiretre', 2), sec('langues', 2), sec('permis', 2), sec('interets', 2))));
    return page;
  }

  window.MelecOutilsRendu = {
    PAGE_W, PAGE_H, FONTS, FONT_LABELS, FONT_LIST, SIDE_COLORS, PALETTES, TITLE_STYLES, STYLE_KEYS, styleWarnings, contrast, THEMES, THEME_LEVELS, ACCENTS, LAYOUTS, CV_SECTIONS, SUGGESTIONS, LEVEL_NAMES,
    LETTER_LAYOUTS, LETTER_TYPES, LETTER_BLOCKS, LETTER_OPTIONAL, cvChecks, letterChecks,
    safe, clean, newCv, newLetter, emptyItem, letterWords, words, cvScore, resolved, renderCv, renderLetter, renderBlank, isDark, LANGS, COUNTRIES, I18N,
    tr, sectionTitle, visibleSections, longDate
  };
})();
