// Tableau de bord de l'accueil enseignant au format « maquette A » (08/12/2026).
// Présentation « À évaluer d'abord » (10/12/2026) : afficheur de saisie et compteurs par état,
// seules les activités à reprendre sont listées (les terminées sont repliées), barre des niveaux de maîtrise,
// cadrans des compétences les plus évaluées.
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
      section.innerHTML=`<div class="ta-vide"><p class="ta-surtitre">Rangée des activités en atelier</p><h2>Aucune activité pour l’instant</h2><p>Créez une première activité : elle apparaîtra ici avec l’avancement de sa saisie.</p><button type="button" class="ta-nouvelle" onclick="newActivity()">+ Nouvelle activité</button></div>`;
      return;
    }
    const recentes=[...activities].sort((x,y)=>date(y).localeCompare(date(x)));
    const bilans=new Map(activities.map(a=>[a.id,bilan(a,students)]));
    // Afficheur : avancement de la saisie sur les 5 activités les plus récentes.
    const cinq=recentes.slice(0,5);
    const saisies=cinq.reduce((s,a)=>s+bilans.get(a.id).saisies,0),total=cinq.reduce((s,a)=>s+bilans.get(a.id).total,0);
    const pctSaisie=total?saisies/total*100:0;
    const classes=[...new Set(cinq.map(a=>a.className).filter(Boolean))];
    const parEtat=e=>recentes.filter(a=>bilans.get(a.id).etat===e);
    const aEvaluer=parEtat('a-evaluer'),enCours=parEtat('en-cours'),terminees=parEtat('terminee');
    // Seules les activités qui demandent une saisie restent visibles (3 au plus, en cours d'abord) ; les terminées sont repliées.
    const aReprendre=[...enCours,...aEvaluer].slice(0,3);
    const lignes=aReprendre.map(a=>{
      const b=bilans.get(a.id),pct=b.total?Math.round(b.saisies/b.total*100):0;
      return `<li class="ta-ligne ta-${b.etat}">
        <span class="ta-levier" aria-hidden="true"><span></span></span>
        <span class="ta-ligne-txt"><b>${titre(a.title||'Activité sans titre')}</b><span class="ta-etat"><i aria-hidden="true"></i>${ETATS[b.etat]} · ${b.evalues}/${b.pupils} élèves${a.className?` · ${echapper(a.className)}`:''}</span><span class="ta-jauge" aria-hidden="true"><span style="width:${pct}%"></span></span></span>
        <button type="button" class="ta-evaluer" onclick="grade(${echapper(JSON.stringify(String(a.id??'')))})" aria-label="Évaluer ${echapper(a.title||'l’activité')}">Évaluer ›</button>
      </li>`;
    }).join('');
    const compteur=(liste,etat,libelle)=>`<div class="ta-compteur ta-${etat}"><b>${liste.length}</b><span><i aria-hidden="true"></i>${libelle}</span></div>`;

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
    // Barre des niveaux : quatre rectangles de même largeur (11/12/2026), chacun porte son niveau et son nombre, centrés l'un au-dessus de l'autre.
    const totalNiveaux=niveaux.reduce((s,n)=>s+n,0);
    const niveauxHtml=totalNiveaux?`<div class="ta-barre" role="img" aria-label="${NIVEAUX.map((n,i)=>`${n.code} ${n.libelle} : ${niveaux[i]}`).join(', ')}">${NIVEAUX.map((n,i)=>`<span class="ta-n${i}"><b>${n.code}</b><strong>${niveaux[i]}</strong></span>`).join('')}</div>
      <p class="ta-legende">${NIVEAUX.map((n,i)=>`<span class="ta-n${i}"><i aria-hidden="true"></i><b>${n.code}&nbsp;${n.libelle}</b><em>${Math.round(niveaux[i]/totalNiveaux*100)}&nbsp;%</em></span>`).join('')}</p>`:'<p class="ta-rien">Les niveaux apparaîtront après les premières évaluations.</p>';

    section.innerHTML=`<div class="ta-coffret">
      <div class="ta-compteurs">
        <div class="ta-afficheur">
          <span class="ta-repere">Saisie</span>
          <div class="ta-lcd" role="status"><b>${pctSaisie.toFixed(1).replace('.',',')}<small>&nbsp;%</small></b><span>${saisies}&nbsp;/&nbsp;${total} · ${echapper(classes.length===1?classes[0]:classes.length+' classes')}</span></div>
        </div>
        ${compteur(aEvaluer,'a-evaluer','À évaluer')}${compteur(enCours,'en-cours','En cours')}${compteur(terminees,'terminee','Terminées')}
      </div>
      <p class="ta-surtitre">À reprendre maintenant</p>
      ${lignes?`<ul class="ta-lignes">${lignes}</ul>`:'<p class="ta-ajour"><span aria-hidden="true">✓</span>Tout est à jour : aucune saisie en attente.</p>'}
      <button type="button" class="ta-toutes" onclick="show('activities')">${terminees.length?`✓ ${terminees.length} activité${terminees.length>1?'s':''} terminée${terminees.length>1?'s':''} · `:''}tout afficher ›</button>
      <p class="ta-surtitre">Niveaux de maîtrise · toutes activités</p>
      ${niveauxHtml}
    </div>
    <aside class="ta-cote" aria-label="Compétences évaluées">
      <h2>Compétences évaluées</h2>
      <div class="ta-cadrans">${cadrans}</div>
      <button type="button" class="ta-nouvelle" onclick="newActivity()">+ Nouvelle activité</button>
    </aside>`;
  }
  window.renderTableauAtelier=rendre;
})();
