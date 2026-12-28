const canvas = document.querySelector('canvas');
const pen = canvas.getContext('2d', { alpha: false });
const cat = document.querySelector('img');
const ink = '#090725', ice = '#45ffff', pink = '#ff2456', gold = '#ffe832';
const tau = 2 * Math.PI;

function path(shape, fill, stroke, weight = 1) {
  const p = typeof shape === 'string' ? new Path2D(shape) : shape;
  if (stroke) {
    pen.strokeStyle = stroke;
    pen.lineWidth = weight;
    pen.stroke(p);
  }
  if (fill) { pen.fillStyle = fill; pen.fill(p); }
}

function rect(x, y, w, h, color) {
  pen.fillStyle = color;
  pen.fillRect(x, y, w, h);
}

function disc(x, y, r, fill, stroke, weight) {
  const circle = new Path2D();
  circle.arc(x, y, r, 0, tau);
  path(circle, fill, stroke, weight);
}

function gradient(y, height, ...colors) {
  const wash = pen.createLinearGradient(0, y, 0, y + height);
  colors.forEach((color, i) => wash.addColorStop(i / (colors.length - 1), color));
  return wash;
}

function glow(x, y, r, color) {
  const wash = pen.createRadialGradient(x, y, 0, x, y, r);
  wash.addColorStop(0, color);
  wash.addColorStop(1, color.slice(0, 7) + '00');
  rect(x - r, y - r, 2*r, 2*r, wash);
}

function spark(x, y, size, color) {
  pen.save();
  pen.translate(x, y);
  pen.scale(size, size);
  path('M0 -1 Q.08 -.13 .7 0 Q.08 .13 0 1 Q-.08 .13 -.7 0 Q-.08 -.13 0 -1', color);
  pen.restore();
}

// Paint the skyline once, then scroll two copies seamlessly behind the run.
function nightCity() {
  const layer = document.createElement('canvas');
  layer.width = 1280; layer.height = 800;
  let seed = 703;
  const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  rect(0, 0, 1280, 800, gradient(0, 800, '#070729', '#221066', '#870d94', '#220348'));
  for (let i = 0; i < 210; i++) {
    const x = 1280 * roll(), y = 520 * roll();
    if (i < 14) spark(x, y, 4 + roll() * 9, '#77fdff');
    else disc(x, y, roll() * 1.8 + .5, '#c7c1ffb0');
  }
  for (let row = 0; row < 3; row++) {
    for (let x = 0; x < 1280;) {
      const w = 32 + Math.floor(roll() * 77);
      const y = 335 + row * 96 + Math.floor(roll() * 280);
      const shadow = ['#3b167b', '#1d1256', '#0b0b32'][row];
      const light = ['#b324d6', '#276cfd', '#0ee4ff', '#ee1286'][Math.floor(roll()*4)];
      rect(x, y, w, 800-y, shadow);
      rect(x + w/3, y-18, w/2, 18, shadow);
      rect(x + 3, y, 3, 800-y, light+'80');
      rect(x, y, w, 2, light);
      if (roll() > .62) {
        rect(x+w/2, y-82, 3, 68, shadow);
        disc(x+w/2, y-82, 3, '#ff5aaf');
        glow(x+w/2, y-82, 18, '#ff19a6bb');
      }
      for (let j = y+12; j < 800; j += 16) {
        for (let i = 12; i < w - 12; i += 13) {
          if (roll() > .52) rect(x+i, j, 7, 5, light+'83');
        }
      }
      x += w+4;
    }
  }
  layer.getContext('2d').drawImage(canvas, 0, 0);
  return layer;
}

const skyline = nightCity();

function solarFlare(x, y, radius) {
  glow(x, y, radius * 1.65, '#ff008fe0');
  disc(x, y, radius, gradient(y-radius, 2*radius, '#fff6a0', '#ff8c41', '#ff157d', '#8b08bc'));
  disc(x, y, radius + 17, null, '#ffc3bf9c', 3);
  disc(x, y, radius + 43, null, '#f768d387', 2);
  pen.save();
  pen.translate(x, y);
  for (let i = 0; i < 84; i++) {
    pen.rotate(tau/84);
    rect(radius+30, 0, i%7 ? 8 : 31, i%7 ? 2 : 4, '#ffcdffaa');
  }
  const face = new Path2D();
  face.arc(0, 0, radius, 0, tau);
  pen.clip(face);
  for (let i = 0; i < 11; i++) rect(-radius, (i-2)*radius/8, radius*2, 2+i*1.8, '#801464');
  pen.restore();
}

function posterBackground(t, showRails = false) {
  pen.drawImage(skyline, 0, 0);
  if (showRails) solarFlare(880, 253, 211);
  else solarFlare(928, 358, 269);
  const shade = pen.createLinearGradient(0, 0, 830, 0);
  shade.addColorStop(0, '#0a0633dc');
  shade.addColorStop(.58, '#0a0633c0');
  shade.addColorStop(1, '#0a063300');
  rect(0, 0, 1280, 800, shade);
  pen.save();
  pen.translate(915, 484);
  pen.rotate(-.26);
  for (let i=0; i<49; i++) {
    const y = i*21-478, x = (i*233 + t*360)%1850-1250;
    const w = 37 + (i*263)%400;
    path('M'+x+' '+y+'l'+w+' -5 -54 '+(i%5+3)+'Z', ['#cd268483','#8a68fe7e','#02eaff7a'][i%3]);
  }
  pen.restore();
  if (showRails) return;
  path('M375 795L663 676 569 665 719 599 607 615 905 475 1254 518 913 651 973 656 616 806Z', '#5916c7');
  path('M393 808L820 624 617 658 942 506 1280 522 923 626 1016 616 415 825Z', '#0ceaff');
  path('M556 779L903 622 775 644 1025 562 1237 553 929 608 1002 606Z', '#f6ffff');
  path('M700 817L1283 606 1283 643Z M940 801L1200 682 1144 717 1280 666 1280 738Z', '#ff235f');
  path('M790 794L1280 624 1280 631Z M1139 779L1270 738 1280 743Z', '#ffb3c1');
  path('M1240 -8L1158 122 1211 110 1144 227 1250 84 1191 96 1280 -5Z M671 40L598 139 645 127 616 199 688 95 645 101Z', '#fffcc1', '#ff52a2', 7);
  for (const [x,y,r] of [[677,284,32],[1201,331,20],[744,130,16],[1152,664,26],[696,524,32],[101,86,14],[835,683,18]]) {
    spark(x, y, r * (.93 + .14*Math.sin(t*5+x)), '#fffdd6');
  }
}
