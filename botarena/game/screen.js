'use strict';

const icons = {
  Arena:'M4 4l7 7m-7-7 5 1-4 4zM20 4l-1 5-4-4zm0 0L4 20m16 0-7-7m0 4 4-4M7 13l4 4',
  Replay:'M3 4v6h6M4 9a9 9 0 1 1 1 9m6-11v6l4 2',
  Leaderboard:'M6 3h12v5a6 6 0 0 1-12 0zM6 5H2c0 5 2 7 5 7m11-7h4q0 7-5 7m-5 2v6M7 21h10',
  Compare:'M3 5h6l6 14h6m-4-4 4 4-4 3M3 19h5l2-4m4-7 2-3h5m-4-3 4 3-4 4',
  Developer:'M7 6l-5 6 5 6m10-12 5 6-5 6M14 3l-4 18',
  play:'M6 4v16l13-8z', pause:'M6 4h3v16H6zm9 0h3v16h-3z',
  next:'M6 5l9 7-9 7zm12 0v14', back:'M18 5l-9 7 9 7zM6 5v14',
  start:'M19 5l-8 7 8 7M6 5v14', end:'M5 5l8 7-8 7m13-14v14',
  dice:'M4 3h16v18H4zM8 7v1m8 8v1m-4-5v1',
  export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  import:'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',
  cube:'M12 2l9 5v10l-9 5-9-5V7zm0 20V12l9-5m-9 5L3 7m5-3 9 5',
  check:'M3 12l6 6L21 6', up:'M3 18l7-7 4 4 7-9m-7 0h7v7',
  right:'M4 12h16m-6-6 6 6-6 6'
};
const icon = (name, n=18) => '<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="'+
  (['play','pause','next','back'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[name]+'"/></svg>';
const titleOf = id => bots.find(b=>b.id===id).name;
const strategy = id => bots.find(b=>b.id===id).style;
const nameOf = p => titleOf(active.players[p]);
const pad = n => String(n).padStart(2,'0');
const sign = n => (n>0?'+':'')+n;
const quote = b => b===null?'Pass':(typeof b==='string'?'Invalid':String(b));
const tone = n => n>0?'a':n<0?'b':'';
const legIndex = () => Math.floor(cursor / 30);
const stepIndex = () => cursor % 30;
const round = () => active.legs[legIndex()].rounds[stepIndex()];
function avatar(id, color, mirror=false, extra='') {
  const variant = bots.findIndex(b=>b.id===id);
  return '<canvas aria-hidden="true" class="bot '+extra+'" width="48" height="48" data-skin="'+variant+','+(color??[2,3,0,1,4][variant%5])+','+Number(mirror)+'"></canvas>';
}
function pick(label, key, current, skip, color='') {
  return '<label class="pick '+color+'"><span>'+label+'</span><select id="'+key+'">'+bots.map(b=>
    '<option value="'+b.id+'" '+(b.id===current?'selected ':'')+(b.id===skip?'disabled':'')+'>'+b.name+'</option>'
  ).join('')+'</select></label>';
}
function duelForm(replay) {
  const [a,b]=active.players;
  return '<form class="setup" id="configure">'+pick('Bot A','player-a',a,b,'a')+
    '<button type="button" class="swap" title="Swap players" aria-label="Swap players" data-action="swap">⇄</button>'+
    pick('Bot B','player-b',b,a,'b')+
    '<label class="pick seed"><span>Seed</span><input id="seed" type="text" inputmode="numeric" pattern="[0-9]{1,9}" title="1 to 9 digits" required maxlength="9" size="9" value="'+active.seed+'"></label>'+
    '<button type="button" data-action="roll" aria-label="New random seed" title="New random seed">'+icon('dice',21)+'</button>'+
    '<button class="outline" type="submit">'+(replay?'Open replay':'New duel')+icon('right')+'</button>'+
    (replay?'<button type="button" data-action="last">Last order</button>':
      '<div class="hash"><small>Log hash</small><strong>'+fingerprint+'</strong></div>')+'</form>';
}
function bidCard(p,r) {
  const left=r.left[p], first=p===legIndex(), wins=p===r.winner;
  return '<section class="bidcard '+(p?'b':'a')+(wins?' victor':'')+'">'+
    '<div class="seat"><span>BOT '+(p?'B':'A')+'</span><span>SEAT '+(first?'1 ★':'2')+'</span></div>'+
    '<h2>'+nameOf(p)+'</h2><div class="digits"><span>Bid</span><strong>'+quote(r.bids[p])+'</strong></div>'+
    '<div class="capacity"><span>Capacity</span><b>'+left+' <em>/ 24</em></b></div>'+
    '<div class="meter" aria-hidden="true">'+Array.from({length:24},(_,n)=>'<i class="'+(n<left?'filled':n<r.before[p]?'spent':'')+'"></i>').join('')+'</div>'+
    '<div class="tally"><span>Total score</span><b>'+r.totals[p]+'</b></div></section>';
}
function explanation(r,o) {
  if (r.winner===null) {
    if (o.ceiling<=o.cost) return 'No room above cost · ceiling '+o.ceiling+' ≤ cost '+o.cost;
    if (r.before.every(c=>c<o.size)) return 'Neither bot can fit '+o.size+' units';
    return r.status.every(s=>s==='pass')?'Both bots passed · no capacity spent':'Neither quote qualified · no capacity spent';
  }
  const w=r.winner, bid=r.bids[w];
  const why = r.reason==='lower bid'?'Lower bid '+bid+' < '+r.bids[1-w]:
    r.reason==='seat priority'?'Tie at '+bid+' · Seat 1 priority':'Only valid bid';
  return why+' &nbsp;·&nbsp; '+bid+' bid − '+o.cost+' cost = +'+r.gain;
}
function stage(r,o) {
  const w=r.winner;
  return '<div class="stage"><canvas id="port" width="400" height="118" aria-hidden="true"></canvas>'+
    '<div class="order"><small>'+icon('cube')+' Order <b>'+pad(o.number)+'</b> / 30</small>'+
    '<div class="specs"><span>Size<b>'+o.size+'<em> u</em></b></span><span>Ceiling<b>'+o.ceiling+'</b></span><span>Cost<b>'+o.cost+'</b></span></div></div>'+
    active.players.map((id,p)=>bidCard(p,r)+avatar(id,p,p,'fighter p'+p+(w===p?' lift':''))).join('')+
    '<div class="verdict '+(w===null?'':w?'b':'a')+'"><b>'+(w===null?'Unclaimed':nameOf(w)+' wins +'+r.gain)+'</b><span>'+explanation(r,o)+'</span></div></div>';
}
function endBanner() {
  if (cursor!==59) return '';
  const w=active.winner;
  return '<div class="final">'+icon('Leaderboard',28)+'<b>'+(w===null?'Duel drawn':nameOf(w)+' wins the duel')+
    '</b> &nbsp; '+active.totals.join(' – ')+' &nbsp; · &nbsp; Leg 1 &nbsp; '+active.legs[0].score.join(' – ')+
    ' &nbsp; · &nbsp; Leg 2 &nbsp; '+active.legs[1].score.join(' – ')+'</div>';
}
function playback(replay) {
  const leg=legIndex();
  function key(action,title,disabled=false) {
    return '<button title="'+title+'" aria-label="'+title+'" data-action="'+action+'" '+(disabled?'disabled':'')+'>'+icon(action,21)+'</button>';
  }
  return endBanner()+'<section class="controls panel"><div class="transport"><div class="switch">'+[0,1].map(i=>
    '<button data-action="leg" data-n="'+i+'" class="'+(i===leg?'chosen':'')+'" title="Same order, '+nameOf(i)+' gets Seat 1">Leg '+(i+1)+'</button>'
  ).join('')+'</div><div class="deck">'+key('start','First order',!cursor)+key('back','Previous order',!cursor)+
    '<button data-action="toggle" class="primary">'+icon(playing?'pause':cursor===59?'Replay':'play')+(playing?'Pause':cursor===59?'Restart':'Play')+'</button>'+
    key('next','Next order',cursor===59)+key('end','Last order',cursor===59)+
    '<select aria-label="Playback speed" id="speed">'+[0.5,1,2,4].map(n=>'<option value="'+n+'" '+(speed===n?'selected':'')+'>'+n+'×</option>').join('')+'</select></div>'+
    '<button class="jump" data-action="'+(replay?'tie':'inspect')+'">'+icon(replay?'next':'Replay')+(replay?'Next tie':'Inspect replay')+'</button></div>'+
    '<div class="track" aria-label="Select order">'+active.legs[leg].rounds.map((r,i)=>{
      const shown = replay || i<=stepIndex();
      const winner = r.winner===null?'unclaimed':nameOf(r.winner)+' +'+r.gain;
      const label = 'Order '+(i+1)+(shown?' · '+winner:'');
      return '<button data-action="seek" data-n="'+(leg*30+i)+'" class="'+(shown?r.winner===null?'none':r.winner?'b':'a':'')+
        (i===stepIndex()?' selected':'')+'" title="'+label+'" aria-label="'+label+'">'+pad(i+1)+'</button>';
    }).join('')+'</div></section>';
}

function replayBoard(r,o) {
  const w=r.winner;
  const prev = active.legs[1-legIndex()].rounds[stepIndex()];
  const label = w===null?'Unclaimed':nameOf(w)+' +'+r.gain;
  const decision = r.reason==='seat priority'?'Seat 1 wins the tie':r.reason==='lower bid'?'Lowest bid wins':w===null?'No valid bid':'Only valid bid';
  return '<section class="proof panel"><h1>'+icon('Replay',32)+' Replay</h1><div><small>Seed</small>'+active.seed+'</div><div><small>Log hash</small>'+fingerprint+'</div></section>'+
    '<section class="review panel"><div class="reviewtop"><b>Leg '+(legIndex()+1)+' &nbsp; / &nbsp; Order '+pad(o.number)+' of 30</b>'+
    '<span>Size <b>'+o.size+' u</b></span><span>Ceiling <b>'+o.ceiling+'</b></span><span>Cost <b>'+o.size+' × 3 = '+o.cost+'</b></span></div>'+
    '<div class="reviewbody">'+active.players.map((id,p)=>
      '<div class="record '+(p?'b':'a')+'">'+avatar(id,p,p)+'<div><small>Seat '+(legIndex()===p?'1 ★':'2')+'</small><h2>'+nameOf(p)+'</h2></div>'+
      '<div><small>'+r.status[p]+'</small><strong>Bid '+quote(r.bids[p])+'</strong></div>'+
      '<div><small>Capacity</small><b>'+r.before[p]+' → '+r.left[p]+'</b></div><div><small>Score</small><strong>'+r.totals[p]+'</strong></div></div>'
    ).join('')+'<aside class="'+(w===null?'':w?'b':'a')+'"><small>'+decision+'</small><h2>'+label+'</h2><span>'+explanation(r,o)+
    '</span><button data-action="leg" data-n="'+(1-legIndex())+'">Swap seats · '+(prev.winner===null?'Unclaimed':nameOf(prev.winner)+' +'+prev.gain)+' '+icon('right')+'</button></aside></div></section>';
}
function ioButtons() {
  return '<button data-action="export">'+icon('export')+'Export JSON</button><button data-action="import">'+icon('import')+'Import JSON</button>';
}
function duelView(replay) {
  const r=round(),o=active.orders[stepIndex()];
  return (replay?replayBoard(r,o):stage(r,o))+playback(replay)+
    '<footer><span class="rules-line"><b>★ Seat 1 wins ties</b> &nbsp; · &nbsp; 3 pts / unit &nbsp; · &nbsp; 30 orders × 2 legs &nbsp; · &nbsp; Swap seats & reset to 24</span>'+ioButtons()+'</footer>'+
    (replay?'':'<button data-action="nav" data-id="Developer" class="contract">'+icon('Developer')+' Bot API <code>bid({ size, ceiling, capacity, … }) → integer | null</code>'+icon('right',16)+'</button>');
}

function seedSet() {
  return '<label class="pick group-seed"><span>Seeds</span><input id="seeds" value="'+seeds.join(', ')+'" required aria-label="Three different seeds separated by commas"></label>';
}
function leaderboard() {
  const {stats,fixtures}=league;
  return '<div class="title"><h1>'+icon('Leaderboard',36)+' Leaderboard</h1><form id="season">'+seedSet()+
    '<button type="submit" class="primary">Run league</button></form></div>'+
    '<div class="ribbon"><b>Round robin</b><span>'+fixtures.length+' duels</span><span>Both seats</span><span>Win +3</span><span>Draw +1</span><span>Loss 0</span></div>'+
    '<section class="panel"><table class="rank"><thead><tr><th>#</th><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>Avg score</th><th>Points ↓</th><th>Duels</th></tr></thead><tbody>'+
    stats.map((r,i)=>'<tr class="'+(i===0?'first':'')+'"><td>'+pad(i+1)+'</td><td><div class="roster">'+avatar(r.id)+
      '<div>'+titleOf(r.id)+'<small>'+strategy(r.id)+'</small></div></div></td><td>'+(r.wins+r.draws+r.losses)+'</td>'+
      '<td class="a">'+r.wins+'</td><td>'+r.draws+'</td><td class="b">'+r.losses+'</td><td>'+r.average.toFixed(2)+'</td>'+
      '<td><strong>'+r.points+'</strong></td><td><button data-action="matches" data-id="'+r.id+'" aria-label="Show '+titleOf(r.id)+' duels">'+icon('right')+'</button></td></tr>'
    ).join('')+'</tbody></table></section>'+
    '<p class="sub">One duel combines both seat orders. Average score breaks league ties, then roster order.</p>'+
    '<section id="fixtures"><div class="title"><h2>'+(focusBot?titleOf(focusBot)+' · ':'')+'Match log</h2>'+
    (focusBot?'<button data-action="matches">All bots</button>':'')+'</div><div class="matches">'+fixtures.map((d,i)=>{
      if(focusBot&&!d.players.includes(focusBot))return '';
      return '<button data-action="fixture" data-n="'+i+'"><small>#'+d.seed+'</small><span class="a">'+titleOf(d.players[0])+
        '</span><b>'+d.totals.join(' – ')+'</b><span class="b">'+titleOf(d.players[1])+'</span>'+icon('Replay')+'</button>';
    }).join('')+'</div></section>';
}
function resultCell(r,v,opp) {
  if(r.winner===null)return 'Unclaimed';
  return (r.winner===0?v:titleOf(opp))+' +'+r.gain;
}
function comparison() {
  const c=comparisonData;
  const count=c.changes.filter(d=>d.flip).length;
  const visible=c.changes.filter(d=>(trialFilter===-1||trialFilter===d.trial)&&(!flipsOnly||d.flip));
  const totalPages=Math.max(1,Math.ceil(visible.length/6));
  const end=Math.min(6*(diffPage+1), visible.length);
  return '<div class="title comparetitle"><h1>'+icon('Compare',34)+' Version comparison</h1><span class="sub">Same 3 opponents &nbsp; · &nbsp; 3 seeds &nbsp; · &nbsp; both seats</span></div>'+
    '<form class="setup compareform" id="versions">'+pick('X','x',versionX,versionY,'a')+pick('Y','y',versionY,versionX,'b')+seedSet()+
    '<button type="submit" class="primary">Compare '+icon('right')+'</button></form>'+
    '<div class="summary">'+[0,1].map(v=>'<div class="panel '+(v?'b':'a')+'">'+avatar(v?versionY:versionX,v,v)+
      '<div><small>'+(v?'Y · ':'X · ')+c.wins[v]+' wins / 9</small><b>'+c.scores[v]+' pts</b></div></div>').join('')+
    '<div class="panel '+tone(c.delta)+'"><div><small>Score Δ (Y − X)</small><b>'+sign(c.delta)+'</b></div></div>'+
    '<div class="panel"><div><small>Changed orders</small><b>'+c.changes.length+' <em>/ 540</em></b></div></div></div>'+
    '<div class="split"><section class="panel"><h3>Duels <small>Filter by row</small></h3>'+
    '<table class="trials"><thead><tr><th>Opponent</th><th>Seed</th><th>X</th><th>Y</th><th>Δ</th></tr></thead><tbody>'+
    c.trials.map((t,i)=>'<tr class="'+(trialFilter===i?'highlight':'')+'" data-action="trial" data-n="'+i+'"><td><button data-action="trial" data-n="'+i+'">'+titleOf(t.opponent)+'</button></td><td>'+t.seed+'</td>'+
      t.logs.map((d,v)=>'<td class="'+(v?'b':'a')+'" title="Score vs opponent">'+d.totals.join(':')+'</td>').join('')+
      '<td class="'+tone(t.delta)+'">'+sign(t.delta)+'</td></tr>').join('')+'</tbody></table></section>'+
    '<section class="panel"><h3>Changed orders <button data-action="trial" data-n="-1" '+(trialFilter<0?'hidden':'')+'>All duels</button>'+
    '<button data-action="flips" class="'+(flipsOnly?'chosen':'')+'">'+(flipsOnly?'Show all':count+' winner changes')+'</button></h3>'+
    '<table class="diff"><thead><tr><th>Seed · Rival</th><th>Leg / #</th><th>X result</th><th>Y result</th><th>Replay</th></tr></thead><tbody>'+
    (visible.slice(diffPage*6,end).map(d=>{
      const t=c.trials[d.trial];
      return '<tr><td>'+t.seed+' · '+titleOf(t.opponent)+'</td><td>L'+(d.leg+1)+' / '+pad(d.order)+'</td><td class="a">'+resultCell(d.before,'X',t.opponent)+
        '</td><td class="b">'+resultCell(d.after,'Y',t.opponent)+'</td><td>'+[0,1].map(v=>
          '<button class="'+(v?'b':'a')+'" data-action="diff" data-trial="'+d.trial+'" data-n="'+(30*d.leg+d.order-1)+'" data-v="'+v+'" title="Replay this order">'+(v?'Y':'X')+'</button>'
        ).join('')+'</td></tr>';
    }).join('')||'<tr><td colspan="5">No changed results in this selection.</td></tr>')+
    '</tbody></table><div class="pager"><span>'+(visible.length?diffPage*6+1:0)+'–'+end+' of '+visible.length+'</span>'+
    '<button data-action="page" data-n="-1" '+(!diffPage?'disabled':'')+'>Previous</button><button data-action="page" data-n="1" '+(diffPage+1>=totalPages?'disabled':'')+'>Next</button></div></section></div>'+
    '<p class="sub">Changes include a different winner, an unclaimed order or a different profit. X and Y open the exact order in Replay.</p>';
}
function developer() {
  return '<div class="title"><h1>'+icon('Developer',36)+' Developer</h1><span class="sub">JavaScript &nbsp; / &nbsp; BotArena v1</span></div>'+
    '<section class="panel dev"><h2>Full duel log</h2><p>'+nameOf(0)+' vs '+nameOf(1)+' &nbsp; · &nbsp; Seed '+active.seed+' &nbsp; · &nbsp; Hash '+fingerprint+'</p>'+
    '<div class="row">'+ioButtons()+'</div><p class="sub">Includes both legs, all bids, capacity, scores and decisions. Import checks every field against a fresh run with the installed bots, then opens Replay.</p></section>'+
    '<section class="panel dev"><h2>Write a bot</h2><p>In <code>game/bots.js</code>, register your function before the roster is frozen. Reload this page to enter it in every screen.</p>'+
    '<pre>function courier({ size, cost, ceiling, capacity }) {\n  if (size > capacity || cost >= ceiling) return null;\n  return cost + 1;\n}\nregisterBot(\'courier\', \'Courier\', \'Low price\', courier);</pre>'+
    '<p>Return one integer above cost and at most the ceiling. Return <code>null</code> to pass. Submit a pure function. Use the supplied <code>roll</code> instead of a clock or system randomness.</p>'+
    '<p class="sub">Each frozen input holds <code>number</code> (1–30), <code>size</code>, <code>ceiling</code>, <code>cost</code>, your own <code>capacity</code>, <code>remaining</code> including this order, and a seeded <code>roll</code> in [0, 1). No rival bid or future order is exposed.</p>'+
    '<p>For version tests, give each revision a unique ID and name. Select them as X and Y in Compare.</p></section>';
}
