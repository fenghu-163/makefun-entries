function label(text, x, y, size, color = 'white', align = 'left', italic = false) {
  pen.font = (italic ? 'italic ' : '') + '900 '+size+'px "Arial Black",Arial,sans-serif';
  pen.textAlign = align;
  pen.textBaseline = 'middle';
  pen.fillStyle = color;
  pen.fillText(text, x, y);
}

// Slab lettering with cut corners, reverse counters and a stepped shadow.
const volt = new Path2D(
  'M0 0H52L70 104 91 0H137L98 149H35Z '+
  'M173 0H262L284 22V126L260 149H162L140 126V31Z M189 40V108H235V40Z '+
  'M298 0H347V106H406L393 149H298Z M360 0H530L516 44H465V149H415V44H360Z');
const paw = new Path2D(
  'M0 0H137L162 23V88L138 112H58V176H0Z M58 42V70H106V42Z '+
  'M207 0H286L333 176H280L271 143H218L208 176H146Z M233 101H261L247 43Z '+
  'M309 0H367L386 105 411 0H454L473 105 497 0H554L503 176H442L428 101 407 176H347Z');

function wordmark(shape, height, top, bottom) {
  pen.save();
  pen.lineJoin = 'miter';
  pen.miterLimit = 3;
  pen.translate(0, 18);
  path(shape, ink, ink, 25);
  pen.translate(0, -7);
  path(shape, '#ca1261', '#ff2e72', 11);
  pen.translate(0, -11);
  path(shape, ink, ink, 14);
  path(shape, gradient(0, height, top, bottom), '#fffce0', 4);
  pen.clip(shape);
  rect(0, height*.67, 560, height*.33, '#17165f15');
  rect(0, 2, 555, 5, '#ffffff9a');
  rect(0, height-14, 555, 5, '#fff8df70');
  pen.restore();
}

function drawLogo() {
  pen.save();
  pen.translate(113, 161);
  pen.rotate(-.068);
  pen.transform(.99, 0, -.19, 1, 0, 0);
  wordmark(volt, 149, '#ffffff', '#7bffff');
  pen.translate(0, 162);
  wordmark(paw, 176, '#ffff88', '#ff9d05');
  pen.restore();
  spark(243, 155, 22, '#fff');
  spark(526, 440, 17, '#fff');
}

function promptBar(x, y, action) {
  pen.save();
  pen.translate(x, y);
  pen.transform(1, 0, -.12, 1, 0, 0);
  path('M0 12L12 0H512V70L500 82H0Z', ice, ink, 13);
  rect(12, 11, 166, 60, ink);
  label('SPACE', 95, 44, 36, '#fff', 'center');
  label(action, 320, 44, 36, ink, 'center');
  path('M458 21L477 41 458 61H473L492 41 473 21Z', ink);
  pen.restore();
}

function drawBolt(x, y, scale = 1) {
  pen.save();
  pen.translate(x, y); pen.scale(scale, scale);
  glow(0, 0, 95, '#ffbe00a0');
  disc(0, 0, 47, '#512562', gold, 5);
  path('M-5 -53H36L9 -10H34L-28 56 -14 12H-40Z', gradient(-50, 103, '#fffca1', gold, '#ff9902'), '#fff7bf', 5);
  spark(36, -31, 16, '#fff');
  pen.restore();
}

function drawMine(x, y, scale = 1, angle = 0) {
  pen.save();
  pen.translate(x, y); pen.scale(scale, scale);
  glow(0, 0, 118, '#ff003cac');
  pen.save();
  pen.rotate(angle);
  for (let i=0; i<8; i++) {
    path('M-18 -43L0 -79 18 -43Z', pink, '#ff98a5', 4);
    pen.rotate(tau/8);
  }
  pen.restore();
  disc(0, 0, 53, '#83052f', '#ff2442', 10);
  disc(0, 0, 44, '#310627', '#ffa7b5', 3);
  path('M-28 7V-8 Q-28 -31 0 -31 Q28 -31 28 -8V7L19 13V27H-19V13Z', '#fff');
  path('M-23 -13L-4 -4Q-23 8 -23 -13 M23 -13L4 -4Q23 8 23 -13 M-4 12L0 5 4 12Z', '#620729');
  rect(-8, 20, 5, 9, '#63062a'); rect(3, 20, 5, 9, '#63062a');
  pen.restore();
}

function titleScreen(t) {
  posterBackground(t);
  pen.drawImage(cat, 572, 40 + Math.sin(t*2.4)*7, 707, 677);
  pen.save();
  pen.translate(117, 93); pen.rotate(-.068);
  label('60-SECOND  /  RAIL SPRINT', 17, 0, 30, ice, 'left', true);
  pen.restore();
  drawLogo();
  promptBar(73, 548, 'START RUN');
  drawBolt(81, 699, .51);
  label('CATCH', 117, 701, 27, gold);
  drawMine(276, 699, .47);
  label('DODGE', 318, 701, 27, '#ff788c');
  path('M467 668L447 691H460V709H447L467 732 487 709H474V691H487Z', ice);
  label('FLIP', 501, 701, 27, ice);
}

function rail(y, drift, color) {
  rect(0, y+77, 1280, 32, '#070925');
  rect(0, y+65, 1280, 24, color+'35');
  rect(0, y+72, 1280, 8, color);
  rect(0, y+72, 1280, 3, 'white');
  rect(0, y+105, 1280, 3, color+'a0');
  pen.save();
  pen.translate(-(drift%100), y);
  for (let x=0; x<1380; x+=100) {
    path('M0 86H48L31 100H-17Z', color+'a0');
    pen.translate(100, 0);
  }
  pen.restore();
}

function hud(run) {
  rect(0, 0, 1280, 133, '#080724');
  rect(0, 129, 1280, 5, '#282163');
  rect(0, 129, 1280*(1-run.time/finish), 5, ice);
  label('SCORE', 43, 33, 25, ice);
  label(String(run.score).padStart(6, '0'), 39, 84, 65, 'white', 'left', true);
  label('TIME', 430, 33, 25, ice, 'center');
  const seconds = Math.ceil((finish-run.time)/60);
  label(seconds === 60 ? '1:00' : '0:' + String(seconds).padStart(2,'0'), 430, 84, 61,
    run.time > finish-600 ? '#ff5778' : 'white', 'center');
  label('SPEED', 683, 33, 25, ice, 'center');
  label('LV '+run.level, 683, 84, 60, gold, 'center', true);
  label('CHAIN', 899, 33, 25, ice, 'center');
  label('×'+run.multiplier, 899, 84, 63, gold, 'center', true);
  for (let i=0; i<3; i++) {
    pen.save();
    pen.translate(1056+76*i, 66);
    path('M0 -17Q18 -40 30 -18Q41 0 0 32Q-41 0 -30 -18Q-18 -40 0 -17', i<run.hearts ? pink : '#321436', '#ff8294', 4);
    pen.restore();
  }
}

function liveSprint(run) {
  const drift = distance(run.time);
  const offset = drift * .1 % 1280;
  pen.drawImage(skyline, -offset, 0);
  pen.drawImage(skyline, 1280-offset, 0);
  solarFlare(940, 422, 167);
  rect(0, 128, 1280, 672, '#0a0834a8');
  const lanes = [290, 570];
  for (const y of lanes) rail(y, drift, ice);
  for (let j = run.next; j < run.gates.length; j++) {
    const gate = run.gates[j];
    const x = playerX + gate.distance - drift;
    if (x > 1390) break;
    drawBolt(x, lanes[gate.rail] + 4*Math.sin(run.time*.12));
    drawMine(x, lanes[1-gate.rail], 1, run.time*.019);
  }
  const y = 290 + 280*run.lane, since = run.time-run.lastFlip;
  const origin = lanes[1-run.rail];
  const tail = origin + (lanes[run.rail]-origin)*Math.max(0, Math.min(1, (since-12)/10));
  path('M-40 '+(tail-15)+'C100 '+tail+' 108 '+(y-16)+' 225 '+(y-30)+'L220 '+(y+38)+' Q139 '+(y+18)+' -40 '+(tail+24), ice);
  path('M0 '+tail+'Q90 '+tail+' 201 '+y+'L190 '+(y+23)+'Z', '#fff');
  glow(playerX, y, 134, '#00faffb0');
  pen.save();
  pen.translate(playerX, y);
  pen.rotate((run.rail-.5)*Math.sin(Math.min(since/10,1)*Math.PI)*.94);
  pen.drawImage(cat, -104, -103, 198, 190);
  pen.restore();
  const age = run.time - (run.gates[run.next-1]?.at ?? -100);
  if (age < 25) {
    const hit = run.time - run.lastHit === age;
    const perfect = run.time - run.lastPerfect === age;
    const color = hit ? '#ff5578' : perfect ? ice : gold;
    const py = lanes[run.gates[run.next-1].rail ^ Number(hit)];
    pen.save();
    pen.globalAlpha = 1-(age/25)**2;
    for (let k = 0; k < 11; k++) {
      const a = k*tau/11, r = age*4+65;
      spark(playerX+Math.cos(a)*r, py+Math.sin(a)*r, 12, color);
    }
    if (hit || perfect) label(hit ? 'HIT!' : 'PERFECT!', playerX, py-95-age, 36, color, 'center', true);
    pen.restore();
  }
  hud(run);
  rect(0, 706, 1280, 94, '#080724ee');
  label('SPACE  /  FLIP', 45, 756, 34, ice, 'left', true);
  label('FLIP LATE FOR PERFECT', 1235, 756, 31, 'white', 'right', true);
}

function gameOver(run, best, t) {
  posterBackground(t);
  pen.drawImage(cat, 662, 105 + 7*Math.sin(t*2.4), 585, 560);
  path('M0 0H795L653 800H0Z', '#090829dd');
  label('GAME OVER', 64, 121, 95, 'white', 'left', true);
  label(run.hearts ? '60s CLEAR!' : (run.time/60).toFixed(1)+'s  /  60s', 72, 218, 50, ice, 'left', true);
  label('SCORE', 76, 306, 30, '#fff');
  label(String(run.score).padStart(6, '0'), 65, 392, 129, gold, 'left', true);
  label('BEST  '+String(best).padStart(6, '0'), 75, 500, 46, ice);
  label(run.perfects+' PERFECT    /    '+run.longest+' STREAK', 76, 569, 31);
  promptBar(83, 642, 'RETRY');
}
