/* Emberwood — hand-made pixel art sprites and the baked tile background.
   Every sprite is generated locally on small canvases, so the game ships
   with zero image files and stays crisp at any integer scale. */
(function (root) {
  'use strict';
  const E = root.Emberwood;
  const Config = E.Config;
  const World = E.World;
  const TILES = World.TILES;
  const TILE = Config.TILE;

  const C = {
    outline: '#171526', outlineSoft: '#252138', outlineWarm: '#2b171f',
    cloakDark: '#0e5862', cloak: '#178f8e', cloakLight: '#5fe0c4',
    skin: '#f5c390', skinShade: '#cf9068', scarf: '#ffb347',
    boot: '#5a382c', bootLight: '#86563a', eye: '#252338'
  };

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return c;
  }

  function drawRows(rows, palette) {
    const w = rows[0].length, h = rows.length;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  function pxEllipse(ctx, cx, cy, rx, ry, color) {
    ctx.fillStyle = color;
    const x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function pxLine(ctx, x0, y0, x1, y1, color, thick) {
    thick = thick || 1;
    ctx.fillStyle = color;
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const o = Math.floor(thick / 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t);
      ctx.fillRect(x - o, y - o, thick, thick);
    }
    // round the caps a little for chunky antlers
    if (thick > 2) {
      ctx.fillRect(x0 - o + 1, y0 - o + 1, thick - 2, thick - 2);
      ctx.fillRect(x1 - o + 1, y1 - o + 1, thick - 2, thick - 2);
    }
  }

  function pxTriangle(ctx, topX, topY, halfBase, height, color, inset) {
    ctx.fillStyle = color;
    inset = inset || 0;
    for (let i = 0; i < height; i++) {
      const t = i / (height - 1);
      const half = Math.floor(t * halfBase) - inset;
      if (half < 0) continue;
      ctx.fillRect(topX - half, topY + i, half * 2 + 1, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // Characters
  // ---------------------------------------------------------------------------
  const PLAYER_PAL = {
    '1': C.outline, '2': C.cloakDark, '3': C.cloak, '4': C.cloakLight,
    '5': C.skin, '6': C.skinShade, '7': C.scarf, '8': C.boot, '9': C.bootLight,
    'A': C.eye
  };
  const PLAYER_A = [
    '......1111......',
    '....11333311....',
    '...1334444331...',
    '...1344444431...',
    '...1345555431...',
    '...134A55A431...',
    '...1345555431...',
    '....17777771....',
    '..122333332211..',
    '..122344332211..',
    '..122333332211..',
    '...1233332211...',
    '....18811881....',
    '....18811881....',
    '....11111111....',
    '.....11..11.....'
  ];
  const PLAYER_B = [
    '......1111......',
    '....11333311....',
    '...1334444331...',
    '...1344444431...',
    '...1345555431...',
    '...134A55A431...',
    '...1345555431...',
    '....17777771....',
    '..122333332211..',
    '..122344332211..',
    '..122333332211..',
    '...1233332211...',
    '....18811188....',
    '...1881..1881...',
    '...111....111...',
    '................'
  ];

  const SLIME_PAL = {
    '1': '#143326', '2': '#2b7a4b', '3': '#4caf6a', '4': '#9be38a',
    '5': '#d9ffd0', 'A': '#0e2119', 'W': '#ffffff'
  };
  const SLIME_A = [
    '................',
    '.....111111.....',
    '...1133333311...',
    '..113443333311..',
    '..113443333311..',
    '.11334433333311.',
    '.11333333333311.',
    '.113A3333A33311.',
    '.11333333333311.',
    '..113333333311..',
    '...1111111111...',
    '................'
  ];
  const SLIME_B = [
    '................',
    '................',
    '....11111111....',
    '..113443333311..',
    '.11344333333311.',
    '.11333333333311.',
    '.113A3333A33311.',
    '.11333333333311.',
    '..113333333311..',
    '...1111111111...',
    '................',
    '................'
  ];

  const BAT_PAL = {
    '1': '#1b1230', '2': '#4a2b6b', '3': '#7b4bb0', '4': '#b58cf0',
    '5': '#32204d', 'A': '#ff5a5a', 'W': '#ffe0d0'
  };
  const BAT_A = [
    '11............11',
    '1331........1331',
    '13431......13431',
    '134431....134431',
    '.134431..134431.',
    '..13431155113431',
    '...1341A55A1431.',
    '....1341551431..',
    '......1.11.1....',
    '.......1..1.....',
    '................'
  ];
  const BAT_B = [
    '................',
    '..11........11..',
    '.1331......1331.',
    '.13431....13431.',
    '..13431..13431..',
    '..13431155113431',
    '...1341A55A1431.',
    '....1341551431..',
    '......1.11.1....',
    '.......1..1.....',
    '................'
  ];

  const SKELETON_PAL = {
    '1': '#1c1a29', 'B': '#ece4cc', 'S': '#b4a88c', 'E': '#ffb347',
    'R': '#6e3b55', 'D': '#46253c'
  };
  const SKELETON_A = [
    '......1111......',
    '.....1BBBB1.....',
    '....1BBBBBB1....',
    '....1BEBBEB1....',
    '....1BBBBBB1....',
    '.....1BSSB1.....',
    '......1BB1......',
    '....11RRRR11....',
    '...1BRRRRRRB1...',
    '...1B1RRRR1B1...',
    '...1B1RRRR1B1...',
    '...1S1RRRR1S1...',
    '....11RRRR11....',
    '.....1BBBB1.....',
    '.....1B11B1.....',
    '....1BB11BB1....',
    '....111..111....'
  ];

  const WRAITH_PAL = {
    '1': '#110d24', '2': '#2b1a4f', '3': '#4a2b86', '4': '#805ad5',
    'A': '#6cf7e6', 'W': '#d6fff9', '5': '#0b0819'
  };
  const WRAITH_A = [
    '......1111......',
    '....11222211....',
    '...1223333221...',
    '..122334433221..',
    '..122344443321..',
    '..123A4444A321..',
    '..123444444321..',
    '..122334433221..',
    '.11223344332211.',
    '.12223333322221.',
    '.12222333322221.',
    '..122223322221..',
    '...1222222221...',
    '...1221221221...',
    '....12121221....',
    '....121.1221....',
    '.....1...121....',
    '..........11....'
  ];
  const WRAITH_B = [
    '......1111......',
    '....11222211....',
    '...1223333221...',
    '..122334433221..',
    '..122344443321..',
    '..123A4444A321..',
    '..123444444321..',
    '..122334433221..',
    '.11223344332211.',
    '.12223333322221.',
    '.12222333322221.',
    '..122223322221..',
    '...1222222221...',
    '...1212212211...',
    '....12212122....',
    '....1221.121....',
    '....121...1.....',
    '....11..........'
  ];

  // ---------------------------------------------------------------------------
  // Boss: the Hollow Stag, drawn from chunky pixel primitives
  // ---------------------------------------------------------------------------
  function buildBoss() {
    const c = makeCanvas(48, 44);
    const ctx = c.getContext('2d');
    const OUT = '#120f21', DARK = '#2a2342', MID = '#43375f', LIGHT = '#655787';
    const BONE = '#d9cab3', BONE_HI = '#f4ead6', BONE_LOW = '#9b8d7d';
    const EYE = '#ff5b3d', EYE_HOT = '#ffe08a', MARK = '#ff8a3c';

    // Antlers: outline pass then bone pass then highlights.
    const antlers = [
      [18, 17, 13, 10], [13, 10, 10, 3], [13, 10, 7, 6], [10, 4, 14, 1],
      [15, 13, 5, 12], [8, 6, 3, 3], [11, 9, 16, 7],
      [30, 17, 35, 10], [35, 10, 38, 3], [35, 10, 41, 6], [38, 4, 34, 1],
      [33, 13, 43, 12], [40, 6, 45, 3], [37, 9, 32, 7]
    ];
    for (const a of antlers) pxLine(ctx, a[0], a[1], a[2], a[3], OUT, 4);
    for (const a of antlers) pxLine(ctx, a[0], a[1], a[2], a[3], BONE, 2);
    ctx.fillStyle = BONE_HI;
    ctx.fillRect(10, 2, 1, 3); ctx.fillRect(38, 2, 1, 3);
    ctx.fillRect(5, 11, 2, 1); ctx.fillRect(42, 11, 2, 1);
    ctx.fillStyle = BONE_LOW;
    ctx.fillRect(12, 22, 1, 2); // (antler base detail near head)

    // Legs and hooves.
    const legs = [[16, 34, 4, 8], [22, 35, 4, 7], [30, 34, 4, 8], [27, 36, 3, 6]];
    for (const l of legs) {
      ctx.fillStyle = OUT; ctx.fillRect(l[0] - 1, l[1], l[2] + 2, l[3] + 2);
      ctx.fillStyle = DARK; ctx.fillRect(l[0], l[1], l[2], l[3]);
      ctx.fillStyle = MID; ctx.fillRect(l[0], l[1], Math.max(1, l[2] - 2), l[3] - 1);
    }
    ctx.fillStyle = OUT;
    ctx.fillRect(14, 40, 7, 3); ctx.fillRect(29, 40, 7, 3);
    ctx.fillStyle = '#3b3550';
    ctx.fillRect(16, 41, 3, 1); ctx.fillRect(31, 41, 3, 1);

    // Body.
    pxEllipse(ctx, 24, 31, 11, 10, OUT);
    pxEllipse(ctx, 24, 31, 9.6, 8.8, DARK);
    pxEllipse(ctx, 23, 30, 7.2, 7.2, MID);
    pxEllipse(ctx, 22, 29, 4.5, 4.5, '#55487a');
    // shaggy chest fur
    pxEllipse(ctx, 24, 34, 4, 5, LIGHT);
    pxEllipse(ctx, 24, 36, 2.5, 3, MID);
    // ember cracks on the flank
    ctx.fillStyle = MARK;
    ctx.fillRect(17, 29, 1, 2); ctx.fillRect(18, 31, 2, 1); ctx.fillRect(31, 30, 1, 2); ctx.fillRect(30, 32, 2, 1);
    ctx.fillStyle = EYE_HOT;
    ctx.fillRect(17, 29, 1, 1); ctx.fillRect(31, 30, 1, 1);

    // Tail tuft.
    pxEllipse(ctx, 35, 30, 3, 4, OUT);
    pxEllipse(ctx, 35, 30, 2, 3, DARK);

    // Ears.
    pxEllipse(ctx, 11, 20, 4, 2.6, OUT);
    pxEllipse(ctx, 12, 20, 3, 1.6, DARK);
    pxEllipse(ctx, 37, 20, 4, 2.6, OUT);
    pxEllipse(ctx, 36, 20, 3, 1.6, DARK);

    // Head.
    pxEllipse(ctx, 24, 22, 9, 8.2, OUT);
    pxEllipse(ctx, 24, 22, 7.8, 7, MID);
    pxEllipse(ctx, 22, 20, 5, 4.5, '#55487a');
    // dark brow
    ctx.fillStyle = DARK;
    ctx.fillRect(17, 20, 5, 1); ctx.fillRect(26, 20, 5, 1);
    // eyes
    ctx.fillStyle = OUT;
    ctx.fillRect(16, 21, 6, 4); ctx.fillRect(26, 21, 6, 4);
    ctx.fillStyle = EYE;
    ctx.fillRect(17, 22, 4, 2); ctx.fillRect(27, 22, 4, 2);
    ctx.fillRect(16, 23, 1, 1); ctx.fillRect(31, 23, 1, 1);
    ctx.fillStyle = EYE_HOT;
    ctx.fillRect(18, 22, 2, 1); ctx.fillRect(28, 22, 2, 1);

    // Muzzle.
    pxEllipse(ctx, 24, 28, 5, 4, OUT);
    pxEllipse(ctx, 24, 27, 4, 3, MID);
    pxEllipse(ctx, 23, 26, 2.5, 2, LIGHT);
    ctx.fillStyle = OUT;
    ctx.fillRect(23, 26, 3, 2); // nose
    ctx.fillStyle = '#191629';
    ctx.fillRect(22, 30, 4, 1);
    ctx.fillStyle = BONE;
    ctx.fillRect(21, 30, 1, 2); ctx.fillRect(26, 30, 1, 2);

    // Ember diamond on the forehead.
    ctx.fillStyle = OUT; ctx.fillRect(23, 14, 3, 5); ctx.fillRect(22, 15, 5, 3);
    ctx.fillStyle = MARK; ctx.fillRect(24, 15, 1, 3); ctx.fillRect(23, 16, 3, 1);
    ctx.fillStyle = EYE_HOT; ctx.fillRect(24, 16, 1, 1);

    return { canvas: c, anchorX: 24, anchorY: 42, w: 48, h: 44 };
  }

  // ---------------------------------------------------------------------------
  // Nature objects
  // ---------------------------------------------------------------------------
  function buildOak(variant) {
    const c = makeCanvas(34, 44);
    const ctx = c.getContext('2d');
    const seed = 101 + variant * 37;
    const rand = World.mulberry32(seed);
    const trunkBaseY = 41;

    // Trunk (behind canopy) — some variants lean a little.
    const tx = 16 + (variant === 1 ? 1 : 0);
    ctx.fillStyle = '#1b1320';
    ctx.fillRect(tx - 3, 24, 7, 16);
    ctx.fillRect(tx - 5, trunkBaseY - 3, 11, 3);
    ctx.fillStyle = '#4c322a';
    ctx.fillRect(tx - 2, 25, 5, 14);
    ctx.fillRect(tx - 4, trunkBaseY - 2, 9, 2);
    ctx.fillStyle = '#6d4735';
    ctx.fillRect(tx - 1, 27, 2, 8);
    ctx.fillRect(tx - 1, 36, 1, 3);
    ctx.fillStyle = '#2f1f21';
    ctx.fillRect(tx + 1, 31, 1, 2);

    // Canopy blobs: [cx, cy, rx, ry]
    const blobs = [
      [17, 17, 13, 10.5],
      [8 + variant, 21, 6.5, 5.5],
      [26 - (variant === 2 ? 2 : 0), 20, 6.5, 5.5],
      [12, 10 + (variant === 1 ? 1 : 0), 8, 6],
      [21, 11, 7, 6]
    ];
    for (const b of blobs) pxEllipse(ctx, b[0], b[1] + 1, b[2] + 1, b[3] + 1, '#0e2a25');
    for (const b of blobs) pxEllipse(ctx, b[0], b[1] + 1, b[2], b[3], '#1b4d3a');
    // mid and light layers
    pxEllipse(ctx, 14, 15, 9, 7, '#266448');
    pxEllipse(ctx, 21, 16, 7, 6, '#286a4c');
    pxEllipse(ctx, 9 + variant, 20, 4.5, 3.5, '#2b6d4e');
    pxEllipse(ctx, 12, 11, 5.5, 3.5, '#347a56');
    pxEllipse(ctx, 20, 11, 4.5, 3, '#307651');
    pxEllipse(ctx, 10, 14, 4.5, 3, '#3f8d61');
    pxEllipse(ctx, 16, 12, 3, 2, '#4b9c6c');

    // Dither texture: dark flecks in the lower right, bright flecks up left.
    for (let i = 0; i < 70; i++) {
      const x = 3 + Math.floor(rand() * 28), y = 5 + Math.floor(rand() * 24);
      const inside = blobs.some(function (b) {
        const dx = (x - b[0]) / b[2], dy = (y - b[1] - 1) / b[3];
        return dx * dx + dy * dy < 0.82;
      });
      if (!inside) continue;
      const rel = (x - 17) / 14 + (y - 15) / 14;
      if (rel > 0.35) {
        if (rand() < 0.55) { ctx.fillStyle = rand() < 0.5 ? '#153f30' : '#21573f'; ctx.fillRect(x, y, 1 + (rand() < 0.3 ? 1 : 0), 1); }
      } else {
        if (rand() < 0.45) { ctx.fillStyle = rand() < 0.6 ? '#4fa572' : '#59b57c'; ctx.fillRect(x, y, 1, 1); }
      }
    }
    // Leafy edge bumps
    for (let i = 0; i < 16; i++) {
      const ang = rand() * Math.PI * 2;
      const rx = 14.5 * Math.cos(ang), ry = 12.5 * Math.sin(ang);
      ctx.fillStyle = '#163f31';
      ctx.fillRect(Math.round(17 + rx), Math.round(17 + ry), 2, 2);
    }
    return { canvas: c, anchorX: 17, anchorY: 41, w: 34, h: 44 };
  }

  function buildPine(variant) {
    const c = makeCanvas(34, 46);
    const ctx = c.getContext('2d');
    const rand = World.mulberry32(555 + variant * 53);
    const baseY = 43;
    // trunk
    ctx.fillStyle = '#1b1320'; ctx.fillRect(14, 35, 6, 10); ctx.fillRect(12, 42, 10, 2);
    ctx.fillStyle = '#4a3029'; ctx.fillRect(15, 36, 4, 8); ctx.fillRect(13, 42, 8, 1);
    ctx.fillStyle = '#6b4635'; ctx.fillRect(16, 37, 1, 5);

    const tiers = [
      { top: 21, half: 14 - (variant === 1 ? 1 : 0), h: 15 },
      { top: 12, half: 11 + (variant === 2 ? 1 : 0), h: 14 },
      { top: 4, half: 8, h: 13 }
    ];
    const OUT = '#0c2624', DARK = '#173f35', MID = '#215a45', LIGHT = '#2f7c5a', HI = '#4aa277';
    for (const t of tiers) {
      pxTriangle(ctx, 17, t.top - 1, t.half + 1, t.h + 2, OUT);
      pxTriangle(ctx, 17, t.top, t.half, t.h, DARK);
      pxTriangle(ctx, 16, t.top + 1, Math.max(1, t.half - 3), t.h - 3, MID);
      pxTriangle(ctx, 14, t.top + 3, Math.max(1, t.half - 6), t.h - 7, LIGHT);
      // jagged tier bottom shadow
      for (let x = 17 - t.half; x <= 17 + t.half; x += 2) {
        const d = 1 + Math.floor(rand() * 2);
        ctx.fillStyle = DARK; ctx.fillRect(x, t.top + t.h - 1, 2, d);
      }
      // highlight flecks on the left
      for (let i = 0; i < 10; i++) {
        const yy = t.top + 2 + Math.floor(rand() * (t.h - 4));
        const maxHalf = Math.floor(((yy - t.top) / (t.h - 1)) * t.half);
        const xx = 17 - Math.floor(rand() * Math.max(1, maxHalf - 1));
        ctx.fillStyle = rand() < 0.5 ? HI : LIGHT;
        ctx.fillRect(xx, yy, 1 + (rand() < 0.35 ? 1 : 0), 1);
      }
    }
    // snowy / moonlit tip
    ctx.fillStyle = '#6bbc8d'; ctx.fillRect(16, 4, 2, 1);
    return { canvas: c, anchorX: 17, anchorY: 43, w: 34, h: 46 };
  }

  function buildRock(variant) {
    const c = makeCanvas(22, 18);
    const ctx = c.getContext('2d');
    const rand = World.mulberry32(900 + variant * 31);
    const rx = 7 + (variant % 2), ry = 4.8 + (variant === 2 ? 0.8 : 0);
    const cx = 11, cy = 11;
    pxEllipse(ctx, cx, cy + 1, rx + 1.2, ry + 1.2, '#151626');
    pxEllipse(ctx, cx, cy, rx, ry, '#4d566b');
    pxEllipse(ctx, cx - 1, cy - 1, rx - 2, ry - 1.5, '#657086');
    pxEllipse(ctx, cx - 2.5, cy - 2, rx - 4, ry - 2.6, '#8792a6');
    // flat bottom shadow
    ctx.fillStyle = '#3b4256';
    ctx.fillRect(cx - Math.floor(rx) + 2, cy + Math.floor(ry) - 1, Math.floor(rx) * 2 - 4, 2);
    // moss speckles on some rocks
    if (variant !== 1) {
      for (let i = 0; i < 7; i++) {
        const x = cx - 5 + Math.floor(rand() * 9), y = cy - 3 + Math.floor(rand() * 4);
        ctx.fillStyle = rand() < 0.5 ? '#3d7b5b' : '#559a6e';
        ctx.fillRect(x, y, 2, 1);
      }
    }
    return { canvas: c, anchorX: 11, anchorY: 16, w: 22, h: 18 };
  }

  function buildBush(variant) {
    const c = makeCanvas(22, 17);
    const ctx = c.getContext('2d');
    const rand = World.mulberry32(300 + variant * 17);
    const blobs = [[7, 10, 5.5, 4.5], [15, 10, 5.5, 4.5], [11, 7.5, 6.5, 5.2]];
    for (const b of blobs) pxEllipse(ctx, b[0], b[1] + 1, b[2] + 1, b[3] + 1, '#0e2a25');
    for (const b of blobs) pxEllipse(ctx, b[0], b[1] + 1, b[2], b[3], '#1e533d');
    pxEllipse(ctx, 9, 8.5, 5, 3.5, '#2d7352');
    pxEllipse(ctx, 13, 10, 4.5, 3, '#28694b');
    pxEllipse(ctx, 8, 7.5, 3, 2, '#439066');
    for (let i = 0; i < 18; i++) {
      const x = 3 + Math.floor(rand() * 16), y = 4 + Math.floor(rand() * 10);
      ctx.fillStyle = rand() < 0.5 ? '#173f31' : '#57a878';
      ctx.fillRect(x, y, 1, 1);
    }
    if (variant === 2) {
      // little dusk berries
      const berries = [[7, 8], [12, 7], [15, 10], [9, 11]];
      for (const b of berries) {
        ctx.fillStyle = '#3a1c31'; ctx.fillRect(b[0], b[1], 2, 2);
        ctx.fillStyle = '#ff8a5c'; ctx.fillRect(b[0], b[1], 1, 1);
      }
    }
    return { canvas: c, anchorX: 11, anchorY: 15, w: 22, h: 17 };
  }

  function buildCampfireBase() {
    const c = makeCanvas(32, 26);
    const ctx = c.getContext('2d');
    // earth scorch
    pxEllipse(ctx, 16, 22, 14, 3.6, '#171824');
    pxEllipse(ctx, 16, 21, 12, 3, '#3a2a29');
    pxEllipse(ctx, 16, 21, 8, 2.2, '#241d25');
    // chunky logs
    pxLine(ctx, 6, 20, 24, 13, '#1c1420', 6);
    pxLine(ctx, 6, 20, 24, 13, '#6b432f', 4);
    pxLine(ctx, 7, 19, 21, 14, '#8a5a3c', 1);
    pxLine(ctx, 26, 20, 8, 13, '#1c1420', 6);
    pxLine(ctx, 26, 20, 8, 13, '#83553a', 4);
    pxLine(ctx, 24, 19, 11, 14, '#a56d45', 1);
    // glowing heart of the fire
    ctx.fillStyle = '#ff7a2f'; ctx.fillRect(12, 14, 8, 4);
    ctx.fillStyle = '#ffb347'; ctx.fillRect(13, 14, 6, 2);
    ctx.fillStyle = '#ffe38a'; ctx.fillRect(15, 14, 2, 2);
    // stones around the ring
    const stones = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.25;
      stones.push([Math.round(16 + Math.cos(a) * 11.5), Math.round(20 + Math.sin(a) * 4)]);
    }
    for (const s of stones) {
      ctx.fillStyle = '#11121f'; ctx.fillRect(s[0] - 2, s[1] - 2, 5, 4);
      ctx.fillStyle = '#5e6277'; ctx.fillRect(s[0] - 1, s[1] - 1, 3, 2);
      ctx.fillStyle = '#9a9fb1'; ctx.fillRect(s[0] - 1, s[1] - 1, 2, 1);
    }
    return { canvas: c, anchorX: 16, anchorY: 22, w: 32, h: 26 };
  }

  // ---------------------------------------------------------------------------
  // HUD icons
  // ---------------------------------------------------------------------------
  const HEART_FULL = [
    '.##..##.',
    '#WO##OO#',
    '#OOOOOO#',
    '#OOOOOO#',
    '.#OOOO#.',
    '..#OO#..',
    '...#O#..',
    '....#...'
  ];
  const HEART_EMPTY = [
    '.##..##.',
    '#OO##OO#',
    '#OOOOOO#',
    '#OOOOOO#',
    '.#OOOO#.',
    '..#OO#..',
    '...#O#..',
    '....#...'
  ];
  const ICON_PALETTES = {
    amber: { '#': '#2b1519', 'O': '#ffb347', 'W': '#ffe6a6' },
    heart: { '#': '#3a1622', 'O': '#ff5c5c', 'W': '#ffd0c2' },
    heartEmpty: { '#': '#1b1628', 'O': '#45314e' },
    wind: { '#': '#152035', 'O': '#8fe6ff', 'W': '#e0fbff' },
    leaf: { '#': '#12281f', 'O': '#79d68e', 'W': '#d9ffd9' }
  };

  function renderIcon(iconName, paletteName, scale) {
    scale = scale || 1;
    const rows = Config.MINI_ICONS[iconName];
    const pal = ICON_PALETTES[paletteName] || ICON_PALETTES.amber;
    const c = drawRows(rows, pal);
    if (scale === 1) return c;
    const big = makeCanvas(c.width * scale, c.height * scale);
    const bctx = big.getContext('2d');
    bctx.imageSmoothingEnabled = false;
    bctx.drawImage(c, 0, 0, big.width, big.height);
    return big;
  }

  // ---------------------------------------------------------------------------
  // Baked background
  // ---------------------------------------------------------------------------
  function buildBackground(world) {
    const ts = TILE;
    const c = makeCanvas(world.width, world.height);
    const ctx = c.getContext('2d');
    const hash = World.hash2;
    const seed = world.seed;
    const cols = world.cols, rows = world.rows;
    const tiles = world.tiles;
    const tAt = function (tx, ty) {
      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return TILES.GRASS;
      return tiles[ty * cols + tx];
    };

    const GRASS = ['#2c6448', '#2f6a4c', '#2a6045'];
    const GRASS_TUFT = ['#3c825c', '#448d63', '#22523b', '#39805a'];
    const DIRT = ['#76573c', '#7c5c40', '#70523a'];
    const DIRT_DARK = '#5f4632', DIRT_LIGHT = '#8e6e4f';
    const SAND = ['#ad9466', '#b39a6b', '#a78e61'];
    const WATER = ['#1d5f7b', '#1f6582', '#1b5b76'];
    const WATER_DEEP = '#164e68';
    const WATER_LIGHT = '#3a8ea6';
    const FOAM = '#8fd0d6';

    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const x = tx * ts, y = ty * ts;
        const t = tiles[ty * cols + tx];
        const h1 = hash(tx, ty, seed);
        const h2 = hash(tx + 17, ty - 3, seed + 9);
        const h3 = hash(tx - 5, ty + 29, seed + 21);

        if (t === TILES.GRASS) {
          ctx.fillStyle = GRASS[Math.floor(h1 * GRASS.length)];
          ctx.fillRect(x, y, ts, ts);
          // subtle checker of lighter blades
          if (h2 < 0.5) {
            ctx.fillStyle = 'rgba(255,255,255,0.028)';
            ctx.fillRect(x, y, ts, ts);
          }
          // grass details
          const ox = Math.floor(h2 * 10), oy = Math.floor(h3 * 10);
          if (h3 < 0.62) {
            ctx.fillStyle = GRASS_TUFT[Math.floor(h1 * GRASS_TUFT.length)];
            ctx.fillRect(x + 2 + ox, y + 5 + (oy % 4), 1, 3);
            ctx.fillRect(x + 4 + ox, y + 6 + (oy % 4), 1, 2);
            ctx.fillRect(x + 3 + ox, y + 7 + (oy % 4), 1, 1);
          }
          if (h2 > 0.42 && h2 < 0.58) {
            ctx.fillStyle = GRASS_TUFT[Math.floor(h1 * GRASS_TUFT.length)];
            ctx.fillRect(x + 11, y + 10, 1, 2);
            ctx.fillRect(x + 12, y + 11, 1, 1);
          }
          // tiny flowers
          if (h1 > 0.955) {
            const fx = x + 4 + Math.floor(h2 * 7), fy = y + 4 + Math.floor(h3 * 7);
            const petals = ['#f4d06f', '#ff9fb2', '#d7c6ff', '#fff2d6'];
            const pc = petals[Math.floor(h2 * petals.length)];
            ctx.fillStyle = '#224c38';
            ctx.fillRect(fx + 1, fy + 2, 1, 2);
            ctx.fillStyle = pc;
            ctx.fillRect(fx, fy + 1, 3, 1);
            ctx.fillRect(fx + 1, fy, 1, 3);
            ctx.fillStyle = '#ffe9a8';
            ctx.fillRect(fx + 1, fy + 1, 1, 1);
          } else if (h1 < 0.035) {
            // mushroom
            const mx = x + 5 + Math.floor(h2 * 5), my = y + 7;
            ctx.fillStyle = '#e8dcc8'; ctx.fillRect(mx + 1, my + 2, 1, 2);
            ctx.fillStyle = '#d6504a'; ctx.fillRect(mx, my + 1, 3, 1); ctx.fillRect(mx + 1, my, 1, 1);
            ctx.fillStyle = '#ffd7c2'; ctx.fillRect(mx + 1, my + 1, 1, 1);
          }
        } else if (t === TILES.DIRT) {
          ctx.fillStyle = DIRT[Math.floor(h1 * DIRT.length)];
          ctx.fillRect(x, y, ts, ts);
          // pebbles and scuffs
          if (h2 < 0.5) {
            ctx.fillStyle = h2 < 0.25 ? DIRT_DARK : DIRT_LIGHT;
            ctx.fillRect(x + 2 + Math.floor(h2 * 14), y + 3 + Math.floor(h3 * 10), 2, 1);
          }
          if (h3 > 0.7) {
            ctx.fillStyle = DIRT_DARK;
            ctx.fillRect(x + 2 + Math.floor(h1 * 8), y + 11, 1, 1);
            ctx.fillRect(x + 9 + Math.floor(h1 * 4), y + 4, 1, 1);
          }
          if (h1 > 0.86) {
            ctx.fillStyle = DIRT_LIGHT;
            ctx.fillRect(x + 6, y + 8, 3, 1);
            ctx.fillRect(x + 8, y + 9, 1, 1);
          }
        } else if (t === TILES.SAND) {
          ctx.fillStyle = SAND[Math.floor(h1 * SAND.length)];
          ctx.fillRect(x, y, ts, ts);
          if (h2 < 0.45) {
            ctx.fillStyle = h2 < 0.22 ? '#8f7852' : '#c9b181';
            ctx.fillRect(x + 2 + Math.floor(h3 * 12), y + 3 + Math.floor(h2 * 10), 1 + (h3 < 0.3 ? 1 : 0), 1);
          }
          if (h3 > 0.82) {
            ctx.fillStyle = '#cbb98f';
            ctx.fillRect(x + 4, y + 9, 2, 1);
          }
        } else {
          // WATER
          ctx.fillStyle = WATER[Math.floor(h1 * WATER.length)];
          ctx.fillRect(x, y, ts, ts);
          // deeper bands
          if (h2 < 0.42) {
            ctx.fillStyle = WATER_DEEP;
            const yy = y + (h3 < 0.5 ? 3 : 10);
            ctx.fillRect(x + Math.floor(h2 * 6), yy, 8, 2);
            ctx.fillRect(x + 2 + Math.floor(h2 * 5), yy + 2, 6, 1);
          }
          // ripples
          if (h3 < 0.4) {
            ctx.fillStyle = WATER_LIGHT;
            ctx.fillRect(x + 3 + Math.floor(h1 * 7), y + 4 + Math.floor(h2 * 8), 4, 1);
            ctx.fillRect(x + 4 + Math.floor(h1 * 7), y + 5 + Math.floor(h2 * 8), 2, 1);
          }
          // foam on shores
          ctx.fillStyle = FOAM;
          const foam = function (px, py) { if (hash(px + ty, py - tx, seed + 5) > 0.3) ctx.fillRect(px, py, 2, 2); };
          if (tAt(tx, ty - 1) === TILES.SAND) { for (let i = 0; i < ts; i += 4) foam(x + i, y); }
          if (tAt(tx, ty + 1) === TILES.SAND) { for (let i = 0; i < ts; i += 4) foam(x + i, y + ts - 2); }
          if (tAt(tx - 1, ty) === TILES.SAND) { for (let i = 0; i < ts; i += 4) foam(x, y + i); }
          if (tAt(tx + 1, ty) === TILES.SAND) { for (let i = 0; i < ts; i += 4) foam(x + ts - 2, y + i); }
        }
      }
    }

    // Organic fringes: dirt creeping onto neighbouring grass and wet sand at
    // the water's edge. Drawn in a second pass so details always sit on top.
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const t = tiles[ty * cols + tx];
        const x = tx * ts, y = ty * ts;
        if (t === TILES.GRASS) {
          const edges = [
            [tAt(tx, ty - 1) === TILES.DIRT, x, y, 0, 1],
            [tAt(tx, ty + 1) === TILES.DIRT, x, y + ts - 1, 0, -1],
            [tAt(tx - 1, ty) === TILES.DIRT, x, y, 1, 0],
            [tAt(tx + 1, ty) === TILES.DIRT, x + ts - 1, y, -1, 0]
          ];
          for (const e of edges) {
            if (!e[0]) continue;
            for (let i = 0; i < ts; i += 2) {
              const h = hash(tx * 31 + i + (e[2] ? 7 : 0), ty * 17 + i + (e[3] ? 3 : 0), seed + 77);
              if (h < 0.28) continue;
              const depth = 1 + Math.floor(h * 2.4);
              ctx.fillStyle = h > 0.78 ? '#7c5c40' : '#70523a';
              if (e[2] !== 0 || e[3] !== 0) {
                // vertical edge: step inwards along x
                ctx.fillRect(e[1] + (e[2] > 0 ? 0 : -1), y + i, 2, 2);
                ctx.fillRect(e[1] + e[2] * depth, y + i, 1, 2);
              } else {
                ctx.fillRect(x + i, e[1] + (e[3] > 0 ? 0 : -1), 2, 2);
                ctx.fillRect(x + i, e[1] + e[3] * depth, 2, 1);
              }
            }
          }
        } else if (t === TILES.SAND) {
          // wet rim beside water
          if (tAt(tx, ty - 1) === TILES.WATER) { ctx.fillStyle = '#8f7a55'; ctx.fillRect(x, y, ts, 2); }
          if (tAt(tx, ty + 1) === TILES.WATER) { ctx.fillStyle = '#8f7a55'; ctx.fillRect(x, y + ts - 2, ts, 2); }
          if (tAt(tx - 1, ty) === TILES.WATER) { ctx.fillStyle = '#8f7a55'; ctx.fillRect(x, y, 2, ts); }
          if (tAt(tx + 1, ty) === TILES.WATER) { ctx.fillStyle = '#8f7a55'; ctx.fillRect(x + ts - 2, y, 2, ts); }
        } else if (t === TILES.DIRT) {
          // occasional grass blades poking through dirt
          const h = hash(tx + 51, ty + 13, seed + 3);
          if (h < 0.08) {
            ctx.fillStyle = '#3a805a';
            ctx.fillRect(x + 4, y + 6, 1, 2); ctx.fillRect(x + 5, y + 7, 1, 1);
            ctx.fillRect(x + 11, y + 11, 1, 2);
          }
        }
      }
    }
    return c;
  }

  // Build all reusable sprite resources once.
  const S = {
    player: [drawRows(PLAYER_A, PLAYER_PAL), drawRows(PLAYER_B, PLAYER_PAL)],
    slime: [drawRows(SLIME_A, SLIME_PAL), drawRows(SLIME_B, SLIME_PAL)],
    bat: [drawRows(BAT_A, BAT_PAL), drawRows(BAT_B, BAT_PAL)],
    skeleton: [drawRows(SKELETON_A, SKELETON_PAL)],
    wraith: [drawRows(WRAITH_A, WRAITH_PAL), drawRows(WRAITH_B, WRAITH_PAL)],
    boss: buildBoss(),
    oaks: [buildOak(0), buildOak(1), buildOak(2)],
    pines: [buildPine(0), buildPine(1), buildPine(2)],
    rocks: [buildRock(0), buildRock(1), buildRock(2), buildRock(3)],
    bushes: [buildBush(0), buildBush(1), buildBush(2)],
    campfire: buildCampfireBase(),
    hearts: {
      full: drawRows(HEART_FULL, { '#': '#34131f', 'O': '#ff5757', 'W': '#ffd3c4' }),
      empty: drawRows(HEART_EMPTY, ICON_PALETTES.heartEmpty)
    }
  };

  const iconCache = {};
  function getHudIcon(name, palette, scale) {
    const key = name + ':' + palette + ':' + (scale || 1);
    if (!iconCache[key]) iconCache[key] = renderIcon(name, palette, scale);
    return iconCache[key];
  }

  E.Sprites = {
    S: S,
    buildBackground: buildBackground,
    getHudIcon: getHudIcon,
    renderIcon: renderIcon
  };
})(typeof window !== 'undefined' ? window : globalThis);
