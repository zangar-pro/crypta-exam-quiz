'use strict';
const $ = id => document.getElementById(id);
const STORE = 'crypta-quiz-progress-v1';
const SESSION = 'crypta-quiz-session-v2';
const MODES = {practice:'Тренировка', exam:'Экзамен', mistakes:'Работа над ошибками'};
let bank = [], mode = 'practice', deck = [], idx = 0, answers = {}, locked = {}, filter = 'wrong', lastResult = null;
let selection = 'practice', sessionFinished = false, currentScreen = 'home';

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function remove(key) { try { localStorage.removeItem(key); } catch {} }
function saved() { const s=read(STORE,{attempts:{}}); return s && s.attempts ? s : {attempts:{}}; }
function randomize(a) {
  const b=[...a]; for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]];} return b;
}
function node(tag, cls, text) { const n=document.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n; }
function show(section) {
  currentScreen=section;
  for (const id of ['home','quiz','results']) $(id).hidden=id!==section;
  window.scrollTo({top:0,behavior:'instant'});
  if(section==='home'){updateStats();updateResume();}
}
function updateStats(){
  const qids=new Set(bank.filter(q=>q.answer!==null).map(q=>String(q.id)));
  const a=Object.entries(saved().attempts).filter(([id,x])=>qids.has(id) && x).map(([,x])=>x);
  const mastered=a.filter(x=>x.correct).length, errors=a.filter(x=>(x.wrong||0)>0).length;
  const trials=a.reduce((s,x)=>s+(x.right||0)+(x.wrong||0),0),right=a.reduce((s,x)=>s+(x.right||0),0);
  const total=qids.size, pct=total?Math.round(mastered/total*100):0;
  $('total').textContent=bank.length||277; $('gradable').textContent=total||267;
  $('mastered').textContent=mastered; $('mastery').textContent=pct+'%'; $('masterbar').style.width=pct+'%';
  $('accuracy').textContent=trials?Math.round(right/trials*100)+'%':'—'; $('errors').textContent=errors;
  $('overview-caption').textContent=mastered?('Последний ответ верный в '+mastered+' из '+total+' оцениваемых вопросов.'):'Начни первую тренировку — каждый верный ответ приближает к цели.';
  $('mistake-count').textContent=errors?errors+' вопросов для повторения':'Вопросы, в которых ошибался';
  const ungraded=bank.filter(q=>q.answer===null).length;
  $('home-note').textContent=bank.length?'Все вопросы с русским разбором. '+ungraded+' вопросов требуют уточнения и не влияют на оценку.':'Ключ составлен для тренировки. Спорные вопросы не влияют на результат.';
}
function setMode(nextMode){
  selection=nextMode;
  for(const b of document.querySelectorAll('.mode')){const selected=b.dataset.mode===nextMode;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));}
  if(bank.length)$('start').replaceChildren(document.createTextNode(nextMode==='exam'?'Начать экзамен':nextMode==='mistakes'?'Повторить ошибки':'Начать тренировку'),node('span','','→'));
}
function persist(){
  if(sessionFinished||!deck.length)return;
  write(SESSION,{mode,deck:deck.map(q=>({id:q.id,order:q.order})),idx,answers,locked});
}
function updateResume(){
  const s=read(SESSION,null), valid=!!(s&&Array.isArray(s.deck)&&s.deck.length&&bank.length);
  $('resume-card').hidden=!valid;
  if(valid)$('resume-info').textContent=(MODES[s.mode]||MODES.practice)+' · '+Object.keys(s.answers||{}).length+' из '+s.deck.length+' отвечено';
}
function start(customSet){
  if(!bank.length)return;
  const current=read(SESSION,null);
  if(current&&current.deck?.length&&!sessionFinished&&!customSet&&!confirm('Начать новую сессию вместо сохранённой?'))return;
  mode=customSet?'mistakes':selection;
  let set=customSet|| (mode==='mistakes'?bank.filter(q=>(saved().attempts[q.id]?.wrong||0)>0):[...bank]);
  if(!set.length){alert('Ошибок пока нет. Сначала пройди тренировку.');return;}
  const shuf=$('shuffle').checked;
  if(shuf)set=randomize(set);
  const limit=customSet?'all':$('count').value;
  deck=(limit==='all'?set:set.slice(0,Number(limit))).map(q=>({...q,order:shuf?randomize(q.options.map((_,i)=>i)):q.options.map((_,i)=>i)}));
  idx=0;answers={};locked={};sessionFinished=false;persist();openQuiz();
}
function restore(){
  const s=read(SESSION,null);if(!s?.deck?.length)return;
  const map=new Map(bank.map(q=>[q.id,q]));
  deck=s.deck.filter(x=>map.has(x.id)).map(x=>{const q=map.get(x.id);const order=Array.isArray(x.order)&&x.order.length===q.options.length&&new Set(x.order).size===q.options.length&&x.order.every(v=>Number.isInteger(v)&&v>=0&&v<q.options.length)?x.order:q.options.map((_,i)=>i);return {...q,order};});
  if(!deck.length){remove(SESSION);updateResume();return;}
  mode=Object.hasOwn(MODES,s.mode)?s.mode:'practice';idx=Math.max(0,Math.min(deck.length-1,Number(s.idx)||0));
  answers=s.answers||{};locked=s.locked||{};sessionFinished=false;openQuiz();
}
function openQuiz(){$('sessionmode').textContent=MODES[mode];show('quiz');render();}
function record(q,option){
  if(q.answer===null)return;
  const s=saved();
  s.attempts[q.id]??={right:0,wrong:0,correct:false};
  const a=s.attempts[q.id];a.right=a.right||0;a.wrong=a.wrong||0;
  if(option===q.answer){a.right++;a.correct=true;}else{a.wrong++;a.correct=false;}
  write(STORE,s);
}
function choose(option){
  const q=deck[idx];if(!q||locked[q.id])return;
  answers[q.id]=option;
  if(mode!=='exam'){locked[q.id]=true;record(q,option);}
  persist();render();
}
function renderFeedback(q,picked){
  const box=$('feedback');box.hidden=!locked[q.id]||mode==='exam';
  if(box.hidden)return;
  const ungraded=q.answer===null,correct=picked===q.answer;
  box.className='feedback'+(ungraded?' ungraded':correct?'':' incorrect');
  const top=node('div','feedback-top');
  top.append(node('span','feedback-icon',ungraded?'i':correct?'✓':'×'),node('span','feedback-status',ungraded?'Вопрос без оценки':correct?'Верно!':'Неверно — запомним'));
  box.replaceChildren(top);
  if(!ungraded){const p=node('p','feedback-answer');p.append(node('strong','','Правильный ответ: '),document.createTextNode(q.options[q.answer]));box.append(p);}
  box.append(node('p','feedback-heading','ОБЪЯСНЕНИЕ НА РУССКОМ'),node('p','feedback-explanation',q.explanation||'Объяснение пока не добавлено.'));
}
function renderNav(){
  const nav=$('questionnav');nav.replaceChildren();
  deck.forEach((q,i)=>{
    const b=node('button','navitem',String(i+1));b.type='button';
    const given=answers[q.id]!==undefined;
    if(given){b.classList.add('answered');if(mode!=='exam'&&q.answer!==null)b.classList.add(answers[q.id]===q.answer?'correctnav':'wrongnav');}
    if(i===idx){b.classList.add('current');b.setAttribute('aria-current','step');}
    b.setAttribute('aria-label','Вопрос '+(i+1)+(given?', отвечен':', не отвечен'));
    b.addEventListener('click',()=>move(i));nav.append(b);
  });
  $('nav-count').textContent=Object.keys(answers).length+'/'+deck.length;
}
function render(){
  const q=deck[idx];if(!q)return;const picked=answers[q.id],revealed=mode!=='exam'&&!!locked[q.id];
  const completed=deck.filter(x=>answers[x.id]!==undefined).length;
  $('counter').textContent=(idx+1)+' / '+deck.length;$('score').textContent=completed+' из '+deck.length+' отвечено';
  $('progressbar').style.width=(completed/deck.length*100)+'%';
  $('sourceid').textContent='ВОПРОС № '+q.id;$('reviewtag').hidden=q.answer!==null;
  $('question').textContent=q.question;
  $('instruction').textContent=mode==='exam'?'Выбери ответ. Проверка — в конце экзамена.':revealed?'Ответ сохранён':'Выбери один ответ';
  $('choices').replaceChildren();
  q.order.forEach((orig,i)=>{
    const b=node('button','choice');b.type='button';b.setAttribute('aria-pressed',String(picked===orig));
    if(picked===orig)b.classList.add('selected');
    let indicator='';
    if(revealed&&q.answer!==null){
      if(q.answer===orig){b.classList.add('correct');indicator='✓';}
      else if(picked===orig){b.classList.add('wrong');indicator='×';}
      else b.classList.add('dim');
    }
    b.append(node('span','letter',String.fromCharCode(65+i)),node('span','choice-text',q.options[orig]),node('span','choice-state',indicator));
    b.disabled=revealed;b.addEventListener('click',()=>choose(orig));$('choices').append(b);
  });
  renderFeedback(q,picked);renderNav();
  $('prev').disabled=idx===0;
  $('next').disabled=picked===undefined;
  const label=completed===deck.length?'Завершить':idx===deck.length-1?'К пропущенным':'Дальше';
  $('next').replaceChildren(document.createTextNode(label),node('span','','→'));
}
function move(i){idx=Math.max(0,Math.min(deck.length-1,i));persist();render();window.scrollTo({top:0,behavior:'instant'});}
function advance(){
  if(answers[deck[idx].id]===undefined)return;
  if(deck.every(q=>answers[q.id]!==undefined)){finish();return;}
  if(idx<deck.length-1)move(idx+1);else move(deck.findIndex(q=>answers[q.id]===undefined));
}
function finish(){
  if(sessionFinished)return;
  sessionFinished=true;
  if(mode==='exam')for(const q of deck)if(answers[q.id]!==undefined)record(q,answers[q.id]);
  remove(SESSION);
  const graded=deck.filter(q=>q.answer!==null&&answers[q.id]!==undefined),correct=graded.filter(q=>answers[q.id]===q.answer),wrong=graded.filter(q=>answers[q.id]!==q.answer);
  const ungraded=deck.filter(q=>q.answer===null&&answers[q.id]!==undefined);
  const pct=graded.length?Math.round(correct.length/graded.length*100):0;
  $('resultpct').textContent=graded.length?pct+'%':'—';$('result-ring').style.setProperty('--score',pct);
  $('resultcorrect').textContent=correct.length;$('resultwrong').textContent=wrong.length;$('resultungraded').textContent=ungraded.length;
  $('resulttitle').textContent=!graded.length?'Сессия завершена':pct>=85?'Отличная работа!':pct>=60?'Хороший прогресс':'Продолжаем учиться';
  $('resultnote').textContent='Проверено '+graded.length+' из '+deck.length+' вопросов. '+(ungraded.length?ungraded.length+' без оценки. ':'')+'Все результаты сохранены на этом устройстве.';
  $('retry').disabled=!wrong.length;lastResult={deck:[...deck],answers:{...answers},wrong};
  filter=wrong.length?'wrong':'all';renderReview();updateStats();show('results');
}
function renderReview(){
  if(!lastResult)return;
  for(const b of document.querySelectorAll('.filter')){b.classList.toggle('active',b.dataset.filter===filter);b.setAttribute('aria-pressed',String(b.dataset.filter===filter));}
  const container=$('mistakelist');container.replaceChildren();
  const set=filter==='wrong'?lastResult.wrong:lastResult.deck;
  if(!set.length){container.append(node('p','empty','Ошибок нет!'));return;}
  for(const q of set){
    const picked=lastResult.answers[q.id],ungraded=q.answer===null,correct=picked===q.answer;
    const d=node('details','reviewitem');
    const s=node('summary');const label=node('span','review-label');
    label.append(node('span','review-result '+(ungraded?'':correct?'right':'wrong'),ungraded?'Без оценки':correct?'Верно':'Ошибка'),document.createTextNode('№ '+q.id+' · '+q.question));s.append(label);d.append(s);
    const body=node('div','review-body');
    const chosen=node('p');chosen.append(node('b','','Твой ответ: '),document.createTextNode(picked===undefined?'Нет ответа':q.options[picked]));body.append(chosen);
    if(!ungraded){const right=node('p');right.append(node('b','','Правильно: '),document.createTextNode(q.options[q.answer]));body.append(right);}
    const explanation=node('div','review-explanation');explanation.append(node('div','feedback-heading','ОБЪЯСНЕНИЕ НА РУССКОМ'),node('p','',q.explanation||'Объяснение пока не добавлено.'));body.append(explanation);d.append(body);
    if(filter==='wrong')d.open=true;container.append(d);
  }
}
for(const b of document.querySelectorAll('.mode'))b.addEventListener('click',()=>setMode(b.dataset.mode));
for(const b of document.querySelectorAll('.filter'))b.addEventListener('click',()=>{filter=b.dataset.filter;renderReview();});
$('start').addEventListener('click',()=>start());
$('back').addEventListener('click',()=>{persist();show('home');});
$('brand').addEventListener('click',e=>{e.preventDefault();if(currentScreen==='quiz')persist();show('home');});
$('prev').addEventListener('click',()=>move(idx-1));$('next').addEventListener('click',advance);
$('again').addEventListener('click',()=>show('home'));
$('retry').addEventListener('click',()=>{if(lastResult?.wrong.length)start(lastResult.wrong);});
$('resume').addEventListener('click',restore);
$('reset').addEventListener('click',()=>{if(confirm('Удалить сохранённую статистику и незавершённую сессию?')){remove(STORE);remove(SESSION);sessionFinished=true;deck=[];lastResult=null;updateStats();updateResume();}});
fetch('./data/questions.json?v=2').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(data=>{
  if(!Array.isArray(data)||!data.length)throw Error('Invalid question bank');
  bank=data;updateStats();updateResume();$('start').disabled=false;setMode('practice');
}).catch(()=>{$('start').disabled=true;$('start').textContent='Ошибка загрузки базы. Обнови страницу.';});
