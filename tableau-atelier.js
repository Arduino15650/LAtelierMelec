// Tableau de bord de l'accueil enseignant au format « maquette A » (08/12/2026).
// Rangée de disjoncteurs (une activité récente par disjoncteur), afficheur de saisie,
// parcours de la classe, cadrans des compétences les plus évaluées et niveaux de maîtrise.
// Lit uniquement les données déjà chargées (state, MELEC, scoreResult) : rien n'est enregistré ici.
(function(){
  'use strict';

  const NIVEAUX=[
    {code:'N1',libelle:'Non maîtrisé',facteur:0},
    {code:'N2',libelle:'Insuffisant',facteur:1/3},
    {code:'N3',libelle:'Maîtrisé',facteur:2/3},
    {code:'N4',libelle:'Bien maîtrisé',facteur:1}
  ];
  const echapper=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  // Titre affiché : retour à la ligne permis après « / », « + » et « - » (ex. « télérupteur/minuterie »), jamais au milieu d'un mot.
  const titre=v=>echapper(v).replace(/([/+-])(?=\S)/g,'$1<wbr>');
  // Même lecture des niveaux que la grille d'évaluation (codes N1…N4, anciennes valeurs 0…4).
  function niveau(v){
    if(['N1','N2','N3','N4'].includes(v))return Number(v[1])-1;
    if(v===0||v===1||v==='0'||v==='1')return 0;
    if(v===2||v==='2')return 1;
    if(v===3||v==='3')return 2;
    if(v===4||v==='4')return 3;
    return null;
  }
  function donnees(){
    try{return typeof state==='object'&&state?state:{activities:[],students:[]}}catch{return{activities:[],students:[]}}
  }
  // Mêmes apprenants que le filtre des activités : élèves de la classe, choisis ou tous.
  function apprenants(a,eleves){
    const ids=Array.isArray(a.studentIds)?a.studentIds:[];
    return eleves.filter(s=>s.className===a.className&&(ids.length?ids.includes(s.id):a.audience!=='selected'&&a.audience!=='students'));
  }
  function bilan(a,eleves){
    const pupils=apprenants(a,eleves),criteres=Array.isArray(a.criteria)?a.criteria:[];
    let saisies=0,evalues=0;
    for(const s of pupils){
      const notes=a.scores?.[s.id]||{};let n=0;
      for(const k of criteres)if(niveau(notes[k])!=null)n++;
      saisies+=n;
      if(n>0||a.evaluationLocks?.[s.id])evalues++;
    }
    const total=pupils.length*criteres.length;
    const etat=!pupils.length||!criteres.length?'brouillon':evalues===0?'a-evaluer':evalues<pupils.length?'en-cours':'terminee';
    return {pupils:pupils.length,evalues,saisies,total,etat};
  }
  const ETATS={brouillon:'Brouillon','a-evaluer':'À évaluer','en-cours':'En cours',terminee:'Terminée'};
  const date=a=>String(a.date||'');

  function cadran(pct,taille){
    const angle=-90+Math.max(0,Math.min(100,pct))*1.8;
    const graduations=[-90,-60,-30,0,30,60,90].map(g=>`<line x1="100" y1="34" x2="100" y2="44" transform="rotate(${g} 100 100)" class="ta-grad"/>`).join('');
    return `<svg viewBox="0 0 200 112" class="${taille||''}" aria-hidden="true"><path d="M20 100 A80 80 0 0 1 62 30" class="ta-arc ta-rouge"/><path d="M66 28 A80 80 0 0 1 134 28" class="ta-arc ta-orange"/><path d="M138 30 A80 80 0 0 1 180 100" class="ta-arc ta-vert"/>${graduations}<line x1="100" y1="100" x2="100" y2="42" class="ta-aiguille" transform="rotate(${angle.toFixed(1)} 100 100)"/><circle cx="100" cy="100" r="8" class="ta-axe"/></svg>`;
  }

  function rendre(cible){
    const zone=cible||document.querySelector('#homeView .home-screen');
    if(!zone)return;
    zone.querySelector('.tableau-atelier')?.remove();
    const {activities=[],students=[]}=donnees();
    const section=document.createElement('section');
    section.className='tableau-atelier';
    section.setAttribute('aria-label','Tableau de bord des activités');
    const acces=zone.querySelector('.home-access');
    zone.insertBefore(section,acces||null);
    if(!activities.length){
      section.innerHTML=`<div class="ta-vide"><p class="ta-surtitre">Rangée des activités en atelier</p><h2>Aucune activité pour l’instant</h2><p>Créez une première activité : elle apparaîtra ici comme un disjoncteur, avec l’avancement de sa saisie.</p><button type="button" class="ta-nouvelle" onclick="newActivity()">+ Nouvelle activité</button></div>`;
      return;
    }
    const recentes=[...activities].sort((x,y)=>date(y).localeCompare(date(x))).slice(0,5);
    const bilans=new Map(activities.map(a=>[a.id,bilan(a,students)]));
    const saisies=recentes.reduce((s,a)=>s+bilans.get(a.id).saisies,0),total=recentes.reduce((s,a)=>s+bilans.get(a.id).total,0);
    const pctSaisie=total?saisies/total*100:0;
    const aJour=recentes.every(a=>['terminee','brouillon'].includes(bilans.get(a.id).etat));
    const disjoncteurs=recentes.map((a,i)=>{
      const b=bilans.get(a.id);
      return `<button type="button" class="ta-disjoncteur ta-${b.etat}" onclick="grade('${echapper(a.id)}')" title="${echapper(a.title||'Activité sans titre')} : évaluer">
        <span class="ta-repere">Q${i+1}</span>
        <span class="ta-levier" aria-hidden="true"><span></span></span>
        <span class="ta-compte">${b.evalues}/${b.pupils}</span>
        <span class="ta-etat"><i aria-hidden="true"></i>${ETATS[b.etat]}</span>
        <span class="ta-nom">${titre(a.title||'Activité sans titre')}</span>
      </button>`;
    }).join('');
    const classes=[...new Set(recentes.map(a=>a.className).filter(Boolean))];

    // Parcours : activités de la classe la plus récente, dans l'ordre des dates.
    const classe=recentes[0].className||'';
    const parcours=activities.filter(a=>(a.className||'')===classe).sort((x,y)=>date(x).localeCompare(date(y))).slice(-6);
    const courante=parcours.findIndex(a=>bilans.get(a.id).etat!=='terminee');
    const etapes=parcours.map((a,i)=>{
      const fait=bilans.get(a.id).etat==='terminee';
      const etat=fait?'faite':i===courante?'courante':'a-venir';
      const signe=fait?'✓':i===courante?'⚡':String(i+1);
      return `<li class="ta-etape ta-${etat}"><button type="button" onclick="grade('${echapper(a.id)}')"><span class="ta-puce" aria-hidden="true">${signe}</span><span class="ta-libelle">${titre(a.title||'Activité sans titre')}</span><span class="sr-only"> · ${fait?'terminée':i===courante?'en cours':'à venir'}</span></button></li>`;
    }).join('');

    // Compétences les plus évaluées et niveaux attribués, toutes activités confondues.
    const parComp={},niveaux=[0,0,0,0];
    for(const a of activities){
      for(const s of apprenants(a,students)){
        const notes=a.scores?.[s.id]||{};
        for(const k of a.criteria||[]){
          const n=niveau(notes[k]);if(n==null)continue;
          niveaux[n]++;
          const cid=String(k).split(':')[0];
          (parComp[cid]||(parComp[cid]={n:0,somme:0})).n++;
          parComp[cid].somme+=NIVEAUX[n].facteur;
        }
      }
    }
    const comps=Object.entries(parComp).sort((x,y)=>y[1].n-x[1].n).slice(0,4).sort((x,y)=>x[0].localeCompare(y[0],'fr',{numeric:true}));
    const libelleComp=id=>{const c=(window.MELEC?.competencies||[]).find(x=>x.id===id);return c?String(c.label||'').split(/\s+/)[0].replace(/[,;:]$/,''):''};
    const cadrans=comps.length?comps.map(([id,v])=>{const pct=Math.round(v.somme/v.n*100);return `<div class="ta-comp">${cadran(pct)}<b>${echapper(id)}&nbsp;·&nbsp;${pct}&nbsp;%</b><small>${echapper(libelleComp(id))}</small></div>`}).join(''):'<p class="ta-rien">Les cadrans apparaîtront après les premières évaluations.</p>';

    section.innerHTML=`<div class="ta-coffret">
      <p class="ta-surtitre">Rangée · activités en atelier</p>
      <div class="ta-rangee">
        <div class="ta-disjoncteurs">${disjoncteurs}</div>
        <div class="ta-afficheur">
          <span class="ta-repere">Saisie</span>
          <div class="ta-lcd" role="status"><b>${pctSaisie.toFixed(1).replace('.',',')}<small>&nbsp;%</small></b><span>${saisies}&nbsp;/&nbsp;${total} · ${echapper(classes.length===1?classes[0]:classes.length+' classes')}</span></div>
          <p class="ta-test"><span aria-hidden="true">T</span>${aJour?'Test : tout est à jour':'Test : saisies en attente'}</p>
        </div>
      </div>
      <p class="ta-surtitre">Parcours de la classe${classe?` · ${echapper(classe)}`:''}</p>
      <ol class="ta-parcours">${etapes}</ol>
    </div>
    <aside class="ta-cote" aria-label="Compétences évaluées">
      <h2>Compétences évaluées</h2>
      <div class="ta-cadrans">${cadrans}</div>
      <h3>Niveaux de maîtrise</h3>
      <ul class="ta-niveaux">${NIVEAUX.map((n,i)=>`<li class="ta-n${i}"><span class="ta-pastille">${niveaux[i]}</span><span><b>${n.code}</b>${n.libelle}</span></li>`).join('')}</ul>
      <button type="button" class="ta-nouvelle" onclick="newActivity()">+ Nouvelle activité</button>
    </aside>`;
  }
  window.renderTableauAtelier=rendre;
})();
