/* Small, reusable island illustrations. Draw them once per biome and variant,
   not one WebGL scene per city. All coordinates are relative to the shoreline. */
function harborArt(biome, variant, settled) {
  const tile = document.createElement('canvas');
  tile.width = 360;
  tile.height = 300;
  const g = tile.getContext('2d');
  g.setTransform(3, 0, 0, 3, 180, 161);
  const random = seed(31791 + variant * 813421 + 179 * biome);
  const [grass, light, dark, tree, tip] = [
    ['#72bb56', '#aadd67', '#398053', '#116753', '#25a661'],
    ['#d58a45', '#ffd46a', '#984a30', '#b73828', '#fa6531'],
    ['#c2e0ee', '#f7fdff', '#6194b2', '#116070', '#6eabb1'],
    ['#e9ad5e', '#ffe098', '#ae613a', '#348757', '#afd946'],
    ['#9dc95f', '#d9e983', '#477d5b', '#cc4870', '#ff99aa'],
    ['#73718a', '#b2a1a0', '#4b405e', '#314965', '#e66b47'],
  ][biome];
  const poly = (color, ...points) => {
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  const rect = (color, ...p) => {
    g.fillStyle = color;
    g.fillRect(...p);
  };
  const oval = (color, x, y, a, b) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
    g.fill();
  };
  const ivory = '#fff6db',
    red = '#ee4c39',
    timber = '#87432c',
    ink = '#163951';
  const shore = [];
  for (let i = 0; i < 16; i++) {
    const t = (i * Math.PI) / 8,
      r = 0.84 + random() * 0.16;
    shore.push([Math.cos(t) * r * 43, Math.sin(t) * r * 20]);
  }
  const rim = (color, scale, y) => poly(color, ...shore.flatMap(([u, v]) => [u * scale, v * scale + y]));
  rim('#24d2d53b', 1.33, 5);
  rim('#4fdfdb91', 1.21, 6);
  rim('#a7f8e6', 1.12, 6);
  rim('#24798b', 1.04, 7);
  rim('#b96a37', 1.02, 5);
  rim('#ffdb85', 1.03, 3);
  rim('#fff3bc', 1, 1);
  rim(dark, 0.92, 0);
  rim(grass, 0.93, -3);
  rim(light, 0.84, -4);
  // A rocky ridge catches the sun on the left.
  function peak(x, y, w, h) {
    poly(dark, x - w, y, x - 1, y - h, x + w, y, x, y + 3);
    poly(grass, x - w, y, x - 1, y - h, x + 1, y - 6, x - 5, y + 1);
    poly('#ffffff52', x - w, y, x - 1, y - h, x - 5, y - 5);
    if (biome === 2 || h > 25)
      poly(
        biome === 5 ? red : ivory,
        x - w * 0.42,
        y - h * 0.62,
        x - 1,
        y - h,
        x + w * 0.35,
        y - h * 0.62,
        x + 1,
        y - h * 0.72,
        x - 3,
        y - h * 0.55,
      );
  }
  function pine(x, y, h) {
    oval('#153e4c40', x + 2, y, h * 0.34, h * 0.12);
    rect(timber, x - 1, y - h * 0.43, 2, h * 0.45);
    if (biome === 4 || biome === 1) {
      poly(
        tree,
        x - h * 0.36,
        y - h * 0.4,
        x - h * 0.2,
        y - h * 0.86,
        x,
        y - h,
        x + h * 0.32,
        y - h * 0.72,
        x + h * 0.32,
        y - h * 0.34,
        x - 1,
        y - h * 0.2,
      );
      poly(tip, x - h * 0.36, y - h * 0.4, x - h * 0.2, y - h * 0.86, x, y - h, x + h * 0.21, y - h * 0.7, x, y - h * 0.37);
    } else {
      poly(tree, x - h * 0.32, y - 3, x, y - h, x + h * 0.32, y - 3, x, y);
      poly(tip, x - h * 0.32, y - 3, x, y - h, x, y);
      if (biome === 2) poly(ivory, x - h * 0.18, y - h * 0.53, x, y - h, x + h * 0.18, y - h * 0.53);
    }
  }
  const sign = variant % 2 ? -1 : 1;
  peak(-12 * sign, -6, 16, 19 + random() * 11);
  peak(5 * sign, -9, 11, 12 + random() * 9);
  for (let i = 0; i < 5; i++) {
    const x = (i < 2 ? -1 : 1) * (16 + random() * 14);
    pine(x, random() * 11 - 5, 10 + random() * 11);
  }
  // Mooring posts, plank deck, and a tiny boat with two sails.
  const pier = variant === 1 ? -6 : 6;
  g.save();
  g.translate(pier, 0);
  rect('#173d54aa', -4, 17, 11, 17);
  for (let i = 0; i < 6; i++) {
    rect(timber, -5, 13 + i * 3, 11, 3);
    rect('#efad59', -5, 13 + i * 3, 11, 2.1);
  }
  for (const x of [-5, 4])
    for (const y of [16, 27]) {
      rect('#874831', x, y, 2.4, 6);
      rect('#ffe1a3', x, y, 2.4, 2);
    }
  g.restore();
  function boat(x, y) {
    oval('#105378aa', x, y + 1, 9, 2);
    poly(timber, x - 8, y - 3, x + 8, y - 3, x + 5, y + 1, x - 5, y + 1);
    rect(ivory, x - 7, y - 3, 14, 1.3);
    rect(ink, x - 1, y - 17, 1.5, 14);
    poly(ivory, x - 2, y - 16, x - 2, y - 5, x - 8, y - 5);
    poly('#ff9e38', x + 1, y - 14, x + 7, y - 5, x + 1, y - 5);
  }
  if (settled || variant === 2) boat(pier > 0 ? -23 : 23, 25);
  for (let i = 0; i < 4; i++) {
    const x = (random() - 0.5) * 53;
    if (Math.abs(x - pier) > 7) oval(dark, x, 10 + random() * 3, 2, 1.3);
  }
  if (!settled) {
    pine(sign * 2, 5, 16);
    pine(-sign * 12, 8, 11);
    if (variant === 0) pine(16, 6, 14);
    return tile;
  }
  function house(x, y, roof) {
    oval('#123c465c', x + 1, y + 1, 10, 3);
    rect('#d08045', x - 8, y - 10, 15, 11);
    rect(ivory, x - 8, y - 10, 9, 11);
    poly(ivory, x - 8, y - 10, x - 3, y - 17, x + 1, y - 10);
    poly(roof, x - 3, y - 17, x + 4, y - 17, x + 10, y - 9, x + 2, y - 9);
    poly(timber, x - 10, y - 9, x - 3, y - 18, x + 3, y - 9, x + 1, y - 9, x - 3, y - 15, x - 8, y - 9);
    rect(ink, x - 5, y - 6, 3, 7);
    rect('#73f5da', x + 3, y - 6, 2.5, 3);
  }
  house(-16, 4, '#e54935');
  house(18, 6, '#147ba1');
  // The same red-and-ivory lighthouse as the 3D title scene.
  oval('#19344355', 1, 9, 10, 3);
  poly(ivory, -7, 9, -4, -27, 4, -27, 7, 9);
  for (let y = -19; y < 8; y += 13) {
    const w = 5 + (y + 19) / 13;
    poly(red, -w, y, w, y, w + 0.5, y + 6, -w - 0.5, y + 6);
  }
  poly('#59364444', 1, -27, 4, -27, 7, 9, 2, 9);
  rect(ink, -7, -28, 14, 4);
  rect(ink, -5, -37, 10, 10);
  rect('#fffca8', -4, -35, 8, 6);
  rect('#f1a423', 0, -35, 2, 6);
  poly(red, -8, -36, 0, -44, 8, -36);
  rect(ink, -0.7, -50, 1.4, 7);
  poly('#ffd04d', 0, -50, 10, -48, 0, -45);
  return tile;
}
