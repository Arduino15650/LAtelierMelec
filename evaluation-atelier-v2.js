(function(){
  const LEVELS=[{code:'NE',label:'Non évalué',factor:null},{code:'N1',label:'Non maîtrisé',factor:0},{code:'N2',label:'Insuffisamment maîtrisé',factor:1/3},{code:'N3',label:'Maîtrisé',factor:2/3},{code:'N4',label:'Très bien maîtrisé',factor:1}];
  function levelCode(value){if(LEVELS.some(level=>level.code===value))return value;if(value===0||value===1)return'N1';if(value===2)return'N2';if(value===3)return'N3';if(value===4)return'N4';return'NE'}
  function levelFactor(value){const level=LEVELS.find(item=>item.code===levelCode(value));return level?level.factor:null}
  function assignedStudents(activity){const ids=Array.isArray(activity.studentIds)?activity.studentIds:[];const queue=window.melecEvaluationQueue;const pupils=ids.length?state.students.filter(student=>ids.includes(student.id)):activity.audience==='selected'?[]:state.students.filter(student=>student.className===activity.className);return queue?.activityId===activity.id?pupils.filter(student=>queue.studentIds.includes(student.id)):pupils}
  const N=window.MelecNotation,mappingFor=cid=>window.MELEC?.criterionTasks?.[cid];
  function criteriaByTask(activity,competencyId){return N.placeCriteria(activity,competencyId,mappingFor(competencyId))}
  function taskIds(activity,competencyId){return N.taskIds(activity,competencyId)}
  function competencyResult(activity,student,competencyId){return N.competencyResult(activity,activity.scores?.[student.id],competencyId,mappingFor(competencyId))}
  scoreResult=function(activity,student){return N.activityResult(activity,activity.scores?.[student.id],mappingFor)};
  studentScore=function(activity,student){
    const result=scoreResult(activity,student),feedback=activity.feedback?.[student.id]||{};
    const totalWeight=(activity.competencies||[]).reduce((sum,cid)=>sum+(Number(activity.weights?.[cid])||1),0)||1;
    const competencies=(activity.competencies||[]).map(cid=>{const competency=MELEC.competencies.find(item=>item.id===cid);if(!competency)return'';const keys=(activity.criteria||[]).filter(key=>key.split(':')[0]===cid),tasks=taskIds(activity,cid),cr=competencyResult(activity,student,cid),weight=Number(activity.weights?.[cid])||1,scores=activity.scores?.[student.id]||{},masteryKey=`mastery:${cid}`,mastery=levelCode(scores[masteryKey]),excluded=scores[masteryKey]!==undefined&&mastery==='NE';const buttons=(key,compact=false,auto=null)=>`<div class="evaluation-levels ${compact?'compact':''}" role="group">${LEVELS.map(level=>`<button type="button" ${excluded&&key!==masteryKey?'disabled':''} class="evaluation-level level-${level.code.toLowerCase()} ${levelCode(scores[key])===level.code&&!(auto&&scores[key]===undefined)?'selected':''} ${auto&&scores[key]===undefined&&auto===level.code?'selected auto-level':''}" data-eval-score="${student.id}|${key}" data-value="${level.code}" title="${level.label}" aria-pressed="${levelCode(scores[key])===level.code}"><strong>${level.code}</strong><span>${level.label}</span></button>`).join('')}</div>`;const placed=criteriaByTask(activity,cid),v3=activity.scoring==='v3',coefTag=value=>v3?`<small class="eval-coef">coef ${String(value).replace('.',',')}</small>`:'',criterionRow=(key,tid)=>{const index=Number(key.split(':')[1]),criterion=competency.criteria[index]||'Critère',scoreKey=N.criterionScoreKey(activity,key,tid);if(scoreKey!==key&&scores[scoreKey]===undefined&&scores[key]!==undefined)scores[scoreKey]=scores[key];const noteKey=`critere:${scoreKey}`;return`<div class="evaluation-criterion task-criterion"><p>${esc(criterion)}${coefTag(N.criterionWeight(activity,key))}</p>${buttons(scoreKey,true)}</div><label class="criterion-note"><input type="text" data-feedback="${student.id}|${esc(noteKey)}" ${excluded?'disabled':''} value="${esc(feedback[noteKey]||'')}" placeholder="Précision sur ce critère (facultatif)"></label>`},noteField=tid=>{const field=`tache:${cid}:${tid}`;if(!String(feedback[field]||'').trim())return'';return`<label class="task-note"><span>Précision sur le ou les critères</span><textarea rows="2" data-feedback="${student.id}|${esc(field)}" ${excluded?'disabled':''} placeholder="Facultatif : observation, condition de réalisation, point à reprendre…">${esc(feedback[field]||'')}</textarea></label>`},taskRows=tasks.map(tid=>{const task=MELEC.tasks.find(item=>item.id===tid),own=placed.byTask[tid]||[];return`<div class="evaluation-task-block"><div class="evaluation-criterion task-evaluation-row"><p><b>${esc(tid)}</b> — ${esc(task?.label||tid)}${coefTag(N.taskWeight(activity,cid,tid))}${v3&&cr.tasks[tid]!=null?`<small class="eval-task-score">${Math.round(cr.tasks[tid]*100)} %</small>`:''}</p>${buttons(`task:${cid}:${tid}`,true)}</div>${own.length?`<div class="task-criteria"><h5>Critères d’évaluation</h5>${own.map(key=>criterionRow(key,tid)).join('')}</div>`:''}${noteField(tid)}</div>`}).join(''),groupRows=(title,list)=>list.length?`<div class="evaluation-task-block task-common"><h5>${title}</h5>${list.map(key=>criterionRow(key)).join('')}</div>`:'',criterionRows=groupRows('Commun à toutes les tâches de la compétence',placed.common)+groupRows('Critères rattachés à une autre tâche (non retenue dans l’activité)',placed.other);return`<section class="evaluation-competency ${excluded?'not-evaluated':''}"><header><span class="evaluation-code">${esc(cid)} · ${esc(competency.unit||'')}</span><div><h3>${esc(competency.label||'Compétence')}</h3><small>Poids : ${(20*weight/totalWeight).toFixed(2)} points sur 20</small></div><strong class="competency-score">${cr.factor===null?'—':Math.round(cr.factor*100)+' %'}</strong></header><div class="mastery-evaluation"><h4>Maîtrise globale de la compétence${v3?` <small class="eval-coef">coef ${String(N.masteryWeight(activity,cid)).replace('.',',')}</small>`:''}${v3&&!excluded?`<small class="mastery-auto-note">${cr.masteryManual?(cr.masteryAuto&&cr.masteryAuto!==mastery?`Ajustée par l’enseignant · calcul tâches et critères : ${cr.masteryAuto}`:'Positionnée par l’enseignant'):cr.masteryAuto?`Automatique : moyenne pondérée des tâches et critères = ${Math.round(cr.detail*100)} % → ${cr.masteryAuto}. Cliquez un niveau pour l’ajuster.`:'Se positionne automatiquement dès qu’une tâche ou un critère est évalué.'}</small>`:''}</h4>${buttons(masteryKey,false,v3?cr.masteryAuto:null)}</div><div class="evaluation-group"><h4>Tâches, critères d’évaluation et niveaux constatés</h4>${taskRows||'<p class="evaluation-none">Aucune tâche associée.</p>'}${criterionRows}${keys.length?'':'<p class="evaluation-none">Aucun critère sélectionné pour cette compétence.</p>'}</div></section>`}).join('');
    const details=result.competencies.map(item=>`${item.id} : ${Math.round(item.factor*100)} %`).join(' · ');
    return`<section class="panel evaluation-student"><div class="evaluation-student-head"><div><span class="evaluation-kicker">Évaluation individuelle</span><h2>${esc(student.name)}</h2><p>${esc(student.className)} · Activité : ${esc(activity.title)}</p></div><div class="automatic-score"><span>Note automatique pondérée</span><strong>${result.note===null?'—':result.note.toFixed(2)}<small>${result.note===null?'':' / 20'}</small></strong><p>${details||'Sélectionnez un niveau pour commencer.'}</p></div></div><div class="evaluation-scale-note"><strong>Notation pondérée automatique</strong><span>NE est exclu du calcul. N1 = 0 %, N2 = 33 %, N3 = 67 %, N4 = 100 %. Un second clic désélectionne le niveau.</span></div><div class="evaluation-competencies">${competencies||'<p class="empty">Aucune compétence sélectionnée pour cette activité.</p>'}</div><div class="student-feedback evaluation-notes"><div class="field full"><label>Appréciation</label><textarea data-feedback="${student.id}|appreciation" placeholder="Appréciation générale et axes de progression…">${esc(feedback.appreciation||'')}</textarea></div><div class="field"><label>Date d’évaluation</label><input type="date" data-feedback="${student.id}|evaluationDate" value="${esc(feedback.evaluationDate||'')}"></div><div class="field"><label>Évaluateurs / jury</label><input data-feedback="${student.id}|jury" value="${esc(feedback.jury||'')}" placeholder="Nom de l’évaluateur"></div></div><div class="feedback-save-status" data-feedback-status="${student.id}">Enregistrement automatique</div></section>`
  };
  // Les commentaires sont gardés en mémoire à chaque frappe et écrits 300 ms après la dernière,
  // ou immédiatement en quittant le champ, la page ou l'onglet.
  let feedbackSaveTimer=null;
  function flushFeedbackSave(){if(feedbackSaveTimer===null)return;clearTimeout(feedbackSaveTimer);feedbackSaveTimer=null;save()}
  function scheduleFeedbackSave(){clearTimeout(feedbackSaveTimer);feedbackSaveTimer=setTimeout(()=>{feedbackSaveTimer=null;save()},300)}
  window.addEventListener('pagehide',flushFeedbackSave);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushFeedbackSave()});
  grade=function(id){flushFeedbackSave();
    const activity=state.activities.find(item=>item.id===id);if(!activity)return;if(gradeActivityId!==id){gradeActivityId=id;gradeStudent=''}gradeClass=activity.className||'';currentId=id;showRaw('editor');const students=assignedStudents(activity).sort((a,b)=>a.name.localeCompare(b.name,'fr'));if(gradeStudent&&!students.some(student=>student.id===gradeStudent))gradeStudent='';const selected=students.find(student=>student.id===gradeStudent);
    $('#editorView').innerHTML=`<div class="page-head evaluation-title"><div><span class="evaluation-kicker">Activité en atelier</span><h1>${esc(activity.title)}</h1><p>Évaluez chaque critère avec l’échelle nationale de maîtrise.</p></div></div><div class="panel grade-picker"><div class="field"><label>Classe</label><input value="${esc(gradeClass||'Non renseignée')}" readonly></div><div class="picker-arrow">→</div><div class="field"><label>Élève à évaluer</label><select id="gradeStudent" onchange="changeGradeStudent(this.value)"><option value="">Choisir un élève…</option>${students.map(student=>`<option value="${student.id}" ${gradeStudent===student.id?'selected':''}>${esc(student.name)}</option>`).join('')}</select></div></div>${!students.length?`<div class="panel empty"><h2>Aucun élève associé</h2><p>Associez un ou plusieurs élèves à cette activité depuis sa fiche.</p></div>`:selected?studentScore(activity,selected):`<div class="evaluation-welcome"><span>◎</span><h2>Sélectionnez un élève</h2><p>Son évaluation et sa note automatique apparaîtront ici.</p></div>`}<div class="grade-page-actions no-print"><button class="button primary" onclick="exportGrades(${jsq(activity.id)})">Exporter les notes</button><button class="button" onclick="window.print()">Imprimer</button><button class="button" onclick="show('activities')">Fermer</button></div>`;
    $$('[data-eval-score]').forEach(button=>button.onclick=event=>{const target=event.currentTarget,[sid,key]=target.dataset.evalScore.split('|'),value=target.dataset.value;activity.scores??={};activity.scores[sid]??={};const current=levelCode(activity.scores[sid][key]);if(current===value)delete activity.scores[sid][key];else{activity.scores[sid][key]=value;if(key.startsWith('mastery:')&&value==='NE'){const cid=key.slice(8);Object.keys(activity.scores[sid]).filter(scoreKey=>scoreKey.startsWith(`task:${cid}:`)||scoreKey.startsWith(`${cid}:`)).forEach(scoreKey=>delete activity.scores[sid][scoreKey])}}save();grade(id)});
    $$('[data-feedback]').forEach(input=>{input.onchange=input.onblur=flushFeedbackSave;input.oninput=event=>{const[sid,field]=event.target.dataset.feedback.split('|');activity.feedback??={};activity.feedback[sid]??={};activity.feedback[sid][field]=event.target.value;scheduleFeedbackSave();const status=document.querySelector(`[data-feedback-status="${sid}"]`);if(status){status.textContent='Enregistré';clearTimeout(status._timer);status._timer=setTimeout(()=>status.textContent='Enregistrement automatique',1200)}}})
  };
  window.grade=grade;window.scoreResult=scoreResult;window.studentScore=studentScore;window.melecCriteriaByTask=criteriaByTask;
})();

/* Le verrou est propre à chaque élève et reste enregistré avec l'activité. */
(function(){
  const renderGrade=window.grade;
  window.grade=grade=function(id){
    renderGrade(id);
    const activity=state.activities.find(item=>item.id===id);
    const student=state.students.find(item=>item.id===gradeStudent);
    const panel=document.querySelector('#editorView .evaluation-student');
    if(!activity||!student||!panel)return;
    const locked=Boolean(activity.evaluationLocks?.[student.id]);
    panel.querySelectorAll('[data-eval-score],[data-feedback]').forEach(control=>{
      control.disabled=locked;
      control.setAttribute('aria-disabled',String(locked));
    });
    const action=document.createElement('div');
    action.className='evaluation-lock-action no-print';
    const status=document.createElement('p');
    status.className='evaluation-lock-status';
    status.textContent=locked?'Évaluation verrouillée : les notes et commentaires sont protégés.':'Évaluation modifiable : verrouillez-la une fois terminée.';
    const button=document.createElement('button');
    button.type='button';
    button.className='button evaluation-lock-button'+(locked?' is-locked':'');
    button.textContent=locked?'Déverrouiller l’évaluation':'Verrouiller l’évaluation';
    button.setAttribute('aria-pressed',String(locked));
    button.addEventListener('click',()=>{
      if(locked&&!window.confirm('Déverrouiller l’évaluation de cet élève pour pouvoir la modifier ?'))return;
      activity.evaluationLocks??={};
      activity.evaluationLocks[student.id]=!locked;
      save();
      if(!locked){
        const assigned=Array.isArray(activity.studentIds)&&activity.studentIds.length
          ? activity.studentIds
          : activity.audience==='selected'||activity.audience==='students'
            ? []
            : state.students.filter(entry=>entry.className===activity.className).map(entry=>entry.id);
        const queue=window.melecEvaluationQueue?.activityId===id?window.melecEvaluationQueue.studentIds:assigned;
        const next=queue.map(sid=>state.students.find(entry=>entry.id===sid)).find(entry=>entry&&entry.className===activity.className&&!activity.evaluationLocks[entry.id]&&scoreResult(activity,entry).count===0);
        if(next){gradeStudent=next.id;window.grade(id);return;}
        gradeStudent='';
        gradeActivityId=null;
        window.melecEvaluationQueue=null;
        if(window.showEvaluatedActivities)window.showEvaluatedActivities();
        else show('activities');
        toast('Tous les élèves de cette sélection sont évalués.');
        return;
      }
      window.grade(id);
    });
    action.append(status,button);
    panel.append(action);
  };
})();
