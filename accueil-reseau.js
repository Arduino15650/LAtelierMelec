// « Le réseau » de l'accueil : une ligne par compétence, une station par activité du référentiel.
// Données : referential.js (tableaux III.2.1 du BO). Même rubrique que sur MELEC-Addict.
(function(){
  const racine=document.getElementById('reseau'); if(!racine||!window.MELEC)return;
  const M=window.MELEC, esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const COULEURS={C1:'#8a4b1f',C2:'#1a1a1a',C3:'#1f5fd6',C4:'#c92a21',C5:'#177a45',C6:'#7a3fb3',C7:'#0b7285',C8:'#a61e4d',C9:'#5c6b00',C10:'#9c36b5',C11:'#495057',C12:'#c2410c',C13:'#0c5460'};
  const tache=id=>M.tasks.find(t=>t.id===id);
  const activitesDe=c=>[...new Set(M.mainTasks[c].map(t=>tache(t).activity))];
  const evaluee=(c,a)=>M.unitActivities[c.unit].some(x=>x[0]===a);
  const epreuve=u=>M.blocks.find(b=>b.unit===u).epreuve;
  const comps=M.competencies, acts=M.activities;
  let choix=null;
  const est=(t,id)=>choix&&choix.type===t&&choix.id===id;
  function plan(){
    const tetes=acts.map((a,i)=>`<button type="button" class="rs-tete${est('activite',a.id)?' on':''}" style="grid-column:${i+2};grid-row:1" aria-pressed="${!!est('activite',a.id)}" title="${esc(a.label)}" data-t="activite" data-id="${a.id}">${a.id}</button>`).join('');
    const capsules=acts.map((a,i)=>{const l=comps.map((c,r)=>activitesDe(c.id).includes(a.id)?r:-1).filter(r=>r>=0);
      return `<span class="rs-capsule${choix&&choix.type==='activite'&&choix.id!==a.id?' estompe':''}" aria-hidden="true" style="grid-column:${i+2};grid-row:${l[0]+2} / ${l[l.length-1]+3}"></span>`}).join('');
    const lignes=comps.map((c,r)=>{const estompe=choix&&((choix.type==='competence'&&choix.id!==c.id)||(choix.type==='activite'&&!activitesDe(c.id).includes(choix.id)));
      return `<div class="rs-ligne${estompe?' estompe':''}" style="grid-row:${r+2};--c:${COULEURS[c.id]}"><button type="button" class="rs-nom${est('competence',c.id)?' on':''}" aria-pressed="${!!est('competence',c.id)}" title="${esc(c.label)}" data-t="competence" data-id="${c.id}">${c.id}</button><span class="rs-fil" aria-hidden="true"></span>${acts.map((a,i)=>activitesDe(c.id).includes(a.id)?`<span class="rs-station${evaluee(c,a.id)?' pleine':''}" style="grid-column:${i+2}" title="${c.id}&nbsp;· ${a.id}${evaluee(c,a.id)?' (évaluée)':' (mobilisée)'}"></span>`:'').join('')}</div>`}).join('');
    return `<div class="rs-grille" style="grid-template-rows:44px repeat(${comps.length},34px)">${tetes}${capsules}${lignes}</div>`;
  }
  const retour='<button type="button" class="rs-retour" data-t="aucun">Revenir à la liste des activités</button>';
  const taches=ids=>`<ul class="rs-taches">${ids.map(id=>`<li><b>${id.replace('T','T ')}</b>${esc(tache(id).label)}</li>`).join('')}</ul>`;
  function detail(){
    if(!choix)return `<div class="rs-entete"><p class="rs-sur">Les activités du référentiel</p></div><div class="rs-detail-corps"><ul class="rs-liste">${acts.map(a=>`<li><button type="button" data-t="activite" data-id="${a.id}"><b>${a.id}</b><span class="rs-act"><span>${esc(a.label)}</span><span class="rs-mini" aria-label="Compétences : ${comps.filter(c=>activitesDe(c.id).includes(a.id)).map(c=>c.id).join(', ')}">${comps.filter(c=>activitesDe(c.id).includes(a.id)).map(c=>`<i style="background:${COULEURS[c.id]}">${c.id}</i>`).join('')}</span></span><strong>${String(comps.filter(c=>activitesDe(c.id).includes(a.id)).length).padStart(2,'0')}</strong></button></li>`).join('')}</ul><p class="rs-note">Le nombre indique combien de compétences passent par l’activité. Choisissez une activité ou une ligne pour le détail.</p></div>`;
    if(choix.type==='activite'){const a=acts.find(x=>x.id===choix.id),l=comps.filter(c=>activitesDe(c.id).includes(a.id));
      return `<div class="rs-entete"><p class="rs-sur">Activité ${a.id}</p></div><div class="rs-detail-corps"><h3>${esc(a.label)}</h3><p class="rs-sous">Tâches</p>${taches(M.tasks.filter(t=>t.activity===a.id).map(t=>t.id))}<p class="rs-sous">${l.length} compétences passent par cette activité</p><div class="rs-pastilles">${l.map(c=>`<button type="button" style="background:${COULEURS[c.id]}" title="${esc(c.label)}" data-t="competence" data-id="${c.id}">${c.id}</button>`).join('')}</div>${retour}</div>`}
    const c=comps.find(x=>x.id===choix.id);
    return `<div class="rs-entete"><p class="rs-sur"><i class="rs-puce" style="background:${COULEURS[c.id]}"></i>Compétence ${c.id}</p></div><div class="rs-detail-corps"><h3>${esc(c.label)}</h3><p class="rs-sous">Évaluée dans l’unité ${c.unit}&nbsp;· épreuve ${epreuve(c.unit)}</p><p class="rs-sous">Principales tâches qui la mobilisent</p>${taches(M.mainTasks[c.id])}${retour}</div>`;
  }
  function dessiner(){racine.querySelector('.rs-plan-ici').innerHTML=plan();racine.querySelector('.rs-detail').innerHTML=detail()}
  racine.addEventListener('click',e=>{const b=e.target.closest('button[data-t]');if(!b)return;
    choix=b.dataset.t==='aucun'||est(b.dataset.t,b.dataset.id)?null:{type:b.dataset.t,id:b.dataset.id};dessiner()});
  dessiner();
})();
