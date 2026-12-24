'use strict';

// Hand-drawn on a small integer grid. All scenery is independent of game randomness.
function pixelTools(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const box = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function line(x, y, x2, y2, color, size = 1) {
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1);
    for (let i = 0; i <= n; i++) box(x + (x2 - x) * i / n, y + (y2 - y) * i / n, size, size, color);
  }
  return { ctx, box, line };
}

const palettes = [
  ['#adfffc', '#35e8ed', '#0fadc6', '#13638f', '#183554'],
  ['#ffe1bb', '#ff795b', '#eb4651', '#a12d51', '#56224b'],
  ['#fff6ad', '#ffcf54', '#ef9026', '#b55b4e', '#502d54'],
  ['#fddfff', '#ce9afa', '#996af5', '#6448ac', '#382962'],
  ['#e3ffd3', '#a2ed5e', '#54bb65', '#308075', '#194454']
];

function paintBot(canvas, variant, color, mirror) {
  const { ctx, box, line } = pixelTools(canvas);
  ctx.clearRect(0, 0, 48, 48);
  ctx.save();
  if (mirror) { ctx.translate(48, 0); ctx.scale(-1, 1); }
  const [hi, mid, low, dark, shade] = palettes[color];
  const ink = '#0b1028', steel = '#3d4a74', light = '#8991ac', gold = '#ffcc52';
  function bevel(x, y, w, h, fill, top, side, r = 2) {
    box(x + r, y, w - r * 2, h, ink);
    box(x, y + r, w, h - r * 2, ink);
    box(x + 1, y + 1, w - 2, h - 2, ink);
    box(x + 2, y + 2, w - 4, h - 4, fill);
    box(x + 3, y + 2, w - 6, 1, top);
    box(x + 2, y + 3, 1, h - 7, top);
    box(x + 2, y + h - 5, w - 4, 3, side);
    box(x + w - 4, y + 3, 2, h - 6, side);
  }
  // Feet, pistons, backpack, far arm.
  for (const x of [11, 26]) {
    box(x + 2, 34, 8, 10, ink); box(x + 4, 36, 5, 6, steel);
    box(x + 6, 38, 3, 2, light);
    bevel(x, 39, 14, 8, low, hi, dark);
    box(x + 2, 45, 11, 1, shade);
    box(x + 9, 42, 2, 1, hi);
  }
  bevel(4, 19, 10, 15, dark, mid, shade);
  box(6, 23, 3, 1, gold); box(6, 26, 3, 1, gold);
  bevel(32, 24, 10, 13, low, hi, dark);
  bevel(35, 31, 10, 10, steel, light, shade);
  box(40, 35, 5, 2, ink);
  // Armored torso with hazard stripe and core.
  bevel(12, 21, 24, 18, mid, hi, dark);
  box(20, 29, 13, 7, ink); box(22, 30, 9, 5, shade);
  box(24, 31, 5, 3, gold); box(25, 31, 3, 2, '#fff4bc');
  bevel(6, 24, 13, 13, low, hi, dark);
  box(9, 28, 6, 2, mid);
  bevel(7, 33, 13, 9, steel, light, shade);
  box(14, 36, 2, 4, ink); box(17, 36, 1, 4, ink);
  if (variant === 0 || variant === 2) {
    box(14, 3, 2, 9, ink); box(13, 2, 4, 4, ink);
    box(14, 2, 2, 3, gold); box(14, 2, 1, 1, '#fff');
  } else if (variant === 3) {
    for (const x of [12, 28]) {
      line(x + 2, 12, x - 3, 3, ink, 4);
      line(x + 2, 12, x - 2, 4, mid, 2);
    }
  } else {
    bevel(16, 3, 14, 9, gold, '#fff4bf', dark);
  }
  // Helmet, ear hinge and inset screen.
  bevel(10, 7, 30, 21, mid, hi, low, 4);
  box(15, 9, 14, 1, hi);
  box(11, 14, 3, 8, dark);
  bevel(7, 14, 10, 11, dark, mid, shade);
  box(11, 18, 3, 3, low); box(12, 19, 2, 1, hi);
  bevel(17, 12, 24, 14, ink, shade, ink, 3);
  box(20, 15, 18, 1, '#283254');
  if (variant === 1 || variant === 4) {
    box(25, 16, 9, 6, mid); box(27, 15, 5, 8, mid); box(28, 17, 4, 4, hi);
  } else {
    for (const x of [24, 34]) {
      box(x, 17, 3, 5, mid); box(x + 1, 17, 2, 4, hi);
    }
    if (variant === 3) {
      line(22, 15, 28, 18, ink, 2); line(33, 18, 38, 15, ink, 2);
    }
  }
  box(19, 25, 12, 1, dark); box(32, 25, 3, 1, hi);
  if (variant === 0) {
    line(12, 12, 4, 7, ink, 3); line(12, 12, 5, 8, gold);
  }
  if (variant === 4) {
    box(20, 8, 4, 4, gold); box(26, 8, 4, 4, gold);
  }
  ctx.restore();
}

function paintPort(canvas) {
  const { ctx, box, line } = pixelTools(canvas);
  const random = randomStream(582);
  const rnd = n => Math.floor(random() * n);
  const sky = ctx.createLinearGradient(0, 0, 0, 82);
  ['#202060', '#5546ac', '#ae65c8', '#fe8c94', '#ffcc83'].forEach((c, i) => sky.addColorStop(i / 4, c));
  box(0, 0, 400, 118, sky);
  for (let i = 0; i < 90; i++) {
    const x = rnd(400), y = rnd(37);
    box(x, y, 1, 1, '#d9cdff99');
    if (i % 11 === 0) { box(x - 1, y, 3, 1, '#e1baff'); box(x, y - 1, 1, 3, '#fff4ff'); }
  }
  for (let i = 0; i < 32; i++) {
    const x = rnd(400), y = 20 + rnd(44), w = 10 + rnd(36);
    const color = y > 40 ? '#ffa7a188' : '#c980d577';
    box(x, y, w, 1, color); box(x + 4, y - 2, Math.floor(w / 2), 2, color);
    box(x + w, y + 2, 6, 1, color);
  }
  for (let i = -27; i <= 27; i++) {
    const w = Math.round(Math.sqrt(27 * 27 - i * i));
    if (i < -3 || i % 5 !== 0) box(200 - w, 66 + i, 2 * w, 1, i < -6 ? '#fff9bb' : '#ffda7c');
  }
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 0; x < 400;) {
      const w = 4 + rnd(9), d = Math.abs(x - 200);
      const y = 77 - Math.min(32, Math.floor(d / 3)) * (0.25 + random() * 0.7) + layer * 6;
      const color = layer ? '#343265' : '#9d568f';
      box(x, y, w, 50, color);
      box(x + 1, y - 2, 3, 3, color);
      if (rnd(3) === 0) { box(x + 2, y - 7, 1, 7, color); box(x + 2, y - 7, 1, 1, '#ffae87'); }
      for (let j = 2; j < w; j += 3) for (let a = 2; a < 19; a += 4) {
        if (rnd(2)) box(x + j, y + a, 1, 2, layer ? '#897dda' : '#ffaf86');
      }
      x += w + rnd(2);
    }
  }
  box(0, 79, 400, 15, '#5552a2');
  for (let i = 0; i < 170; i++) {
    const x = 85 + rnd(226);
    box(x, 79 + rnd(15), 1 + rnd(9), 1, Math.abs(x - 197) < 21 ? '#ff9f9a' : '#8c76ca');
  }
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) { ctx.translate(400, 0); ctx.scale(-1, 1); }
    const navy = '#282458';
    // Lattice cranes with suspended hooks.
    box(92, 14, 5, 80, navy);
    box(79, 23, 61, 3, navy); box(81, 20, 8, 9, navy);
    line(95, 11, 135, 23, navy); line(79, 23, 95, 11, navy);
    line(94, 24, 81, 75, navy, 3); line(94, 24, 111, 76, navy, 3);
    box(118, 25, 1, 17, navy); box(117, 42, 3, 3, navy);
    box(92, 10, 4, 4, navy); box(93, 9, 2, 2, '#ff996a');
    box(91, 24, 9, 6, navy); box(96, 25, 3, 2, '#ffbe84');
    for (let i = 0; i < 3; i++) {
      const x = 80 + rnd(12), y = 80 - i * 12;
      box(x, y, 27, 13, '#171b43'); box(x + 1, y + 1, 25, 10, i % 2 ? '#554584' : '#963f65');
      for (let j = 2; j < 25; j += 4) box(x + j, y + 2, 2, 8, '#28245877');
    }
    for (let x = 114; x <= 185; x += 12) box(x, 85, 1, 8, navy);
    box(109, 85, 80, 1, navy);
    ctx.restore();
  }
  box(0, 93, 400, 25, '#17192e');
  box(0, 93, 400, 2, '#977bbe');
  box(0, 95, 400, 4, '#4d4c85');
  for (let i = 0; i < 400; i += 18) {
    box(i, 94, 1, 5, '#27254d');
    box(i + 1, 101, 13, 2, '#393962'); box(i + 2, 106, 7, 1, '#e8a459');
  }
  // A single order travels as a strapped shipment.
  box(185, 95, 31, 2, '#11132e');
  box(187, 71, 26, 24, '#311f45');
  box(188, 72, 24, 21, '#e98335');
  box(188, 72, 24, 3, '#ffdc78'); box(189, 76, 22, 14, '#ffaf43');
  for (const x of [191, 206]) {
    box(x, 72, 3, 21, '#69374a'); box(x, 72, 2, 20, '#98503a');
  }
  box(196, 78, 8, 7, '#ffefbf'); box(197, 79, 5, 1, '#753950');
  for (const x of [197, 199, 200, 202]) box(x, 81, 1, 3, '#753950');
}
