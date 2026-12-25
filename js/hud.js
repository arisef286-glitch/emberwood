/* Emberwood — canvas HUD: hearts, timer, boss bar, minimap and prompts. */
(function (root) {
  'use strict';
  const E = root.Emberwood = root.Emberwood || {};
  const Config = E.Config;
  const World = E.World;
  const TILES = World.TILES;

  const MAP_SIZE = 56;
  const MAP_X = 576, MAP_Y = 296;

  function font(size, bold) {
    return (bold ? '700 ' : '400 ') + size + 'px Silkscreen, "Courier New", monospace';
  }

  function text(ctx, str, x, y, size, color, align, bold, outline) {
    ctx.font = font(size, bold);
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    if (outline !== false) {
      ctx.fillStyle = 'rgba(7, 8, 18, 0.92)';
      ctx.fillText(str, x + 1, y + 1);
      ctx.fillText(str, x - 1, y + 1);
      ctx.fillText(str, x + 1, y - 1);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function plate(ctx, x, y, w, h, alpha, border) {
    ctx.fillStyle = 'rgba(7, 9, 22, ' + (alpha == null ? 0.62 : alpha) + ')';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = border || 'rgba(255, 224, 163, 0.26)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
  }

  function buildMinimap(world) {
    const c = document.createElement('canvas');
    c.width = world.cols; c.height = world.rows;
    const m = c.getContext('2d');
    const colors = {};
    colors[TILES.GRASS] = '#2b5d44';
    colors[TILES.DIRT] = '#7a5c40';
    colors[TILES.WATER] = '#1f5f7c';
    colors[TILES.SAND] = '#a68d61';
    for (let ty = 0; ty < world.rows; ty++) {
      for (let tx = 0; tx < world.cols; tx++) {
        m.fillStyle = colors[world.tiles[ty * world.cols + tx]] || '#2b5d44';
        m.fillRect(tx, ty, 1, 1);
      }
    }
    // Darken map edges for the forest wall.
    m.fillStyle = 'rgba(8, 20, 24, 0.55)';
    m.fillRect(0, 0, world.cols, 2); m.fillRect(0, world.rows - 2, world.cols, 2);
    m.fillRect(0, 0, 2, world.rows); m.fillRect(world.cols - 2, 0, 2, world.rows);
    for (const obj of world.objects) {
      if (obj.type === 'oak' || obj.type === 'pine') {
        m.fillStyle = '#123828'; m.fillRect(obj.tx, obj.ty, 1, 1);
      } else if (obj.type === 'rock') {
        m.fillStyle = '#637088'; m.fillRect(obj.tx, obj.ty, 1, 1);
      }
    }
    return c;
  }

  function drawMinimap(ctx, S) {
    if (!S.minimap) S.minimap = buildMinimap(S.world);
    const x = MAP_X;
    // Touch play puts the dash button in the bottom-right corner, so the
    // minimap tucks up under the score plate instead.
    const y = S.touchMode ? 39 : MAP_Y;
    plate(ctx, x - 3, y - 3, MAP_SIZE + 6, MAP_SIZE + 6, 0.78);
    ctx.fillStyle = '#070812';
    ctx.fillRect(x, y, MAP_SIZE, MAP_SIZE);
    ctx.drawImage(S.minimap, x, y);
    const w = S.world;
    const px = function (wx) { return x + Math.floor(wx / Config.TILE); };
    const py = function (wy) { return y + Math.floor(wy / Config.TILE); };
    // Campfires
    for (const f of w.campfires) {
      if (f.burning) {
        ctx.fillStyle = '#ffb347';
        ctx.fillRect(px(f.x) - 1, py(f.y) - 1, 2, 2);
        ctx.fillStyle = '#fff0b8';
        ctx.fillRect(px(f.x) - 1 + Math.floor((S.fxTime * 2) % 2), py(f.y) - 1, 1, 1);
      } else {
        ctx.fillStyle = '#5d586e';
        ctx.fillRect(px(f.x), py(f.y), 1, 1);
      }
    }
    // Enemies
    for (const e of S.enemies) {
      if (e.dead) continue;
      if (e.def.isBoss) {
        ctx.fillStyle = '#1a0b12';
        ctx.fillRect(px(e.x) - 2, py(e.y) - 2, 5, 5);
        ctx.fillStyle = S.fxTime * 4 % 2 < 1 ? '#ff5b4a' : '#ffb347';
        ctx.fillRect(px(e.x) - 1, py(e.y) - 1, 3, 3);
      } else if (e.elite) {
        ctx.fillStyle = '#ffd27a';
        ctx.fillRect(px(e.x) - 1, py(e.y) - 1, 2, 2);
      } else {
        ctx.fillStyle = '#ff6b6b';
        ctx.fillRect(px(e.x), py(e.y), 2, 2);
      }
    }
    // The wanderer
    const blink = Math.floor(S.fxTime * 3) % 2 === 0;
    ctx.fillStyle = '#0b0d1c';
    ctx.fillRect(px(S.player.x) - 1, py(S.player.y) - 1, 4, 4);
    ctx.fillStyle = blink ? '#ffffff' : '#7fe8cf';
    ctx.fillRect(px(S.player.x), py(S.player.y), 2, 2);
  }

  function drawHearts(ctx, S) {
    const p = S.player;
    const max = p.maxHp;
    const low = p.hp <= 1;
    const wobble = low ? Math.round(Math.sin(S.fxTime * 9) * 0.6) : 0;
    for (let i = 0; i < max; i++) {
      const img = i < p.hp ? S.sprites.hearts.full : S.sprites.hearts.empty;
      const hx = 12 + i * 10;
      const hy = 9 + (i < p.hp ? wobble : 0);
      ctx.fillStyle = 'rgba(7, 8, 18, 0.72)';
      ctx.fillRect(hx - 1, hy - 1, 10, 10);
      ctx.drawImage(img, hx, hy);
    }
  }

  function drawTopLeft(ctx, S) {
    drawHearts(ctx, S);
    const y = 22;
    text(ctx, 'LV ' + S.level, 12, y + 5, 7, '#ffe0a3', 'left', true);
    const bx = 48, by = y + 2, bw = 80, bh = 6;
    ctx.fillStyle = '#070812'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#262340'; ctx.fillRect(bx, by, bw, bh);
    const k = Config.clamp(S.xp / S.xpNeed, 0, 1);
    if (k > 0) {
      ctx.fillStyle = '#4fc8b4'; ctx.fillRect(bx, by, Math.max(1, Math.round((bw - 2) * k)), bh);
      ctx.fillStyle = '#9af3df'; ctx.fillRect(bx, by, Math.max(1, Math.round((bw - 2) * k)), 2);
      ctx.fillStyle = '#e1fff8'; ctx.fillRect(bx + Math.max(0, Math.round((bw - 2) * k) - 2), by, 2, bh);
    }
    text(ctx, S.xp + ' / ' + S.xpNeed, bx + bw + 5, y + 5, 6, '#b9afcd', 'left', false);
  }

  function drawTopCenter(ctx, S) {
    const px = 238, py = 5, pw = 164, ph = 28;
    plate(ctx, px, py, pw, ph, 0.62);
    const urgent = S.timeLeft <= 20 && S.mode === 'playing';
    const timerColor = urgent ? (Math.sin(S.fxTime * 8) > 0 ? '#ffb38f' : '#ffe0a3') : '#ffe0a3';
    const label = 'DAWN IN ' + Config.formatTime(S.timeLeft);
    text(ctx, label, 320, py + 10, 10, timerColor, 'center', true);
    const waveName = Config.WAVE_NAMES[Math.max(0, Math.min(8, S.wave - 1))];
    text(ctx, 'WAVE ' + S.wave + ' · ' + waveName.toUpperCase(), 320, py + 22, 6, '#c9bcd8', 'center', false, false);

    // Boss bar
    if (S.boss && !S.boss.dead) {
      const b = S.boss;
      const bx = 220, by = 42, bw = 200, bh = 7;
      text(ctx, b.name.toUpperCase() + (b.enraged ? ' · ENRAGED' : ''), 320, 37, 7, b.enraged ? '#ff9a6e' : '#ffd0a6', 'center', true);
      ctx.fillStyle = '#070812'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
      ctx.fillStyle = '#2c1a2d'; ctx.fillRect(bx, by, bw, bh);
      const k = Config.clamp(b.hp / b.maxHp, 0, 1);
      const fw = Math.round(bw * k);
      ctx.fillStyle = b.enraged ? '#ff5a3c' : '#ff9a4d';
      ctx.fillRect(bx, by, fw, bh);
      ctx.fillStyle = b.enraged ? '#ffd08a' : '#ffe0a3';
      ctx.fillRect(bx, by, fw, 2);
      // phase notch at 50%
      ctx.fillStyle = 'rgba(7, 8, 18, 0.75)';
      ctx.fillRect(bx + Math.floor(bw / 2), by, 1, bh);
      ctx.fillStyle = 'rgba(255, 224, 163, 0.35)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, 1); ctx.fillRect(bx - 2, by + bh + 1, bw + 4, 1);
    }
  }

  function drawTopRight(ctx, S) {
    const best = S.best || 0;
    plate(ctx, 506, 5, 126, 28, 0.62);
    text(ctx, 'SCORE ' + E.Engine.scorePreview(S), 626, 14, 8, '#ffd27a', 'right', true);
    text(ctx, 'KILLS ' + S.kills + ' · BEST ' + best, 626, 25, 6, '#c9bcd8', 'right', false, false);
  }

  function drawDash(ctx, S) {
    if (S.touchMode) return; // the on-screen DASH button takes its place
    const icon = E.Sprites.getHudIcon('wind', 'wind', 2);
    plate(ctx, 8, 324, 102, 28, 0.62);
    ctx.drawImage(icon, 12, 329);
    const p = S.player;
    const ready = p.dashCd <= 0;
    text(ctx, 'DASH', 35, 333, 7, ready ? '#d9f7ff' : '#9b91b4', 'left', true, false);
    const bx = 35, by = 340, bw = 52, bh = 5;
    ctx.fillStyle = '#070812'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#25213d'; ctx.fillRect(bx, by, bw, bh);
    const k = ready ? 1 : 1 - p.dashCd / (p.dashCdMax || 1);
    const fw = Math.round(bw * Config.clamp(k, 0, 1));
    if (fw > 0) {
      ctx.fillStyle = ready ? '#68d8c2' : '#8a7ba8';
      ctx.fillRect(bx, by, fw, bh);
      ctx.fillStyle = ready ? '#c9fff4' : '#b6a9cd';
      ctx.fillRect(bx, by, fw, 1);
    }
    text(ctx, ready ? 'READY' : p.dashCd.toFixed(1) + 's', 91, 343, 5, ready ? '#8fe6d2' : '#9b91b4', 'left', false, false);
  }

  function drawPrompt(ctx, S) {
    if (S.touchMode || S.mode !== 'playing') return;
    const p = S.player;
    if (p.hp >= p.maxHp) return;
    // nearest lit fire within reach
    let near = false;
    for (const f of S.world.campfires) {
      if (f.burning && Math.hypot(f.x - p.x, f.y - 4 - p.y) < 46) { near = true; break; }
    }
    if (!near) return;
    const msg = 'E — REST AT CAMPFIRE  +2';
    ctx.font = font(7, true);
    const tw = Math.ceil(ctx.measureText(msg).width) + 16;
    const x = Math.round(320 - tw / 2), y = 333;
    plate(ctx, x, y - 9, tw, 18, 0.78, Math.sin(S.fxTime * 6) > 0 ? 'rgba(255, 203, 107, 0.85)' : 'rgba(255, 203, 107, 0.35)');
    text(ctx, msg, 320, y, 7, '#ffe0a3', 'center', true, false);
  }

  function drawBanner(ctx, S) {
    const b = S.banner;
    if (!b) return;
    const age = b.maxLife - b.life;
    const appear = Math.min(1, age / 0.25);
    const vanish = Math.min(1, b.life / 0.35);
    const alpha = Math.max(0, Math.min(appear, vanish));
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const rise = Math.round((1 - Math.min(1, age / 0.25)) * 6);
    const y = 78 - rise;
    ctx.fillStyle = 'rgba(7, 9, 22, 0.55)';
    ctx.fillRect(196, y - 16, 248, 36);
    ctx.fillStyle = 'rgba(255, 224, 163, 0.25)';
    ctx.fillRect(196, y - 16, 248, 1); ctx.fillRect(196, y + 19, 248, 1);
    text(ctx, b.text, 320, y - 4, 14, b.color, 'center', true, true);
    if (b.sub) text(ctx, b.sub, 320, y + 11, 7, '#eadfcd', 'center', false, false);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawCrosshair(ctx, S, camX, camY) {
    if (S.touchMode || S.mode !== 'playing' || S.player.dead) return;
    let x, y;
    if (S.input.mouseActive && !S.input.autoAim) {
      x = Math.round(S.input.mouseSX); y = Math.round(S.input.mouseSY);
    } else {
      x = Math.round(S.player.aimX - camX); y = Math.round(S.player.aimY - camY);
    }
    x = Config.clamp(x, 4, Config.VIEW.W - 5);
    y = Config.clamp(y, 4, Config.VIEW.H - 5);
    ctx.fillStyle = 'rgba(7, 8, 18, 0.9)';
    ctx.fillRect(x - 5, y - 1, 3, 3); ctx.fillRect(x + 3, y - 1, 3, 3);
    ctx.fillRect(x - 1, y - 5, 3, 3); ctx.fillRect(x - 1, y + 3, 3, 3);
    ctx.fillStyle = '#ffe6a6';
    ctx.fillRect(x - 5, y, 3, 1); ctx.fillRect(x + 3, y, 3, 1);
    ctx.fillRect(x, y - 5, 1, 3); ctx.fillRect(x, y + 3, 1, 3);
    ctx.fillRect(x, y, 1, 1);
  }

  function drawBossPointer(ctx, S, camX, camY) {
    const b = S.boss;
    if (!b || b.dead || S.mode !== 'playing') return;
    const sx = b.x - camX, sy = b.y - camY;
    if (sx > 12 && sx < 628 && sy > 12 && sy < 348) return;
    const x = Config.clamp(sx, 16, 624), y = Config.clamp(sy, 64, 326);
    const pulse = Math.sin(S.fxTime * 8) > 0;
    ctx.fillStyle = '#0b0c1c';
    ctx.fillRect(x - 5, y - 1, 10, 2); ctx.fillRect(x - 1, y - 5, 2, 10);
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = pulse ? '#ffb347' : '#ff6b4a';
    ctx.fillRect(x - 3, y, 6, 1); ctx.fillRect(x, y - 3, 1, 6);
    ctx.fillRect(x - 1, y - 1, 2, 2);
    text(ctx, pulse ? 'STAG' : '!', x, y - 10, 6, '#ffb38f', 'center', true, true);
  }

  function drawHud(ctx, S, camX, camY) {
    const mode = S.mode;
    if (mode === 'title') return;
    if (mode === 'gameover' || mode === 'victory') return;
    drawTopLeft(ctx, S);
    drawTopCenter(ctx, S);
    drawTopRight(ctx, S);
    drawDash(ctx, S);
    drawMinimap(ctx, S);
    drawPrompt(ctx, S);
    drawBanner(ctx, S);
    drawBossPointer(ctx, S, camX, camY);
    drawCrosshair(ctx, S, camX, camY);
  }

  E.HUD = { drawHud: drawHud, text: text, font: font, plate: plate };
})(typeof window !== 'undefined' ? window : globalThis);
