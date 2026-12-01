window.MELEC={
  activities:[
    {id:'A1',label:'Préparation des opérations de réalisation, de mise en service, de maintenance'},
    {id:'A2',label:'Réalisation'},{id:'A3',label:'Mise en service'},{id:'A4',label:'Maintenance'},{id:'A5',label:'Communication'}
  ],
  tasks:[
    ['T1-1','A1','Prendre connaissance du dossier relatif aux opérations à réaliser, le constituer pour une opération simple'],['T1-2','A1','Rechercher et expliquer les informations relatives aux opérations et aux conditions d’exécution'],['T1-3','A1','Vérifier et compléter si nécessaire la liste des matériels électriques, équipements et outillages nécessaires aux opérations'],['T1-4','A1','Répartir les tâches en fonction des habilitations, des certifications des équipiers et du planning des autres intervenants'],
    ['T2-1','A2','Organiser le poste de travail'],['T2-2','A2','Implanter, poser, installer les matériels électriques'],['T2-3','A2','Câbler, raccorder les matériels électriques'],['T2-4','A2','Gérer les activités de son équipe'],['T2-5','A2','Coordonner son activité par rapport à celles des autres intervenants'],['T2-6','A2','Mener son activité de manière éco-responsable'],
    ['T3-1','A3','Réaliser les vérifications, les réglages, les paramétrages, les essais nécessaires à la mise en service de l’installation'],['T3-2','A3','Participer à la réception technique et aux levées de réserves de l’installation'],['T4-1','A4','Réaliser une opération de maintenance préventive'],['T4-2','A4','Réaliser une opération de dépannage'],['T5-1','A5','Participer à la mise à jour du dossier technique de l’installation'],['T5-2','A5','Échanger sur le déroulement des opérations, expliquer le fonctionnement de l’installation à l’interne et à l’externe'],['T5-3','A5','Conseiller le client, lui proposer une prestation complémentaire, une modification ou une amélioration']
  ].map(([id,activity,label])=>({id,activity,label})),
  competencies:[
    ['C1','Analyser les conditions de l’opération et son contexte',['Les informations nécessaires sont recueillies','Les contraintes techniques et d’exécution sont repérées','Les contraintes liées à l’efficacité énergétique sont repérées','Les risques professionnels sont évalués','Les mesures de prévention de santé et sécurité au travail sont proposées','Les contraintes environnementales sont recensées','Les interactions avec les autres intervenants sont repérées','Les habilitations et certifications nécessaires à l’opération sont identifiées']],
    ['C2','Organiser l’opération dans son contexte',['Après inventaire, les matériels, équipements et outillages manquants sont listés','Le bon d’approvisionnement ou bon de commande est complété','Les tâches sont réparties en fonction des habilitations et des certifications des électriciens affectés','La répartition des tâches prend en compte l’avancement des autres intervenants','Les activités sont organisées de manière chronologique','Les contraintes propres au poste de travail y compris environnementales sont prises en compte','Les activités sont (ré)organisées en fonction des aléas (techniques, organisationnels, etc.)','Les règles de santé et de sécurité au travail sont respectées','Le poste de travail est organisé avec ergonomie','Le poste de travail est approvisionné en matériels, équipements et outillages','Le lieu d’activité est restitué quotidiennement propre et en ordre']],
    ['C3','Définir une installation à l’aide de solutions préétablies',['Le dossier technique des opérations est constitué et complet','La solution technique proposée répond au besoin du client et elle est pertinente','La solution technique proposée intègre les enjeux d’efficacité énergétique']],
    ['C4','Réaliser une installation de manière éco-responsable',['Les matériels sont posés conformément aux prescriptions et règles de l’art','Le façonnage est réalisé conformément aux prescriptions et règles de l’art','Les câblages et les raccordements sont réalisés conformément aux prescriptions et règles de l’art','Les adaptations techniques nécessaires sont réalisées','Les réalisations respectent les contraintes liées à l’efficacité énergétique','Les autocontrôles sont réalisés et les fiches d’autocontrôles sont complétées','Les déchets sont triés et évacués de manière sélective','Le consommable est utilisé sans gaspillage','Les règles de santé et de sécurité au travail sont respectées','Les procédures de respect de l’environnement des lieux et des biens sont appliquées']],
    ['C5','Contrôler les grandeurs caractéristiques de l’installation',['Les contrôles (visuels, caractéristiques etc.) sont réalisés','Les mesures (électriques, dimensionnelles, etc.) sont réalisées','Les mesures liées à l’efficacité énergétique sont réalisées','Les essais adaptés sont réalisés','Les grandeurs contrôlées sont correctement interprétées au regard des prescriptions','Les règles de santé et de sécurité au travail sont respectées']],
    ['C6','Régler, paramétrer les matériels de l’installation',['Les réglages sont réalisés conformément aux prescriptions','Les réglages prennent en compte l’efficacité énergétique','Les paramétrages guidés sont réalisés conformément aux prescriptions','Les règles de santé et de sécurité au travail sont respectées']],
    ['C7','Valider le fonctionnement de l’installation',['L’installation est mise en fonctionnement conformément aux prescriptions','Le fonctionnement est conforme aux spécifications du cahier des charges (y compris celles liées à l’efficacité énergétique)','Les opérations nécessaires à la levée de réserves sont faites','Les règles de santé et de sécurité au travail sont respectées']],
    ['C8','Diagnostiquer un dysfonctionnement',['Les informations relatives au dysfonctionnement sont analysées','Le fonctionnement de l’installation est analysé','Le diagnostic est posé','Le diagnostic est pertinent et complet','Les règles de santé et de sécurité au travail sont respectées']],
    ['C9','Remplacer un matériel électrique',['Le matériel électrique à remplacer est identifié','Le matériel électrique à remplacer est correctement déposé','Le matériel électrique de remplacement est correctement choisi','Le matériel électrique de remplacement est correctement installé','Le fonctionnement est vérifié après rétablissement des énergies','Les règles de santé et de sécurité au travail sont respectées']],
    ['C10','Exploiter les outils numériques dans le contexte professionnel',['Les applications numériques (logiciels de représentation graphique, de dimensionnement, de chiffrage, etc.) sont exploitées avec pertinence','La recherche d’information est faite avec pertinence','Les moyens et outils de communication numériques sont exploités avec pertinence','Les moyens et outils de communication sont exploités de manière éthique et responsable']],
    ['C11','Compléter les documents liés aux opérations',['Les documents à compléter sont identifiés','Les informations nécessaires sont identifiées','Les documents sont complétés ou modifiés correctement']],
    ['C12','Communiquer entre professionnels sur l’opération',['Les informations nécessaires à la communication (les contraintes des autres intervenants, les aléas rencontrés, les consignes de la hiérarchie, la préparation de la réunion de chantier etc.) sont identifiées','Les contraintes techniques sont expliquées','Les choix technologiques sont argumentés','Les choix économiques sont expliqués','Les contraintes techniques liées à la performance énergétique de l’installation sont expliquées','L’état d’avancement de l’opération est justifié','Les difficultés sont remontées à la hiérarchie']],
    ['C13','Communiquer avec le client/usager sur l’opération',['Les besoins du client sont collectés','Les contraintes techniques d’utilisation et de performances énergétiques de l’installation sont expliquées','Les usages et le fonctionnement de l’installation sont maîtrisés par le client/usager','Les choix technologiques et économiques sont expliqués','L’état d’avancement de l’opération et ses contraintes sont expliqués','Les prestations complémentaires sont expliquées','La satisfaction client est collectée']]
  ].map(([id,label,criteria])=>({id,label,criteria})),
  // Certification (BO) : coefficient de chaque épreuve et barème national de chaque compétence dans son épreuve
  // (mêmes barèmes que les grilles de SUIVI&PFMP). Poids d'une compétence dans une activité =
  // coefficient de l'épreuve × barème, soit sa part réelle dans la note du diplôme (total 12 = 3 + 7 + 2).
  certification:{
    E2:{unit:'U2',coef:3,weights:{C1:0.3,C3:0.2,C10:0.3,C11:0.2}},
    E31:{unit:'U31',coef:7,weights:{C2:0.1714,C4:0.2857,C5:0.1071,C6:0.1071,C7:0.1071,C12:0.1143,C13:0.1073}},
    E32:{unit:'U32',coef:2,weights:{C8:0.7,C9:0.3}}
  },
  // Rangement des critères du BO sous les tâches. Pour chaque compétence, toutes les tâches qui la mobilisent
  // dans le tableau des blocs de compétences (III.1.2, poids 1 ou 2, identique à links) reçoivent les critères
  // d'évaluation de la compétence (III.2.1) qui s'y appliquent. Un critère peut servir à plusieurs tâches.
  // Indices = position du critère dans competencies[].criteria.
  criterionTasks:{
    C1: { 'T1-1': [0, 1, 2, 5], 'T1-2': [0, 1, 2, 3, 4, 5], 'T1-4': [3, 6, 7], 'T5-3': [0, 1, 2, 5] },
    C2: { 'T1-3': [0, 1], 'T1-4': [2, 3], 'T2-1': [5, 7, 8, 9], 'T2-2': [5, 7, 9], 'T2-3': [5, 7, 9], 'T2-4': [2, 3, 4, 6], 'T2-5': [3, 4, 6], 'T2-6': [5, 7, 10], 'T3-1': [4, 5, 7, 9], 'T3-2': [4, 6, 7], 'T4-1': [0, 1, 4, 7, 9], 'T4-2': [0, 1, 6, 7, 10] },
    C3: { 'T1-1': [0, 1, 2] },
    C4: { 'T2-2': [0, 1, 3, 4, 5, 8], 'T2-3': [2, 3, 4, 5, 8], 'T2-6': [6, 7, 8, 9] },
    C5: { 'T2-2': [0, 1, 5], 'T2-3': [0, 1, 5], 'T3-1': [0, 1, 2, 3, 4, 5], 'T3-2': [0, 1, 4, 5], 'T4-1': [0, 1, 2, 4, 5], 'T4-2': [0, 1, 3, 4, 5] },
    C6: { 'T3-1': [0, 1, 2, 3], 'T3-2': [0, 2, 3], 'T4-2': [0, 2, 3] },
    C7: { 'T3-1': [0, 1, 3], 'T3-2': [1, 2, 3], 'T4-1': [0, 1, 3], 'T4-2': [0, 1, 3] },
    C8: { 'T3-1': [0, 1, 2, 4], 'T3-2': [0, 1, 2, 4], 'T4-2': [0, 1, 2, 3, 4] },
    C9: { 'T3-1': [0, 2, 3, 4, 5], 'T3-2': [0, 1, 2, 3, 4, 5], 'T4-1': [0, 1, 2, 3, 4, 5], 'T4-2': [0, 1, 2, 3, 4, 5] },
    C10: { 'T1-1': [0, 1], 'T1-2': [1, 2], 'T1-3': [0, 1], 'T1-4': [0, 2], 'T2-1': [1], 'T2-2': [0, 1], 'T2-3': [0, 1], 'T2-4': [2, 3], 'T2-5': [2, 3], 'T2-6': [1], 'T3-1': [0, 1], 'T3-2': [0, 2], 'T4-1': [0, 1], 'T4-2': [0, 1], 'T5-1': [0, 2, 3], 'T5-2': [2, 3], 'T5-3': [0, 1, 2, 3] },
    C11: { 'T1-1': [0, 1], 'T1-3': [0, 1, 2], 'T2-2': [0, 2], 'T2-3': [0, 2], 'T5-1': [0, 1, 2], 'T5-3': [1, 2] },
    C12: { 'T1-1': [0, 1], 'T1-2': [0, 1, 4], 'T1-3': [0, 3], 'T1-4': [0, 6], 'T2-4': [0, 5, 6], 'T2-5': [0, 5, 6], 'T5-1': [1, 2, 4], 'T5-2': [1, 2, 3, 4, 5], 'T5-3': [2, 3, 4, 6] },
    C13: { 'T5-1': [1, 2], 'T5-2': [1, 2, 4], 'T5-3': [0, 3, 5, 6] }
  },
  links:{
    'T1-1':{C1:2,C3:2,C10:2,C11:2,C12:2},'T1-2':{C1:2,C10:2,C12:2},'T1-3':{C2:2,C10:1,C11:2,C12:1},'T1-4':{C1:2,C2:2,C10:1,C12:1},
    'T2-1':{C2:2,C10:1},'T2-2':{C2:1,C4:2,C5:2,C10:1,C11:1},'T2-3':{C2:1,C4:2,C5:2,C10:1,C11:1},'T2-4':{C2:2,C10:1,C12:2},'T2-5':{C2:2,C10:1,C12:2},'T2-6':{C2:2,C4:2,C10:1},
    'T3-1':{C2:1,C5:2,C6:2,C7:2,C8:1,C9:1,C10:1},'T3-2':{C2:1,C5:2,C6:2,C7:2,C8:1,C9:1,C10:1},'T4-1':{C2:1,C5:2,C7:2,C9:2,C10:1},'T4-2':{C2:2,C5:2,C6:2,C7:2,C8:2,C9:2,C10:1},
    'T5-1':{C10:2,C11:2,C12:2,C13:1},'T5-2':{C10:1,C12:2,C13:2},'T5-3':{C1:1,C10:1,C11:1,C12:1,C13:2}
  }
};

// Compléments structurés issus de l'arrêté du 1er mars 2024 (JORF du 8 mars 2024).
MELEC.source={title:'Arrêté du 1er mars 2024 — Bac Pro MELEC',publication:'JORF n°57 du 8 mars 2024',file:'BO Referentiel melec.pdf'};
MELEC.sectors=['Bâtiment résidentiel','Bâtiment tertiaire','Bâtiment industriel','Industrie','Réseaux et infrastructures','Systèmes énergétiques autonomes et embarqués'];
MELEC.knowledge={energy:'Chaîne d’énergie',information:'Chaîne d’information',measures:'Grandeurs électriques, mécaniques et dimensionnelles',tools:'Ressources et outils professionnels',qsse:'Qualité - Santé - Sécurité - Environnement',diagnostic:'Diagnostic',communication:'Communication'};
MELEC.attitudes={AP1:'Faire preuve de rigueur et de précision',AP2:'Faire preuve d’esprit d’équipe',AP3:'Faire preuve de curiosité et d’écoute',AP4:'Faire preuve d’initiative',AP5:'Faire preuve d’analyse critique'};
MELEC.blocks=[
  {id:'B1',unit:'U2',label:'Préparation des opérations à réaliser',competencies:['C1','C3','C10','C11']},
  {id:'B2',unit:'U31',label:'Réalisation et mise en service d’une installation',competencies:['C2','C4','C5','C6','C7','C12','C13']},
  {id:'B3',unit:'U32',label:'Maintenance d’une installation',competencies:['C8','C9']}
];
const taskAutonomy={
  'T1-1':'Totale','T1-2':'Partielle','T1-3':'Totale','T1-4':'Partielle','T2-1':'Totale','T2-2':'Totale','T2-3':'Totale','T2-4':'Partielle','T2-5':'Totale','T2-6':'Totale','T3-1':'Totale','T3-2':'Partielle','T4-1':'Totale','T4-2':'Totale','T5-1':'Partielle','T5-2':'Partielle','T5-3':'Partielle'
};
MELEC.tasks.forEach(t=>t.autonomy=taskAutonomy[t.id]);
const competencyDetails={
  C1:{knowledge:['energy','information','tools','qsse','communication'],attitudes:['AP1','AP5']},C2:{knowledge:['energy','information','tools','qsse','communication'],attitudes:['AP1','AP2','AP4']},C3:{knowledge:['energy','information','measures','tools','qsse','communication'],attitudes:['AP1','AP3','AP5']},C4:{knowledge:['energy','information','measures','tools','qsse'],attitudes:['AP1','AP2','AP4']},C5:{knowledge:['energy','information','measures','tools','qsse'],attitudes:['AP1','AP5']},C6:{knowledge:['energy','information','measures','tools','qsse'],attitudes:['AP1']},C7:{knowledge:['energy','information','measures','tools','qsse'],attitudes:['AP1']},C8:{knowledge:['energy','information','measures','tools','qsse','diagnostic'],attitudes:['AP1','AP4','AP5']},C9:{knowledge:['energy','information','measures','tools','qsse'],attitudes:['AP1','AP4']},C10:{knowledge:['energy','information','tools','qsse','communication'],attitudes:['AP1','AP4','AP5']},C11:{knowledge:['energy','information','tools','qsse','communication'],attitudes:['AP1']},C12:{knowledge:['energy','information','measures','tools','qsse','communication'],attitudes:['AP2','AP3','AP5']},C13:{knowledge:['energy','information','qsse','communication'],attitudes:['AP3','AP4','AP5']}
};
MELEC.competencies.forEach(c=>Object.assign(c,competencyDetails[c.id],{block:MELEC.blocks.find(b=>b.competencies.includes(c.id)).id,unit:MELEC.blocks.find(b=>b.competencies.includes(c.id)).unit}));
// Principales tâches mobilisant chaque compétence (tableaux III.2.1 du BO) et épreuve de chaque unité.
MELEC.mainTasks={"C1":["T1-1","T1-2","T1-4"],"C2":["T1-3","T1-4","T2-1","T2-4","T2-5","T2-6","T4-2"],"C3":["T1-1"],"C4":["T2-2","T2-3","T2-6"],"C5":["T2-2","T2-3","T3-1","T3-2","T4-1","T4-2"],"C6":["T3-1","T3-2","T4-2"],"C7":["T3-1","T3-2","T4-1","T4-2"],"C8":["T4-2"],"C9":["T4-1","T4-2"],"C10":["T1-1","T1-2","T5-1","T5-2"],"C11":["T1-1","T1-3","T5-1"],"C12":["T1-1","T1-2","T2-4","T2-5","T5-1","T5-2"],"C13":["T5-2","T5-3"]};
MELEC.blocks.forEach(b=>{b.epreuve={U2:'E2',U31:'E31',U32:'E32'}[b.unit]});
// Organisation du BO (III.1.2, blocs de compétences) : activités et tâches rattachées à chaque unité.
MELEC.unitActivities={U2:[['A1',['T1-1','T1-2','T1-3','T1-4']],['A5',['T5-1']]],U31:[['A2',['T2-1','T2-2','T2-3','T2-4','T2-5','T2-6']],['A3',['T3-1','T3-2']],['A5',['T5-2','T5-3']]],U32:[['A4',['T4-1','T4-2']]]};
