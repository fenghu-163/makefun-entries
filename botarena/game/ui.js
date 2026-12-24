'use strict';

const $ = sel => document.querySelector(sel);
const views=['Arena','Replay','Leaderboard','Compare','Developer'];
// Pause on an informative exchange at first launch. New duels always start at order 1.
let current='Arena', active=playDuel(4242,'taktik','flux'), cursor=8;
let fingerprint=duelHash(active), speed=1, playing=false, timer, noticeTimer;
let seeds=[4242,7319,2048], focusBot='', league;
let versionX='taktik', versionY='taktik-2', comparisonData;
let trialFilter=-1, diffPage=0, flipsOnly=false;
const isDuel = () => current==='Arena'||current==='Replay';

function notify(text) {
  clearTimeout(noticeTimer);
  $('#notice').textContent=text;
  $('#notice').hidden=false;
  noticeTimer=setTimeout(()=>$('#notice').hidden=true,4500);
}
function render() {
  const nav=$('nav');
  nav.innerHTML=views.map(v=>'<button data-action="nav" data-id="'+v+'" '+
    (v===current?'aria-current="page"':'')+'>'+icon(v)+' '+v+'</button>').join('');
  const view=$('#view');
  view.className='shell '+current.toLowerCase();
  if(isDuel()) {
    view.innerHTML=duelForm(current==='Replay')+'<div id="board"></div>';
    renderFrame();
    return;
  }
  if(current==='Leaderboard') {
    league=roundRobin(seeds);
    view.innerHTML=leaderboard();
  }
  if(current==='Compare') {
    comparisonData=compareVersions(versionX,versionY,seeds);
    view.innerHTML=comparison();
  }
  if(current==='Developer') view.innerHTML=developer();
  drawSprites();
}
function drawSprites() {
  document.querySelectorAll('[data-skin]').forEach(c=>paintBot(c,...c.dataset.skin.split(',').map(Number)));
}
function renderFrame() {
  const focus=document.activeElement;
  const prior=focus.dataset.action;
  $('#board').innerHTML=duelView(current==='Replay');
  if($('#port'))paintPort($('#port'));
  drawSprites();
  if(prior && !focus.isConnected) {
    const ref=prior==='seek'?'.track .selected':'[data-action="'+prior+'"]'+(prior==='leg'?'.chosen':'');
    $('#board').querySelector(ref)?.focus({preventScroll:true});
  }
}
function pause() {
  playing=false;
  clearTimeout(timer);
}
function seek(n) {
  pause();
  cursor=Math.max(0,Math.min(59,n));
  renderFrame();
}
function tick() {
  timer=setTimeout(()=>{
    cursor++;
    if(cursor===59)pause();
    renderFrame();
    if(playing)tick();
  },1400/speed);
}
function toggle() {
  if(playing)pause();
  else {
    if(cursor===59)cursor=0;
    playing=true;
    tick();
  }
  renderFrame();
}
function navigate(page) {
  pause();
  current=page;
  render();
  window.scrollTo(0,0);
}
function openDuel(log,page='Replay',step=0) {
  active=log;
  fingerprint=duelHash(active);
  cursor=step;
  navigate(page);
}
function readSeeds() {
  const raw=$('#seeds').value.split(',').map(s=>s.trim());
  if(raw.length!==3||!raw.every(s=>/^[0-9]{1,9}$/.test(s))||new Set(raw.map(Number)).size!==3) {
    throw new Error('Enter three different 1–9 digit seeds, separated by commas.');
  }
  return raw.map(Number);
}
document.addEventListener('submit',e=>{
  e.preventDefault();
  try {
    if(e.target.id==='configure') {
      openDuel(playDuel(Number($('#seed').value),$('#player-a').value,$('#player-b').value),current);
    } else {
      seeds=readSeeds();
      if(e.target.id==='versions') {
        versionX=$('#x').value;
        versionY=$('#y').value;
      }
      trialFilter=-1;
      diffPage=0;
      flipsOnly=false;
      focusBot='';
      render();
    }
  } catch(err) { notify(err.message); }
});
document.addEventListener('input',e=>{
  const form=e.target.closest('form');
  if(!form)return;
  if(isDuel()&&playing)seek(cursor);
  const target=form.id==='season'?form.parentElement:form;
  if(!$('.draft'))target.insertAdjacentHTML('afterend',
    '<div class="draft">Results still show the previous settings. Use “'+form.querySelector('.primary,.outline').textContent.trim()+
    '” to apply.<button data-action="cancel">Discard edits</button></div>');
});
document.addEventListener('change',e=>{
  const mate={'player-a':'player-b','player-b':'player-a',x:'y',y:'x'}[e.target.id];
  if(mate)for(const option of $('#'+mate).options)option.disabled=option.value===e.target.value;
  if(e.target.id==='speed') {
    speed=Number(e.target.value);
    if(playing) { clearTimeout(timer); tick(); }
  }
});
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-action]');
  if(!button)return;
  const {action,id,n,trial,v}=button.dataset;
  switch(action) {
    case 'nav': navigate(id); break;
    case 'cancel': render(); break;
    case 'rules': if(isDuel())seek(cursor); $('#manual').showModal(); break;
    case 'close': $('#manual').close(); break;
    case 'roll':
      $('#seed').value=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000000);
      $('#configure').requestSubmit();
      break;
    case 'swap': {
      if(!$('#configure').reportValidity())break;
      openDuel(playDuel(Number($('#seed').value),$('#player-b').value,$('#player-a').value),current);
      break;
    }
    case 'inspect': navigate('Replay'); break;
    case 'toggle': toggle(); break;
    case 'leg': seek(Number(n)*30+stepIndex()); break;
    case 'seek': seek(Number(n)); break;
    case 'start': seek(0); break;
    case 'last': case 'end': seek(59); break;
    case 'back': seek(cursor-1); break;
    case 'next': seek(cursor+1); break;
    case 'tie': {
      const rounds=active.legs.flatMap(l=>l.rounds);
      const next=Array.from({length:60},(_,i)=>(cursor+1+i)%60).find(i=>rounds[i].reason==='seat priority');
      if(next===undefined)notify('No tied valid bids in this duel.');
      else seek(next);
      break;
    }
    case 'export': {
      const url=URL.createObjectURL(new Blob([exportFullDuelJSON(active)],{type:'application/json'}));
      const a=document.createElement('a');
      a.download='botarena-'+active.seed+'-'+fingerprint+'.json';
      a.href=url;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1500);
      break;
    }
    case 'import': if(isDuel())seek(cursor); $('#import').click(); break;
    case 'matches':
      focusBot=id||'';
      render();
      $('#fixtures').scrollIntoView();
      break;
    case 'fixture': openDuel(league.fixtures[Number(n)],'Replay',59); break;
    case 'trial':
      trialFilter=Number(n)===trialFilter?-1:Number(n);
      diffPage=0;
      render();
      break;
    case 'flips': flipsOnly=!flipsOnly; diffPage=0; render(); break;
    case 'page': diffPage+=Number(n); render(); break;
    case 'diff': openDuel(comparisonData.trials[Number(trial)].logs[Number(v)],'Replay',Number(n)); break;
  }
});
$('#import').addEventListener('change', async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file)return;
  try {
    if(file.size>250000)throw new Error('Log exceeds 250 KB');
    openDuel(importFullDuelJSON(await file.text()));
    notify('Verified all 60 settlements. Replay opened.');
  } catch(err) { notify(err.message); }
});
document.addEventListener('keydown',e=>{
  if(!isDuel()||$('#manual').open||e.target.matches('input,select')||e.altKey||e.ctrlKey||e.metaKey)return;
  const moves={ArrowLeft:cursor-1,ArrowRight:cursor+1,Home:0,End:59};
  if(Object.hasOwn(moves,e.key)) {
    e.preventDefault();
    seek(moves[e.key]);
  } else if(e.code==='Space'&&!e.target.matches('button')) {
    e.preventDefault();
    if(!e.repeat)toggle();
  }
});
render();
