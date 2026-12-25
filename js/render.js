/* Emberwood — world renderer: pixel sprites, lighting, particles and effects. */
(function (root) {
  'use strict';
  const E = root.Emberwood = root.Emberwood || {};
  const Config = E.Config;
  const World = E.World;
  const Sprites = E.Sprites;
  const VIEW = Config.VIEW;
  const TILE = Config.TILE;
  const TAU = Math.PI * 2;

  const Renderer = {};
  const tintCache = new WeakMap();
  let lightCanvas = null, lightCtx = null;

  function init(S) {
    S.sprites = Sprites.S;
    S.bg = Sprites.buildBackground(S.world);
    S.minimap = null;
    const fr = World.mulberry32((S.seed ^ 0x5f15e5) >>> 0);
    S.fireflies = [];
    for (let i = 0; i < 46; i++) {
      S.fireflies.push({
        x: 44 + fr() * (S.world.width - 88), y: 44 + fr() * (S.world.height - 88),
        phase: fr() * TAU, speed: 0.5 + fr() * 0.9, amp: 6 + fr() * 14, hue: fr() < 0.3 ? '#b9f5ff' : '#ffe08a'
      });
    }
  }
  Renderer.init = init;

  function tinted(img, color) {
    let m = tintCache.get(img);
    if (!m) { m = {}; tintCache.set(img, m); }
    if (!m[color]) {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = false;
      x.drawImage(img, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = color;
      x.fillRect(0, 0, c.width, c.height);
      m[color] = c;
    }
    return m[color];
  }

  // Draws a sprite plus optional coloured silhouettes (hit flash, slow, elite).
  function drawSprite(ctx, img, dx, dy, opt) {
    opt = opt || {};
    const x = Math.round(dx), y = Math.round(dy);
    const alpha = opt.alpha == null ? 1 : opt.alpha;
    const scale = opt.scale || 1;
    const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
    if (opt.tints) {
      for (const t of opt.tints) {
        if (!t || t.front || t.alpha <= 0.02) continue;
        ctx.globalAlpha = Math.min(1, t.alpha) * alpha;
        ctx.drawImage(tinted(img, t.color), x, y, w, h);
      }
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, x, y, w, h);
    if (opt.tints) {
      for (const t of opt.tints) {
        if (!t || !t.front || t.alpha <= 0.02) continue;
        ctx.globalAlpha = Math.min(1, t.alpha) * alpha;
        ctx.drawImage(tinted(img, t.color), x, y, w, h);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawObjSprite(ctx, obj, x, y, opt) {
    drawSprite(ctx, obj.canvas, x - obj.anchorX, y - obj.anchorY, opt || {});
  }

  function shadow(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(4, 6, 16, ' + (alpha == null ? 0.36 : alpha) + ')';
    const rx = Math.round(x), ry = Math.round(y);
    ctx.fillRect(rx - w / 2 + 2, ry - h / 2, w - 4, h);
    ctx.fillRect(rx - w / 2, ry - h / 2 + 1, w, Math.max(1, h - 2));
  }

  function drawFlame(ctx, f, sx, sy, t) {
    const x = Math.round(sx), y = Math.round(sy - 8);
    if (f.burning) {
      const fl = Math.sin(t * 11 + f.flicker * 3);
      const fl2 = Math.sin(t * 16 + f.flicker * 5);
      // fat outer tongue
      ctx.fillStyle = '#ff5a2f';
      ctx.fillRect(x - 6, y - 8, 12, 8);
      ctx.fillRect(x - 5 + Math.round(fl), y - 13, 10, 6);
      ctx.fillRect(x - 4 + Math.round(fl * 1.6), y - 18 - (fl2 > 0 ? 1 : 0), 7, 6);
      ctx.fillRect(x - 2 + Math.round(fl2), y - 23, 4, 5);
      ctx.fillRect(x - 1 + Math.round(fl2 * 1.5), y - 26, 2, 4);
      // warm middle
      ctx.fillStyle = '#ff9a3d';
      ctx.fillRect(x - 5, y - 7, 10, 7);
      ctx.fillRect(x - 3 + Math.round(fl2 * 0.8), y - 13, 7, 7);
      ctx.fillRect(x - 2 + Math.round(fl), y - 18, 4, 6);
      ctx.fillRect(x - 1 + Math.round(fl2), y - 21, 2, 4);
      // hot core
      ctx.fillStyle = '#ffe38a';
      ctx.fillRect(x - 3, y - 6, 7, 6);
      ctx.fillRect(x - 2 + Math.round(fl * 0.5), y - 11, 4, 6);
      ctx.fillRect(x - 1, y - 15, 2, 5);
      ctx.fillStyle = '#fff3c9';
      ctx.fillRect(x - 2, y - 5, 4, 4);
      ctx.fillRect(x - 1, y - 9, 2, 3);
      // stray sparks
      if (fl2 > 0.35) { ctx.fillStyle = '#ffb347'; ctx.fillRect(x + 4, y - 22, 1, 2); }
      if (fl < -0.4) { ctx.fillStyle = '#ffd66b'; ctx.fillRect(x - 5, y - 19, 1, 1); }
    } else {
      // Died-down fire: dark embers and a faint wisp of smoke.
      ctx.fillStyle = '#2a2233'; ctx.fillRect(x - 4, y - 5, 8, 4);
      ctx.fillStyle = '#433a4d'; ctx.fillRect(x - 3, y - 6, 4, 1);
      const drift = Math.round(Math.sin(t * 1.3 + f.flicker) * 2);
      ctx.fillStyle = 'rgba(160, 152, 170, 0.35)';
      ctx.fillRect(x - 1 + drift, y - 11, 2, 2);
      ctx.fillRect(x + drift, y - 16, 1, 3);
      ctx.fillStyle = 'rgba(160, 152, 170, 0.2)';
      ctx.fillRect(x - 1 + drift * 2, y - 22, 2, 2);
    }
  }

  function drawObject(ctx, S, o, camX, camY, t) {
    const sp = S.sprites;
    const x = o.x - camX, y = o.y - camY;
    if (o.type === 'oak') { drawObjSprite(ctx, sp.oaks[o.variant % 3], x, y, {}); return; }
    if (o.type === 'pine') { drawObjSprite(ctx, sp.pines[o.variant % 3], x, y, {}); return; }
    if (o.type === 'rock') { shadow(ctx, x, y, 16, 3, 0.3); drawObjSprite(ctx, sp.rocks[o.variant % 4], x, y, {}); return; }
    if (o.type === 'bush') { drawObjSprite(ctx, sp.bushes[o.variant % 3], x, y, {}); return; }
    if (o.type === 'campfire') {
      shadow(ctx, x, y - 2, 24, 6, 0.34);
      drawObjSprite(ctx, sp.campfire, x, y, {});
      drawFlame(ctx, o, x, y, t);
    }
  }

  function drawEnemy(ctx, S, e, camX, camY, t) {
    const sp = S.sprites;
    const sx = e.x - camX, sy = e.y - camY;
    if (sx < -70 || sx > VIEW.W + 70 || sy < -80 || sy > VIEW.H + 80) return;
    let img, bottom = 6, scale = e.elite ? 1.17 : 1;
    if (e.type === 'slime') {
      const high = Math.abs(Math.sin(e.anim * 3.3 + e.hopPhase)) > 0.5;
      img = sp.slime[high ? 0 : 1];
    } else if (e.type === 'bat') {
      img = sp.bat[Math.floor(e.anim * 11 + e.wobblePhase) % 2];
      bottom = 6;
    } else if (e.type === 'skeleton') {
      img = sp.skeleton[0]; bottom = 8;
      const step = Math.sin(e.anim * 6) * 1;
      img = null; // handled below with a 1px bob instead of a scaled sprite
      shadow(ctx, Math.round(sx), Math.round(sy + 8), 13, 4, 0.34);
      drawSprite(ctx, sp.skeleton[0], Math.round(sx) - 8, Math.round(sy) - 9 + Math.round(step), {
        scale: scale, tints: [
          { color: '#6fc8ff', alpha: e.slowT > 0 ? 0.26 : 0, front: true },
          { color: '#ffffff', alpha: e.flash * 9, front: true }
        ]
      });
      return;
    } else if (e.type === 'wraith') {
      img = sp.wraith[Math.floor(e.anim * 5 + e.wobblePhase) % 2]; bottom = 9;
    } else {
      const b = sp.boss;
      img = b.canvas; bottom = 9;
      shadow(ctx, Math.round(sx), Math.round(sy + 9), 30 * scale, 7, 0.42);
      let dx = Math.round(sx - (img.width * scale) / 2);
      let dy = Math.round(sy + bottom - img.height * scale);
      if (e.windup > 0) { dx += Math.round(Math.sin(e.anim * 65) * 1.4); dy += Math.round(Math.cos(e.anim * 58)); }
      // Enraged ember aura + elite glow
      if (e.enraged) drawSprite(ctx, img, dx, dy, { scale: scale, alpha: 0.22 + 0.1 * Math.sin(t * 10), tints: [{ color: '#ff4a2f', alpha: 0.9 }] });
      drawSprite(ctx, img, dx, dy, {
        scale: scale, alpha: e.slowT > 0 ? 0.94 : 1,
        tints: [
          { color: '#6fc8ff', alpha: e.slowT > 0 ? 0.3 : 0, front: true },
          { color: '#ffffff', alpha: e.flash * 9, front: true }
        ]
      });
      return;
    }
    const flyBob = (e.type === 'bat' || e.type === 'wraith') ? Math.round(Math.sin(e.anim * 4 + e.wobblePhase) * 1.5) : 0;
    const bob = (e.type === 'bat') ? flyBob : 0;
    shadow(ctx, Math.round(sx), Math.round(sy + bottom), 13, 3, e.def.flying ? 0.2 : 0.34);
    const dw = Math.round(img.width * scale), dh = Math.round(img.height * scale);
    const dx = Math.round(sx - dw / 2), dy = Math.round(sy + bottom - dh) + bob;
    if (e.elite) {
      ctx.globalAlpha = 0.55 + 0.2 * Math.sin(t * 6 + e.id);
      ctx.drawImage(tinted(img, '#ffd27a'), dx - 1, dy, dw, dh);
      ctx.globalAlpha = 1;
    }
    drawSprite(ctx, img, dx, dy, {
      scale: scale,
      tints: [
        { color: '#6fc8ff', alpha: e.slowT > 0 ? 0.34 : 0, front: true },
        { color: '#ffffff', alpha: e.flash * 9, front: true }
      ]
    });
    if (e.elite) {
      // tiny gold crown ticks
      const cxp = Math.round(sx), cyp = dy - 4;
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(cxp - 4, cyp, 2, 3); ctx.fillRect(cxp - 1, cyp - 2, 2, 5); ctx.fillRect(cxp + 2, cyp, 2, 3);
    }
  }

  function drawPlayer(ctx, S, camX, camY, t) {
    const p = S.player, sp = S.sprites;
    const px = Math.round(p.x - camX), py = Math.round(p.y - camY);
    const frame = (p.moving && p.dashT <= 0) ? Math.floor(p.walkT * 9) % 2 : 0;
    const invulnBlink = p.invuln > 0 && p.hurtFlash <= 0 && p.dashT <= 0 && S.mode === 'playing';
    const alpha = invulnBlink ? (Math.sin(p.invuln * 38) > -0.2 ? 1 : 0.55) : 1;
    shadow(ctx, px, py + 6, 13, 4, 0.38);
    drawSprite(ctx, sp.player[frame], px - 8, py - 8, {
      alpha: alpha,
      tints: [
        { color: '#ff4d4d', alpha: p.dashT > 0 ? 0.3 : 0 },
        { color: '#ff4d4d', alpha: p.hurtFlash * 2.4, front: true }
      ]
    });
    // Little lantern spark at the wanderer's side.
    const lx = px + p.face * 7, ly = py - 1 + Math.round(Math.sin(t * 4) * 0.5);
    ctx.fillStyle = 'rgba(255, 179, 71, 0.28)'; ctx.fillRect(lx - 2, ly - 2, 5, 5);
    ctx.fillStyle = '#ffd27a'; ctx.fillRect(lx, ly, 1, 1);
  }

  function drawGhost(ctx, S, g, camX, camY) {
    const img = S.sprites.player[g.frame % 2];
    const k = g.life / g.maxLife;
    drawSprite(ctx, img, Math.round(g.x - camX) - 8, Math.round(g.y - camY) - 8, {
      alpha: k * 0.42, tints: [{ color: '#8fe6d2', alpha: 1, front: true }]
    });
  }

  function drawAura(ctx, S, camX, camY, t) {
    const st = S.stats, p = S.player;
    if (st.auraLevel <= 0 || S.mode === 'title') return;
    const x = p.x - camX, y = p.y - camY, r = st.auraRadius;
    const g = ctx.createRadialGradient(x, y, r * 0.25, x, y, r);
    g.addColorStop(0, 'rgba(255, 120, 50, 0.0)');
    g.addColorStop(0.72, 'rgba(255, 120, 50, 0.05)');
    g.addColorStop(1, 'rgba(255, 150, 60, 0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = 'rgba(255, 170, 90, 0.55)';
    const dots = 10 + st.auraLevel * 2;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * TAU + t * 0.8;
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r * 0.78);
      const s = (i + Math.floor(t * 7)) % 4 === 0 ? 2 : 1;
      ctx.fillRect(px, py, s, s);
    }
  }

  function visibleTiles(camX, camY) {
    const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(Config.WORLD_TILES - 1, Math.ceil((camX + VIEW.W) / TILE));
    const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(Config.WORLD_TILES - 1, Math.ceil((camY + VIEW.H) / TILE));
    return { x0: x0, x1: x1, y0: y0, y1: y1 };
  }

  function drawWaterSparkle(ctx, S, camX, camY, t) {
    const v = visibleTiles(camX, camY);
    const w = S.world;
    for (let ty = v.y0; ty <= v.y1; ty++) {
      for (let tx = v.x0; tx <= v.x1; tx++) {
        if (w.tiles[ty * w.cols + tx] !== World.TILES.WATER) continue;
        const h = World.hash2(tx, ty, w.seed + 41);
        const ph = t * (1.4 + h) + h * 20;
        if (Math.sin(ph) < 0.72) continue;
        const x = tx * TILE - camX + 3 + Math.floor(h * 8);
        const y = ty * TILE - camY + 4 + Math.floor(World.hash2(tx + 3, ty, w.seed + 9) * 8);
        ctx.fillStyle = '#7fc8d6';
        ctx.fillRect(x, y, 4, 1);
        ctx.fillStyle = 'rgba(190, 235, 240, 0.6)';
        ctx.fillRect(x + 1, y, 2, 1);
      }
    }
  }

  function drawFireflies(ctx, S, camX, camY, t) {
    if (!S.fireflies) return;
    // Only some flies are lit at any moment, and they cluster near the view.
    for (let i = 0; i < S.fireflies.length; i++) {
      const f = S.fireflies[i];
      const x = f.x + Math.cos(t * f.speed + f.phase) * f.amp;
      const y = f.y + Math.sin(t * f.speed * 0.8 + f.phase * 1.7) * f.amp * 0.6;
      const sx = Math.round(x - camX), sy = Math.round(y - camY);
      if (sx < -4 || sx > VIEW.W + 4 || sy < -4 || sy > VIEW.H + 4) continue;
      // Keep the clearing around the opening campfire from feeling cluttered.
      const px = sx, py = sy;
      const glow = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.3 + f.speed) + f.phase * 3), 3);
      if (glow < 0.12) continue;
      ctx.globalAlpha = glow * 0.25;
      ctx.fillStyle = f.hue;
      ctx.fillRect(px - 2, py - 2, 5, 5);
      ctx.globalAlpha = glow;
      ctx.fillRect(px, py, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------------
  // Lighting / atmosphere
  // ---------------------------------------------------------------------------
  function cutLight(x, y, r, strength) {
    const g = lightCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
    g.addColorStop(0.48, 'rgba(0,0,0,' + (strength * 0.78) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = g;
    lightCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function drawAtmosphere(ctx, S, camX, camY, t) {
    if (!lightCanvas) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = VIEW.W; lightCanvas.height = VIEW.H;
      lightCtx = lightCanvas.getContext('2d');
    }
    const p = S.player, world = S.world;
    let dark = 0.63;
    let dawn = 0;
    if (S.mode === 'title') {
      dark = 0.54;
    } else if (S.mode === 'victory') {
      dark = 0;
      dawn = 1;
    } else {
      dawn = Config.clamp((S.aliveTime - Config.DAWN_START) / (Config.RUN_TIME - Config.DAWN_START), 0, 1);
      dark = 0.64 * (1 - dawn * dawn);
      if (S.mode === 'dying') dark = Math.min(0.82, dark + 0.16);
    }

    if (dark > 0.01) {
      lightCtx.globalCompositeOperation = 'source-over';
      lightCtx.clearRect(0, 0, VIEW.W, VIEW.H);
      lightCtx.fillStyle = 'rgba(7, 9, 30, ' + dark + ')';
      lightCtx.fillRect(0, 0, VIEW.W, VIEW.H);
      lightCtx.globalCompositeOperation = 'destination-out';
      const px = p.x - camX, py = p.y - 2 - camY;
      let pr = S.mode === 'title' ? 168 : 152;
      let ps = 1;
      if (S.mode === 'dying') { const k = Config.clamp(S.endTimer / 1.35, 0, 1); pr *= 0.35 + 0.65 * k; ps = 0.5 + 0.5 * k; }
      if (S.mode === 'playing' || S.mode === 'title') pr += Math.sin(t * 2.6) * 4;
      cutLight(px, py - 4, pr, ps);
      for (const f of world.campfires) {
        if (!f.burning) continue;
        const fx = f.x - camX, fy = f.y - 9 - camY;
        if (fx < -140 || fx > VIEW.W + 140 || fy < -140 || fy > VIEW.H + 140) continue;
        const fr = (S.mode === 'title' ? 122 : 108) + Math.sin(t * 10 + f.flicker * 3) * 6 + Math.sin(t * 23 + f.flicker) * 2;
        cutLight(fx, fy, fr, 0.98);
      }
      // Projectiles act like tiny moving lanterns.
      if (S.mode === 'playing' || S.mode === 'dying') {
        for (const prj of S.projectiles) {
          if (prj.owner !== 'player') continue;
          const lx = prj.x - camX, ly = prj.y - camY;
          if (lx < -30 || lx > VIEW.W + 30 || ly < -30 || ly > VIEW.H + 30) continue;
          cutLight(lx, ly, prj.slow ? 26 : 22, 0.85);
        }
      }
      lightCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(lightCanvas, 0, 0);
    }

    // Warm dawn light spilling in from the top of the screen.
    if (dawn > 0) {
      const k = S.mode === 'victory' ? 1 : dawn;
      const g = ctx.createLinearGradient(0, 0, 0, VIEW.H);
      g.addColorStop(0, 'rgba(255, 152, 86, ' + (S.mode === 'victory' ? 0.5 : 0.3 * k) + ')');
      g.addColorStop(0.5, 'rgba(255, 140, 96, ' + (S.mode === 'victory' ? 0.14 : 0.07 * k) + ')');
      g.addColorStop(1, 'rgba(90, 60, 120, ' + (S.mode === 'victory' ? 0.06 : 0.03 * k) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    }
    if (S.mode === 'victory') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sx = 320, sy = 112;
      const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 250);
      halo.addColorStop(0, 'rgba(255, 214, 140, 0.62)');
      halo.addColorStop(0.35, 'rgba(255, 160, 90, 0.24)');
      halo.addColorStop(1, 'rgba(255, 130, 80, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, VIEW.W, VIEW.H);
      // stepped pixel sun
      ctx.fillStyle = '#ffe8b0';
      const rows = [[-20, 40], [-28, 56], [-32, 64], [-34, 68]];
      for (let i = 0; i < rows.length; i++) ctx.fillRect(sx + rows[i][0], sy - 26 + i * 7, rows[i][1], 8);
      ctx.restore();
    }

    // Low-health pulse
    if (S.mode === 'playing' && p.hp <= 1) {
      const a = 0.16 + 0.08 * Math.sin(t * 7);
      const g = ctx.createRadialGradient(320, 180, 110, 320, 180, 380);
      g.addColorStop(0, 'rgba(190, 30, 45, 0)');
      g.addColorStop(1, 'rgba(190, 30, 45, ' + a + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    }
    // Hurt flash
    if (S.hurtFlash > 0.01) {
      const g = ctx.createRadialGradient(320, 180, 110, 320, 180, 390);
      g.addColorStop(0, 'rgba(255, 50, 60, 0)');
      g.addColorStop(1, 'rgba(255, 50, 60, ' + (S.hurtFlash * 0.46) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    }
    if (S.warmFlash > 0.01) {
      ctx.fillStyle = 'rgba(255, 174, 96, ' + (S.warmFlash * 0.2) + ')';
      ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    }
  }

  // ---------------------------------------------------------------------------
  // Post-light layers: orbs, bolts, glow particles, texts
  // ---------------------------------------------------------------------------
  function drawOrbs(ctx, S, camX, camY, t) {
    ctx.save();
    for (const o of S.orbs) {
      const x = Math.round(o.x - camX), y = Math.round(o.y - camY);
      if (x < -10 || x > VIEW.W + 10 || y < -10 || y > VIEW.H + 10) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 6 + o.phase);
      const col = o.size >= 4 ? '#8ff5ef' : (o.size === 3 ? '#ffb38f' : '#ffd27a');
      const s = o.size;
      ctx.globalAlpha = 0.16 + pulse * 0.12;
      ctx.fillStyle = col;
      ctx.fillRect(x - s * 2, y - s * 2, s * 4, s * 4);
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.fillRect(x - s, y - 1, s * 2, 2);
      ctx.fillRect(x - 1, y - s, 2, s * 2);
      ctx.fillStyle = '#fff7df';
      ctx.fillRect(x - 1, y - 1, 2, 2);
      if (s >= 3) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        const arm = 2 + Math.round(pulse * 2);
        ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
        ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
      }
    }
    ctx.restore();
  }

  function drawProjectiles(ctx, S, camX, camY, t) {
    ctx.save();
    for (const pr of S.projectiles) {
      const x = pr.x - camX, y = pr.y - camY;
      if (x < -20 || x > VIEW.W + 20 || y < -20 || y > VIEW.H + 20) continue;
      const a = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.rotate(a);
      if (pr.owner === 'player') {
        const col = pr.slow ? '#a9f1ff' : '#ffc35c';
        // pixel glow
        ctx.fillStyle = pr.slow ? 'rgba(120, 220, 255, 0.18)' : 'rgba(255, 170, 70, 0.18)';
        ctx.fillRect(-10, -6, 18, 12);
        ctx.fillStyle = col;
        ctx.fillRect(-7, -2, 9, 4);
        ctx.fillStyle = pr.crit ? '#fff7c2' : '#ffe6a6';
        ctx.fillRect(-3, -1, 8, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(3, -1, 3, 2);
        // trailing sparks
        ctx.fillStyle = col;
        ctx.fillRect(-11 - Math.round((t * 40 + pr.x) % 3), 1, 2, 1);
        ctx.fillRect(-13, -2 - Math.round((t * 30) % 2), 1, 1);
      } else {
        ctx.fillStyle = 'rgba(240, 230, 205, 0.16)';
        ctx.fillRect(-8, -5, 16, 10);
        ctx.fillStyle = '#1d1a29';
        ctx.fillRect(-6, -2, 12, 4);
        ctx.fillStyle = '#e8e0c8';
        ctx.fillRect(-5, -1, 10, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-6, -2, 2, 4); ctx.fillRect(4, -2, 2, 4);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawParticles(ctx, S, camX, camY, glowPass) {
    if (glowPass) ctx.save();
    for (let i = 0; i < S.particles.length; i++) {
      const q = S.particles[i];
      if (!!q.glow !== glowPass) continue;
      const x = Math.round(q.x - camX), y = Math.round(q.y - camY);
      if (x < -12 || x > VIEW.W + 12 || y < -12 || y > VIEW.H + 12) continue;
      const k = Config.clamp(q.life / q.maxLife, 0, 1);
      const s = q.shrink ? Math.max(1, Math.round(q.size * (0.45 + 0.55 * k))) : q.size;
      if (glowPass) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k * 0.22;
        ctx.fillStyle = q.color;
        ctx.fillRect(x - s, y - s, s * 3, s * 3);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, k * 1.15);
        ctx.fillRect(x, y, s, s);
      } else {
        ctx.globalAlpha = Math.min(1, k * 1.3);
        ctx.fillStyle = q.color;
        ctx.fillRect(x, y, s, s);
      }
    }
    ctx.globalAlpha = 1;
    if (glowPass) ctx.restore();
  }

  function drawTexts(ctx, S, camX, camY) {
    for (const tx of S.texts) {
      const x = Math.round(tx.x - camX), y = Math.round(tx.y - camY);
      if (x < -40 || x > VIEW.W + 40 || y < -20 || y > VIEW.H + 20) continue;
      const k = Config.clamp(tx.life / tx.maxLife, 0, 1);
      ctx.globalAlpha = Math.min(1, k * 1.7);
      E.HUD.text(ctx, tx.text, x, y, tx.size, tx.color, 'center', true, true);
    }
    ctx.globalAlpha = 1;
  }

  function drawBossTelegraph(ctx, S, camX, camY, t) {
    const b = S.boss;
    if (!b || b.dead || S.mode !== 'playing') return;
    if (b.windup > 0) {
      const bx = b.x - camX, by = b.y - camY;
      const blink = Math.sin(t * 34) > 0;
      ctx.fillStyle = blink ? 'rgba(255, 96, 70, 0.88)' : 'rgba(255, 180, 110, 0.55)';
      for (let d = 26; d <= 112; d += 15) {
        const cxp = Math.round(bx + b.chargeX * d), cyp = Math.round(by + b.chargeY * d);
        const px = Math.round(-b.chargeY * 5), py = Math.round(b.chargeX * 5);
        ctx.fillRect(cxp - 1, cyp - 2, 3, 4);
        ctx.fillRect(cxp - 2 + px, cyp - 2 + py, 1, 1);
        ctx.fillRect(cxp - 2 - px, cyp - 2 - py, 1, 1);
        ctx.fillRect(cxp + px, cyp + 2 + py, 1, 1);
        ctx.fillRect(cxp - px, cyp + 2 - py, 1, 1);
      }
    }
    // Off-screen cars? No — just a tiny health pip when charging.
  }

  Renderer.draw = function (ctx, S) {
    if (!S.bg || !S.sprites) init(S);
    ctx.imageSmoothingEnabled = false;
    const t = S.fxTime;
    let shx = 0, shy = 0;
    if (S.shake > 0.3) {
      shx = Math.round(Math.sin(t * 121) * S.shake * 0.75);
      shy = Math.round(Math.cos(t * 97) * S.shake * 0.55);
    }
    const camX = Math.round(S.cam.x) + shx;
    const camY = Math.round(S.cam.y) + shy;

    ctx.fillStyle = '#080a18';
    ctx.fillRect(0, 0, VIEW.W, VIEW.H);
    ctx.drawImage(S.bg, -camX, -camY);
    drawWaterSparkle(ctx, S, camX, camY, t);

    if (S.mode !== 'title' || true) drawAura(ctx, S, camX, camY, t);

    // Build a Y-sorted list of everything standing in the world.
    const list = [];
    const objects = S.world.objects;
    for (let i = 0; i < objects.length; i++) {
      const o = objects[i];
      if (o.x < camX - 64 || o.x > camX + VIEW.W + 64 || o.y < camY - 80 || o.y > camY + VIEW.H + 56) continue;
      list.push({ y: o.sortY, kind: 0, ref: o });
    }
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.dead) continue;
      if (e.x < camX - 70 || e.x > camX + VIEW.W + 70 || e.y < camY - 80 || e.y > camY + VIEW.H + 90) continue;
      list.push({ y: e.y + (e.def.isBoss ? 9 : 6), kind: 1, ref: e });
    }
    for (let i = 0; i < S.ghosts.length; i++) {
      const g = S.ghosts[i];
      list.push({ y: g.y + 6.5, kind: 3, ref: g });
    }
    list.push({ y: S.player.y + 7.5, kind: 2, ref: S.player });
    list.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (it.kind === 0) drawObject(ctx, S, it.ref, camX, camY, t);
      else if (it.kind === 1) drawEnemy(ctx, S, it.ref, camX, camY, t);
      else if (it.kind === 2) drawPlayer(ctx, S, camX, camY, t);
      else drawGhost(ctx, S, it.ref, camX, camY);
    }

    drawParticles(ctx, S, camX, camY, false);
    drawAtmosphere(ctx, S, camX, camY, t);
    drawOrbs(ctx, S, camX, camY, t);
    drawProjectiles(ctx, S, camX, camY, t);
    drawParticles(ctx, S, camX, camY, true);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawFireflies(ctx, S, camX, camY, t);
    ctx.restore();
    drawBossTelegraph(ctx, S, camX, camY, t);
    drawTexts(ctx, S, camX, camY);
    E.HUD.drawHud(ctx, S, camX, camY);
  };

  E.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
