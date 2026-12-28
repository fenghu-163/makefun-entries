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
  pen.translate(105, 170);
  pen.scale(.94, .94);
  pen.rotate(-.068);
  pen.transform(.99, 0, -.19, 1, 0, 0);
  wordmark(volt, 149, '#ffffff', '#7bffff');
  pen.translate(0, 162);
  wordmark(paw, 176, '#ffff88', '#ff9d05');
  pen.restore();
  spark(227, 164, 22, '#fff');
  spark(493, 432, 17, '#fff');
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

function catchBolt(x, y, scale, t) {
  pen.save();
  pen.translate(x, y);
  pen.scale(scale, scale);
  for (let i = 0; i < 12; i++) {
    pen.rotate(tau/12);
    const reach = (i%2 ? 74 : 61) + 5*Math.sin(t*7+i);
    path('M-6 -46L0 -'+reach+' 6 -46Z', i%2 ? gold : '#fff');
  }
  drawBolt(0, 0);
  spark(-43, 18, 18, 'white');
  pen.restore();
}

function titleRail(y, t) {
  pen.save();
  pen.transform(1, -.074, 0, 1, 0, y);
  rail(-76, t*260, ice);
  pen.restore();
}

function titleScreen(t) {
  posterBackground(t, true);
  titleRail(546, t);
  const shade = pen.createLinearGradient(0, 0, 655, 0);
  shade.addColorStop(0, '#09062d');
  shade.addColorStop(.75, '#09062df7');
  shade.addColorStop(1, '#09062d00');
  rect(0, 350, 655, 450, shade);
  titleRail(782, t);
  drawMine(1138, 608, 1.22, t*.65);

  // A rising arc from the lower rail to the pickup on the upper rail.
  path('M-10 730C830 718 489 386 914 361L862 460C749 427 875 749 -10 740', '#7226f5', ink, 14);
  path('M-10 730C825 726 518 402 887 384L858 443C750 427 803 739 -10 740', ice);
  path('M100 730C798 722 566 415 871 397L853 421C721 411 785 732 100 730', '#fff');
  path('M484 717L664 619Q585 692 484 717', ice);
  path('M610 548L732 514 698 636 671 575Z', '#7d42fa', ink, 13);
  path('M631 550L718 529 695 611 675 572Z', 'white');
  spark(506, 677, 24, 'white');
  spark(272, 727, 14, 'white');
  spark(99, 84, 16, '#fffcc1');
  pen.save();
  pen.translate(873, 262 + Math.sin(t*2.4)*5);
  pen.rotate(-.055);
  pen.drawImage(cat, -276, -253, 529, 506);
  pen.restore();
  catchBolt(1138, 358, 1.56, t);
  pen.save();
  pen.translate(1160, 104);
  pen.rotate(-.105);
  label('CATCH', 0, 2, 42, gold, 'center', true);
  path('M-23 35L0 53 23 35V56L0 74 -23 56Z', gold);
  pen.restore();
  pen.save();
  pen.translate(869, 615);
  pen.rotate(-.105);
  glow(0, 0, 169, '#08041cff');
  label('DODGE', -11, 2, 44, '#ff8095', 'center', true);
  path('M103 -24H125L145 0 125 24H103L123 0Z', '#ff4568');
  pen.restore();
  pen.save();
  pen.translate(117, 93); pen.rotate(-.068);
  label('60-SECOND  /  RAIL SPRINT', 17, 0, 30, ice, 'left', true);
  pen.restore();
  drawLogo();
  pen.save();
  pen.scale(.94, 1);
  promptBar(72, 524, 'START RUN');
  pen.restore();
  path('M84 627L62 651H77V671H62L84 695 106 671H91V651H106Z', ice);
  label('TAP TO FLIP', 120, 664, 36, 'white', 'left', true);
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

function victoryCat(t) {
  for (let i=0; i<38; i++) {
    pen.save();
    pen.translate(700 + (i*179)%608, (i*293 + t*94)%840-20);
    pen.rotate(t*2 + i*3);
    rect(-6, -14, 12, 28, [pink, ice, gold][i%3]);
    pen.restore();
  }
  pen.save();
  pen.translate(657, 129 + 7*Math.sin(t*2.4));
  pen.scale(.84, .84);
  pen.drawImage(cat, 0, 0);
  // The visor lights curve into a grin.
  pen.save();
  pen.translate(376, 255);
  pen.rotate(-.105);
  pen.translate(-376, -255);
  path('M242 214L364 269Q326 339 270 302Q226 268 242 214 M554 205Q578 255 539 297Q493 336 447 272Z', '#071029');
  path('M247 283Q287 161 353 283Q288 229 247 283 M454 283Q504 161 557 283Q502 229 454 283',
    gradient(222, 58, 'white', ice, '#00bbed'));
  spark(259, 247, 15, 'white');
  spark(543, 247, 15, 'white');
  pen.restore();
  pen.save();
  pen.translate(349, 96);
  pen.rotate(-.09);
  const crown = new Path2D('M-81 0L-128 -111 -51 -66 0 -139 53 -66 128 -111 81 0Z');
  path(crown, gradient(-127, 120, '#fffabe', gold, '#ff9412'), ink, 16);
  path(crown, null, '#fffdd9', 5);
  path('M0 -95L25 -61 0 -29 -25 -61Z', pink, ink, 7);
  rect(-94, -20, 188, 32, ink);
  rect(-88, -15, 176, 21, gold);
  spark(106, -99, 28, 'white');
  pen.restore();
  catchBolt(507, 532, 1.32, t);
  pen.restore();
}

function gameOver(run, best, t) {
  posterBackground(t);
  const clear = run.time >= finish && run.hearts > 0;
  if (clear) victoryCat(t);
  else pen.drawImage(cat, 662, 105 + 7*Math.sin(t*2.4), 585, 560);
  path('M0 0H795L653 800H0Z', '#090829dd');
  if (clear) {
    label('60s CLEAR', 58, 146, 108, pink, 'left', true);
    label('60s CLEAR', 58, 137, 108, gradient(88, 89, 'white', ice), 'left', true);
    for (let i = 0; i < 25; i++) rect(76 + i*24, 205 + i%2*24, 24, 24, ice);
    spark(226, 93, 24, 'white');
  } else {
    label('GAME OVER', 64, 121, 95, 'white', 'left', true);
    label((run.time/60).toFixed(1)+'s  /  60s', 72, 218, 50, ice, 'left', true);
  }
  label('FINAL SCORE', 76, 306, 34, '#fff');
  label(String(run.score).padStart(6, '0'), 65, 392, 129, gold, 'left', true);
  label('BEST  '+String(best).padStart(6, '0'), 75, 500, 46, ice);
  label(run.perfects+' PERFECT   /   '+run.longest+' STREAK', 76, 573, 36);
  promptBar(83, 642, 'RETRY');
}
