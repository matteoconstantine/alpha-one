// One row of the kit atlas. Inks are lit like the rest of the surface;
// even the smallest stitches and dial markings cost no extra draw calls.
export const labels = [
  'mesh',
  'seam',
  'A1',
  'ALLIES',
  'CIVIL',
  'service',
  'compact',
  'patrol',
  'S/7',
  'C/4',
  'R/3',
  'optic',
  'thread',
  'binding',
  'register',
  'serial',
];

const bone = '#f9eed9',
  ochre = '#f4ae54',
  charcoal = '#202429';

function delta(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 64, h / 54);
  ctx.fillStyle = color;
  // The split peak from the squad insignia.
  ctx.fill(new Path2D('M0 53 29 1h7l28 52H49L32 22 15 53z M22 53 32 35l10 18z'));
  ctx.restore();
}

function stripe(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function stitches(ctx, y, color) {
  for (let x = 8; x < 248; x += 16) {
    stripe(ctx, '#12100c', x - 1, y + 2, 13, 6);
    stripe(ctx, color, x, y, 11, 5);
  }
}

function type(ctx, text, x, y, w, h, color = bone) {
  ctx.font = '900 64px sans-serif';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / ctx.measureText(text).width, h / 47);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function paint(ctx, label) {
  stripe(ctx, charcoal, 0, 0, 256, 64);
  switch (label) {
    case 'mesh':
      for (let y = 6; y < 58; y += 10) {
        for (let x = y % 20 === 6 ? 6 : 11; x < 250; x += 10) {
          stripe(ctx, '#b2b7af', x, y + 2, 6, 5);
          stripe(ctx, '#0b1014', x, y, 6, 5);
        }
      }
      break;
    case 'seam':
      stripe(ctx, '#685e4a', 0, 0, 256, 64);
      stitches(ctx, 11, bone);
      stitches(ctx, 48, bone);
      break;
    case 'thread':
      stitches(ctx, 26, bone);
      break;
    case 'binding':
      stripe(ctx, '#455362', 0, 0, 256, 64);
      stripe(ctx, ochre, 0, 23, 256, 18);
      stitches(ctx, 10, '#cbb790');
      stitches(ctx, 48, '#cbb790');
      break;
    case 'A1':
      delta(ctx, 22, 9, 212, 46, ochre);
      break;
    case 'ALLIES':
      stripe(ctx, '#243f59', 0, 0, 256, 64);
      delta(ctx, 11, 15, 44, 34, ochre);
      type(ctx, label, 64, 49, 179, 34);
      break;
    case 'CIVIL':
      type(ctx, label, 15, 52, 226, 40);
      break;
    case 'S/7':
    case 'C/4':
    case 'R/3':
      delta(ctx, 12, 11, 70, 42, ochre);
      type(ctx, label, 96, 53, 144, 42);
      break;
    case 'register':
      for (let i = 0; i < 21; i++) {
        const major = i % 5 === 0;
        stripe(ctx, i === 10 ? ochre : bone, 6 + 12 * i, major ? 9 : 33, major ? 5 : 3, major ? 46 : 22);
      }
      break;
    case 'serial':
      for (let i = 0; i < 26; ++i) {
        stripe(ctx, bone, 12 + i * 3, 12, i % 3 === 1 ? 2 : 1, 40);
      }
      type(ctx, '01  /  0472', 98, 45, 145, 25);
      break;
    case 'optic':
      stripe(ctx, ochre, 8, 10, 13, 44);
      type(ctx, 'ARCO', 33, 51, 183, 38);
      stripe(ctx, ochre, 227, 10, 21, 44);
      break;
    default:
      type(ctx, label.toUpperCase(), 9, 39, 238, 29);
      stripe(ctx, ochre, 10, 47, 39, 5);
      stripe(ctx, '#b5b7b4', 55, 47, 190, 4);
  }
}

export function decals(ctx, offset, random) {
  for (const [i, label] of labels.entries()) {
    ctx.save();
    ctx.translate((i % 4) * 256, offset + Math.floor(i / 4) * 64);
    paint(ctx, label);
    // A little broken ink keeps the lettering from reading like HUD text.
    for (let j = 0; j < 190; ++j) {
      stripe(ctx, j % 3 ? '#241d194d' : '#fff4de2b', random() * 252, random() * 62, 1 + random() * 3, 1);
    }
    ctx.restore();
  }
}
