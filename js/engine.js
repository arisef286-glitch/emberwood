/* Emberwood — core game simulation: player, projectiles, sparks, run flow.
   Enemy spawning and AI live in combat.js; rendering lives in render.js. */
(function (root) {
  'use strict';
  const E = root.Emberwood = root.Emberwood || {};
  const Config = E.Config;
  const World = E.World;
  const P = Config.PLAYER;
  const VIEW = Config.VIEW;
  const TAU = Math.PI * 2;

  const Engine = {};
  let nextId = 1;

  function randomSeed() {
    return ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1;
  }

  function makeInput() {
    return {
      up: false, down: false, left: false, right: false,
      firing: false, dashPressed: false, interactPressed: false,
      touchX: 0, touchY: 0, touchActive: false,
      autoAim: false, mouseActive: false, mouseSX: VIEW.W / 2, mouseSY: VIEW.H / 2
    };
  }

  function createPlayer(world, st) {
    return {
      x: world.spawn.x, y: world.spawn.y, hp: st.maxHp, maxHp: st.maxHp,
      aimX: world.spawn.x, aimY: world.spawn.y + 80, face: 1,
      kx: 0, ky: 0, dashCd: 0, dashCdMax: st.dashCooldown, dashT: 0, dashX: 0, dashY: 1,
      invuln: 1.2, hurtFlash: 0, attackCd: 0, walkT: 0, moving: false,
      dead: false, regenT: 0, auraFxT: 0, ghostT: 0
    };
  }

  Engine.createRun = function (seed, mode) {
    seed = (seed >>> 0) || randomSeed();
    const world = World.generate(seed);
    const rng = World.mulberry32((seed ^ 0x9e3779b9) >>> 0);
    const levels = Config.emptyLevels();
    const stats = Config.computeStats(levels);
    const S = {
      seed: seed, world: world, rng: rng, mode: mode || 'title',
      cam: { x: 0, y: 0 }, aliveTime: 0, timeLeft: Config.RUN_TIME, wave: 1,
      level: 1, xp: 0, xpNeed: Config.xpNeeded(1), pendingUpgrades: 0,
      levels: levels, stats: stats,
      kills: 0, killScore: 0, bossesKilled: 0, score: 0, pickupCount: 0,
      player: createPlayer(world, stats),
      enemies: [], projectiles: [], particles: [], orbs: [], texts: [], ghosts: [],
      spawnTimer: 0.9, bossSpawned: [false, false], boss: null, bossIndex: -1,
      upgradeChoices: [], result: null,
      shake: 0, hurtFlash: 0, warmFlash: 0, banner: null, endTimer: 0,
      emberTimer: 0, lastHitSfx: -1, fxTime: 0, sfx: [],
      input: makeInput(), touchMode: false, finalBlast: false, bg: null
    };
    S.cam.x = Config.clamp(S.player.x - VIEW.W / 2, 0, world.width - VIEW.W);
    S.cam.y = Config.clamp(S.player.y - VIEW.H / 2, 0, world.height - VIEW.H);
    for (const f of world.campfires) f.flicker = f.flicker || rng() * 10;
    return S;
  };

  Engine.resetInput = function (S) {
    const inp = S.input;
    inp.up = inp.down = inp.left = inp.right = false;
    inp.firing = false; inp.dashPressed = false; inp.interactPressed = false;
    inp.touchX = 0; inp.touchY = 0; inp.touchActive = false;
    inp.autoAim = !!S.touchMode;
    inp.mouseActive = false;
  };

  Engine.startRun = function (S, seed) {
    const fresh = Engine.createRun(seed == null ? randomSeed() : seed, 'playing');
    fresh.touchMode = !!S.touchMode;
    // Reuse the title's world when it is the same seed so the opening view is
    // continuous; otherwise the new world comes from the fresh run.
    Object.assign(S, fresh);
    Engine.resetInput(S);
    S.sfx.length = 0;
    Engine.setBanner(S, 'SURVIVE UNTIL DAWN', 'Three minutes. One long night.', 3.6, '#ffe0a3');
    return S;
  };

  Engine.applyStats = function (S) {
    const st = Config.computeStats(S.levels);
    S.stats = st;
    S.player.maxHp = st.maxHp;
    S.player.dashCdMax = st.dashCooldown;
    if (S.player.hp > st.maxHp) S.player.hp = st.maxHp;
    return st;
  };

  Engine.pushSfx = function (S, name, arg) {
    if (S.sfx.length > 32) S.sfx.shift();
    S.sfx.push(arg === undefined ? { name: name } : { name: name, arg: arg });
  };

  Engine.setBanner = function (S, text, sub, life, color) {
    S.banner = { text: text, sub: sub || '', life: life || 2.4, maxLife: life || 2.4, color: color || '#ffe0a3' };
  };

  Engine.addText = function (S, x, y, text, color, size) {
    if (S.texts.length > 70) S.texts.shift();
    S.texts.push({ x: x, y: y, vy: -24, life: 0.65, maxLife: 0.65, text: text, color: color || '#fff', size: size || 8 });
  };

  Engine.addParticle = function (S, o) {
    if (S.particles.length > 650) S.particles.shift();
    S.particles.push({
      x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0,
      life: o.life == null ? 0.5 : o.life, maxLife: o.life == null ? 0.5 : o.life,
      size: o.size || 2, color: o.color || '#fff', glow: !!o.glow,
      drag: o.drag == null ? 1 : o.drag, gravity: o.gravity || 0, shrink: o.shrink !== false
    });
  };

  // opts: {count, colors:[...], speed:[min,max], life:[min,max], size:[min,max], glow, drag, gravity, angle, spread}
  Engine.burst = function (S, x, y, opts) {
    const count = opts.count || 8;
    const colors = opts.colors || ['#ffcb6b', '#fff1c9'];
    const speed = opts.speed || [20, 90];
    const life = opts.life || [0.25, 0.6];
    const size = opts.size || [1, 2];
    const baseAng = opts.angle == null ? 0 : opts.angle;
    const spread = opts.spread == null ? TAU : opts.spread;
    for (let i = 0; i < count; i++) {
      const a = baseAng + (S.rng() - 0.5) * spread;
      const sp = speed[0] + S.rng() * (speed[1] - speed[0]);
      Engine.addParticle(S, {
        x: x + (S.rng() - 0.5) * 4, y: y + (S.rng() - 0.5) * 4,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life[0] + S.rng() * (life[1] - life[0]),
        size: Math.round(size[0] + S.rng() * (size[1] - size[0])),
        color: colors[Math.floor(S.rng() * colors.length)],
        glow: opts.glow, drag: opts.drag == null ? 0.9 : opts.drag, gravity: opts.gravity || 0
      });
    }
  };

  // ---------------------------------------------------------------------------
  // XP, orbs and upgrades
  // ---------------------------------------------------------------------------
  Engine.spawnOrb = function (S, x, y, value) {
    if (S.orbs.length >= 240) {
      const last = S.orbs[S.orbs.length - 1];
      last.value += value;
      return;
    }
    const a = S.rng() * TAU, sp = 14 + S.rng() * 34;
    S.orbs.push({
      x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 12,
      value: value, age: 0, phase: S.rng() * TAU, size: value >= 3 ? 4 : (value === 2 ? 3 : 2)
    });
  };

  Engine.addXp = function (S, amount) {
    S.xp += amount;
    let leveled = false;
    while (S.xp >= S.xpNeed) {
      S.xp -= S.xpNeed;
      S.level += 1;
      S.xpNeed = Config.xpNeeded(S.level);
      S.pendingUpgrades += 1;
      leveled = true;
    }
    if (leveled) Engine.pushSfx(S, 'levelup');
  };

  Engine.openUpgrade = function (S) {
    const choices = Config.rollUpgrades(S.rng, S.levels, 3);
    if (!choices.length) {
      S.pendingUpgrades = 0;
      S.player.hp = Math.min(S.player.maxHp, S.player.hp + 2);
      return false;
    }
    S.upgradeChoices = choices;
    S.mode = 'upgrade';
    return true;
  };

  Engine.chooseUpgrade = function (S, id) {
    if (S.mode !== 'upgrade') return false;
    const choice = S.upgradeChoices.find(function (c) { return c.id === id; });
    if (!choice) return false;
    S.levels[id] = Math.min(choice.max, (S.levels[id] || 0) + 1);
    Engine.applyStats(S);
    if (id === 'vitality') S.player.hp = Math.min(S.player.maxHp, S.player.hp + 1);
    S.pendingUpgrades = Math.max(0, S.pendingUpgrades - 1);
    Engine.pushSfx(S, 'choose');
    if (S.pendingUpgrades > 0 && Engine.openUpgrade(S)) return true;
    S.mode = 'playing';
    S.upgradeChoices = [];
    return true;
  };

  Engine.finishRun = function (S, won) {
    const p = S.player;
    const timeBonus = Math.floor(Math.min(Config.RUN_TIME, S.aliveTime) * 5);
    const levelBonus = (S.level - 1) * 25;
    S.score = Math.round(S.killScore + timeBonus + levelBonus + (won ? 1000 : 0));
    S.result = {
      won: !!won, time: Math.min(Config.RUN_TIME, S.aliveTime),
      kills: S.kills, wave: S.wave, level: S.level,
      hearts: Math.max(0, p.hp), score: S.score, bosses: S.bossesKilled
    };
    S.mode = won ? 'victory' : 'gameover';
    S.endTimer = 0;
    if (won) {
      p.invuln = 99;
      Engine.pushSfx(S, 'dawn');
      Engine.pushSfx(S, 'victory');
      S.finalBlast = true;
      S.shake = Math.max(S.shake, 6);
      const cx = p.x, cy = p.y;
      Engine.burst(S, cx, cy, { count: 46, colors: ['#ffd27a', '#ff9d5c', '#fff2c4', '#ffb347'], speed: [40, 190], life: [0.7, 1.6], size: [1, 3], glow: true, drag: 0.94, gravity: -20 });
      for (let i = 0; i < 22; i++) {
        const a = S.rng() * TAU, d = 20 + S.rng() * 100;
        Engine.addParticle(S, { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.6, vx: 0, vy: -12 - S.rng() * 20, life: 1.2 + S.rng(), size: 2, color: '#fff0b8', glow: true, drag: 0.98 });
      }
    }
  };

  Engine.scorePreview = function (S) {
    return Math.round(S.killScore + Math.floor(Math.min(Config.RUN_TIME, S.aliveTime) * 5) + (S.level - 1) * 25);
  };

  // ---------------------------------------------------------------------------
  // Damage, death, healing
  // ---------------------------------------------------------------------------
  Engine.damageEnemy = function (S, e, dmg, opts) {
    if (e.dead) return;
    opts = opts || {};
    if (opts.silent) {
      e.hp -= dmg;
      if (e.hp <= 0) Engine.killEnemy(S, e, opts);
      return;
    }
    const amount = Math.max(1, Math.round(dmg));
    e.hp -= amount;
    e.flash = 0.11;
    if (opts.kx || opts.ky) {
      const mult = (opts.knockback || 0) * (e.def.isBoss ? 0.06 : (e.elite ? 0.55 : 1));
      e.kx += opts.kx * mult; e.ky += opts.ky * mult;
    }
    if (opts.slow) {
      e.slowT = Math.max(e.slowT, opts.slow.duration || 1.4);
      const f = e.slowFactor < 1 ? Math.min(e.slowFactor, opts.slow.factor) : opts.slow.factor;
      e.slowFactor = Math.min(1, f);
    }
    Engine.addText(S, e.x + (S.rng() - 0.5) * 8, e.y - e.radius - 5, String(amount) + (opts.crit ? '!' : ''), opts.crit ? '#ffe36e' : '#fff1d0', opts.crit ? 10 : 8);
    if (e.hp <= 0) Engine.killEnemy(S, e, opts);
  };

  Engine.killEnemy = function (S, e, opts) {
    if (e.dead) return;
    e.dead = true;
    S.kills += 1;
    S.killScore += Math.round(e.def.score * (e.elite ? 3 : 1));
    const isBoss = !!e.def.isBoss;
    Engine.burst(S, e.x, e.y, {
      count: isBoss ? 54 : (e.elite ? 18 : 9),
      colors: [e.def.orb, '#fff3d4', e.elite ? '#ffd27a' : '#ffffff'],
      speed: [24, isBoss ? 170 : (e.elite ? 115 : 84)],
      life: [0.3, isBoss ? 1.0 : 0.7], size: [1, isBoss ? 4 : 2], glow: true, drag: 0.9
    });
    // Drop the enemy's XP as one or more sparks.
    const total = Math.max(1, e.xpValue || e.def.xp || 1);
    let pieces = isBoss ? Math.min(12, total) : (e.elite ? Math.min(6, total) : Math.min(2, total));
    pieces = Math.max(1, pieces);
    const base = Math.floor(total / pieces), rem = total % pieces;
    for (let i = 0; i < pieces; i++) {
      Engine.spawnOrb(S, e.x + (S.rng() - 0.5) * 10, e.y + (S.rng() - 0.5) * 8, base + (i < rem ? 1 : 0));
    }
    if (isBoss) {
      S.bossesKilled += 1;
      S.shake = Math.max(S.shake, 16);
      Engine.pushSfx(S, 'bossDie');
      Engine.setBanner(S, e.name.toUpperCase() + ' FELLED', 'The forest exhales.', 2.6, '#ffd27a');
      S.warmFlash = Math.max(S.warmFlash, 0.55);
      if (S.boss === e) S.boss = null;
    } else {
      Engine.pushSfx(S, 'kill');
    }
  };

  Engine.nearestBurningCampfire = function (S, maxDist) {
    const p = S.player;
    let best = null, bestD = maxDist == null ? 44 : maxDist;
    for (const f of S.world.campfires) {
      if (!f.burning) continue;
      const d = Math.hypot(f.x - p.x, f.y - 4 - p.y);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  };

  Engine.tryRest = function (S, fire) {
    const p = S.player;
    if (!fire) fire = Engine.nearestBurningCampfire(S, 44);
    if (!fire || !fire.burning || p.hp >= p.maxHp) return false;
    fire.burning = false;
    fire.used = true;
    p.hp = Math.min(p.maxHp, p.hp + 2);
    Engine.addText(S, p.x, p.y - 18, '+2', '#9af2b4', 10);
    Engine.burst(S, fire.x, fire.y - 6, { count: 22, colors: ['#ffcb6b', '#ff8a4c', '#fff1c9'], speed: [20, 90], life: [0.4, 0.9], size: [1, 2], glow: true, gravity: -30, drag: 0.93 });
    Engine.burst(S, p.x, p.y, { count: 12, colors: ['#9af2b4', '#e4ffe6'], speed: [12, 50], life: [0.4, 0.8], size: [1, 2], glow: true, gravity: -20, drag: 0.92 });
    Engine.pushSfx(S, 'campfire');
    S.warmFlash = Math.max(S.warmFlash, 0.4);
    return true;
  };

  Engine.damagePlayer = function (S, dmg, nx, ny) {
    const p = S.player;
    if (S.mode !== 'playing' || p.dead || p.invuln > 0) return false;
    p.hp -= dmg;
    p.invuln = P.hurtInvuln;
    p.hurtFlash = 0.3;
    S.hurtFlash = 1;
    S.shake = Math.max(S.shake, 9);
    p.kx += (nx || 0) * 150; p.ky += (ny || 0) * 150;
    Engine.addText(S, p.x, p.y - 16, '-' + dmg, '#ff7a7a', 10);
    Engine.burst(S, p.x, p.y, { count: 12, colors: ['#ff6b6b', '#ffd0c2', '#b53a52'], speed: [30, 110], life: [0.25, 0.55], size: [1, 2], glow: true, drag: 0.9 });
    Engine.pushSfx(S, 'hurt');
    if (p.hp <= 0) {
      p.hp = 0; p.dead = true;
      S.mode = 'dying';
      S.endTimer = 1.35;
      S.shake = Math.max(S.shake, 15);
      Engine.burst(S, p.x, p.y, { count: 34, colors: ['#ff8a5c', '#ffd27a', '#fff1c9', '#b53a52'], speed: [30, 170], life: [0.5, 1.2], size: [1, 3], glow: true, gravity: 40, drag: 0.92 });
      Engine.pushSfx(S, 'gameover');
    }
    return true;
  };

  // ---------------------------------------------------------------------------
  // Player actions
  // ---------------------------------------------------------------------------
  function nearestEnemy(S, x, y, maxDist) {
    let best = null, bestD = maxDist;
    for (const e of S.enemies) {
      if (e.dead) continue;
      // Stags are big targets: give them a small edge so a Stag in a crowd
      // still draws fire, without ignoring the adds chewing on your cloak.
      const d = Math.hypot(e.x - x, e.y - y) - e.radius - (e.def.isBoss ? 65 : 0);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }
  Engine.nearestEnemy = nearestEnemy;

  function updateAim(S) {
    const p = S.player, inp = S.input;
    if (inp.autoAim || !inp.mouseActive) {
      const target = nearestEnemy(S, p.x, p.y, 370);
      if (target) {
        // Aim at the foe's centre of mass (bosses are tall).
        p.aimX = target.x;
        p.aimY = target.y - (target.def.isBoss ? 6 : 0);
      } else {
        const mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0) + (inp.touchActive ? inp.touchX : 0);
        const my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0) + (inp.touchActive ? inp.touchY : 0);
        if (mx || my) { p.aimX = p.x + mx * 70; p.aimY = p.y + my * 70; }
      }
    }
  }

  function shoot(S) {
    const p = S.player, st = S.stats;
    let dx = p.aimX - p.x, dy = p.aimY - (p.y - 2);
    if (Math.abs(dx) + Math.abs(dy) < 0.01) { dx = p.face; dy = 0; }
    const baseAng = Math.atan2(dy, dx);
    const n = st.multishot;
    const step = 0.13;
    const offsetY = -2;
    for (let i = 0; i < n; i++) {
      const a = baseAng + (i - (n - 1) / 2) * step + (S.rng() - 0.5) * 0.025;
      const crit = S.rng() < st.critChance;
      const dmg = st.damage * (crit ? st.critMultiplier : 1);
      const speed = st.projectileSpeed * (0.94 + S.rng() * 0.1);
      S.projectiles.push({
        owner: 'player', kind: 'bolt', x: p.x + Math.cos(a) * 8, y: p.y + offsetY + Math.sin(a) * 8,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 3, damage: dmg, crit: crit,
        pierce: st.pierce, life: 1.3, hit: [], slow: st.frostLevel > 0 ? { factor: st.frostFactor, duration: st.frostDuration } : null
      });
    }
    Engine.addParticle(S, { x: p.x + Math.cos(baseAng) * 9, y: p.y + offsetY + Math.sin(baseAng) * 9, vx: Math.cos(baseAng) * 24, vy: Math.sin(baseAng) * 24, life: 0.1, size: 2, color: '#ffe6a6', glow: true, drag: 0.8 });
    Engine.burst(S, p.x + Math.cos(baseAng) * 10, p.y + offsetY + Math.sin(baseAng) * 10, {
      count: 2, colors: [st.frostLevel > 0 ? '#a9f1ff' : '#ffc35c', '#fff1c9'], speed: [18, 55],
      life: [0.1, 0.22], size: [1, 1], glow: true, angle: baseAng, spread: 0.7, drag: 0.85
    });
    Engine.pushSfx(S, 'shoot');
  }

  function updatePlayer(S, dt) {
    const p = S.player, inp = S.input, st = S.stats;
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);

    let mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0) + (inp.touchActive ? inp.touchX : 0);
    let my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0) + (inp.touchActive ? inp.touchY : 0);
    const mlen = Math.hypot(mx, my);
    if (mlen > 1) { mx /= mlen; my /= mlen; }
    if (Math.abs(mx) + Math.abs(my) < 0.08) { mx = 0; my = 0; }

    // Dash
    if (inp.dashPressed) {
      inp.dashPressed = false;
      if (p.dashCd <= 0 && p.dashT <= 0) {
        let dx = mx, dy = my;
        if (!dx && !dy) { dx = p.aimX - p.x; dy = p.aimY - p.y; }
        const dlen = Math.hypot(dx, dy) || 1;
        p.dashX = dx / dlen; p.dashY = dy / dlen;
        p.dashT = P.dashTime; p.dashCd = st.dashCooldown;
        p.invuln = Math.max(p.invuln, P.dashInvuln);
        p.ghostT = 0;
        Engine.pushSfx(S, 'dash');
        S.shake = Math.max(S.shake, 3);
        Engine.burst(S, p.x, p.y + 4, { count: 7, colors: ['#8fe6d2', '#d7fff5', '#4c8f8e'], speed: [18, 65], life: [0.2, 0.45], size: [1, 2], glow: true, angle: Math.atan2(-p.dashY, -p.dashX), spread: 1.5, drag: 0.9 });
      }
    }
    if (inp.interactPressed) {
      inp.interactPressed = false;
      Engine.tryRest(S);
    }
    if (S.touchMode && p.hp < p.maxHp) {
      const fire = Engine.nearestBurningCampfire(S, 44);
      if (fire) Engine.tryRest(S, fire);
    }

    // Movement + dash + knockback
    let vx = 0, vy = 0;
    if (p.dashT > 0) {
      p.dashT -= dt;
      vx = p.dashX * P.dashSpeed; vy = p.dashY * P.dashSpeed;
      p.ghostT -= dt;
      if (p.ghostT <= 0) {
        p.ghostT = 0.028;
        S.ghosts.push({ x: p.x, y: p.y, face: p.face, frame: Math.floor(p.walkT * 9) % 2, life: 0.22, maxLife: 0.22 });
      }
      if (S.rng() < 0.7) Engine.addParticle(S, { x: p.x + (S.rng() - 0.5) * 6, y: p.y + (S.rng() - 0.5) * 6, vx: -p.dashX * 30, vy: -p.dashY * 30, life: 0.22, size: 2, color: '#8fe6d2', glow: true, drag: 0.9 });
    } else {
      vx = mx * st.speed; vy = my * st.speed;
    }
    vx += p.kx; vy += p.ky;
    const damp = Math.exp(-9 * dt);
    p.kx *= damp; p.ky *= damp;
    const moved = World.moveEntity(S.world, p.x, p.y, vx * dt, vy * dt, 4.5, false);
    p.x = moved.x; p.y = moved.y;
    const sp = Math.hypot(vx, vy);
    p.moving = sp > 10;
    if (p.moving && p.dashT <= 0) p.walkT += dt * (0.8 + Math.min(1.2, sp / 100));
    if (mx !== 0) p.face = mx > 0 ? 1 : -1;

    // Aim + fire
    updateAim(S);
    const wantFire = inp.firing || inp.autoAim;
    if (wantFire && p.attackCd <= 0) {
      shoot(S);
      p.attackCd = 1 / st.fireRate;
    }

    // Cinder Aura: burns foes close to the wanderer.
    if (st.auraLevel > 0) {
      p.auraFxT -= dt;
      if (p.auraFxT <= 0) {
        p.auraFxT = 0.07;
        const a = S.rng() * TAU, r = st.auraRadius * (0.55 + S.rng() * 0.45);
        Engine.addParticle(S, { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.75, vx: Math.cos(a) * 10, vy: -18 - S.rng() * 16, life: 0.35 + S.rng() * 0.25, size: S.rng() < 0.3 ? 2 : 1, color: S.rng() < 0.5 ? '#ff9a4d' : '#ffd27a', glow: true, drag: 0.95 });
      }
      for (let i = S.enemies.length - 1; i >= 0; i--) {
        const e = S.enemies[i];
        if (e.dead) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= st.auraRadius + e.radius) {
          Engine.damageEnemy(S, e, st.auraDps * dt, { silent: true });
        }
      }
    }

    // Slow mending from the Slow Burn boon.
    if (st.regenInterval < Infinity && p.hp < p.maxHp) {
      p.regenT += dt;
      if (p.regenT >= st.regenInterval) {
        p.regenT = 0;
        p.hp = Math.min(p.maxHp, p.hp + 1);
        Engine.addText(S, p.x, p.y - 18, '+1', '#9af2b4', 8);
        Engine.burst(S, p.x, p.y, { count: 10, colors: ['#9af2b4', '#e4ffe6'], speed: [10, 42], life: [0.4, 0.8], size: [1, 2], glow: true, gravity: -18, drag: 0.92 });
        Engine.pushSfx(S, 'pickup', 1.3);
      }
    } else {
      p.regenT = 0;
    }
  }

  // ---------------------------------------------------------------------------
  // Projectiles
  // ---------------------------------------------------------------------------
  function updateProjectiles(S, dt) {
    const p = S.player;
    const list = S.projectiles;
    for (let i = list.length - 1; i >= 0; i--) {
      const pr = list[i];
      pr.life -= dt;
      if (pr.life <= 0) { list.splice(i, 1); continue; }
      const nx = pr.x + pr.vx * dt, ny = pr.y + pr.vy * dt;
      if (World.isSolidAt(S.world, nx, ny)) {
        Engine.burst(S, pr.x, pr.y, { count: 4, colors: pr.owner === 'player' ? ['#ffcb6b', '#fff1c9'] : ['#d8d0c0', '#8f8779'], speed: [15, 55], life: [0.15, 0.35], size: [1, 1], glow: pr.owner === 'player', drag: 0.85 });
        list.splice(i, 1);
        continue;
      }
      pr.x = nx; pr.y = ny;

      if (pr.owner === 'player') {
        let dead = false;
        for (let j = 0; j < S.enemies.length; j++) {
          const e = S.enemies[j];
          if (e.dead) continue;
          const rr = e.radius + pr.r;
          const dx = e.x - pr.x, dy = e.y - pr.y;
          if (dx * dx + dy * dy > rr * rr) continue;
          if (pr.hit.indexOf(e.id) !== -1) continue;
          pr.hit.push(e.id);
          const sp = Math.hypot(pr.vx, pr.vy) || 1;
          Engine.damageEnemy(S, e, pr.damage, {
            crit: pr.crit, knockback: e.def.knockback, kx: pr.vx / sp, ky: pr.vy / sp, slow: pr.slow
          });
          Engine.burst(S, pr.x, pr.y, { count: pr.crit ? 8 : 5, colors: pr.slow ? ['#a9f1ff', '#e6fcff'] : ['#ffd27a', '#fff1c9', '#ff9a4d'], speed: [25, 95], life: [0.15, 0.4], size: [1, 2], glow: true, drag: 0.88 });
          if (S.aliveTime - S.lastHitSfx > 0.045) {
            S.lastHitSfx = S.aliveTime;
            Engine.pushSfx(S, pr.crit ? 'crit' : 'hit');
          }
          pr.pierce -= 1;
          if (pr.pierce < 0) { dead = true; break; }
        }
        if (dead) list.splice(i, 1);
      } else {
        // Enemy bone / orb
        const dx = p.x - pr.x, dy = (p.y - 2) - pr.y;
        if (dx * dx + dy * dy <= (pr.r + 5) * (pr.r + 5)) {
          const d = Math.hypot(dx, dy) || 1;
          Engine.damagePlayer(S, pr.damage, dx / d, dy / d);
          Engine.burst(S, pr.x, pr.y, { count: 6, colors: ['#e8e0c8', '#a49b87'], speed: [20, 70], life: [0.2, 0.4], size: [1, 2], drag: 0.88 });
          list.splice(i, 1);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Orbs, particles, floating text, ghosts
  // ---------------------------------------------------------------------------
  function updateOrbs(S, dt) {
    const p = S.player, st = S.stats;
    for (let i = S.orbs.length - 1; i >= 0; i--) {
      const o = S.orbs[i];
      o.age += dt;
      const px = p.x, py = p.y - 2;
      const dx = px - o.x, dy = py - o.y;
      const d = Math.hypot(dx, dy) || 0.01;
      // Sparks within reach drift straight to the wanderer. Older sparks
      // (left behind while kiting) eventually seek their way home on their own.
      const vacuum = o.age > 9;
      const magnet = st.magnet * (o.age > 6 ? 1.5 : 1);
      if ((d < magnet || vacuum) && !p.dead) {
        const strong = vacuum && d >= magnet;
        const pull = strong ? 900 : 760 + st.magnet;
        o.vx += (dx / d) * pull * dt;
        o.vy += (dy / d) * pull * dt;
        const maxSp = strong ? 150 + Math.min(130, (o.age - 9) * 10) : 130 + 260 * (1 - d / magnet);
        const sp = Math.hypot(o.vx, o.vy);
        if (sp > maxSp) { o.vx = o.vx / sp * maxSp; o.vy = o.vy / sp * maxSp; }
      } else {
        const f = Math.exp(-4.2 * dt);
        o.vx *= f; o.vy *= f;
      }
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (d < 9 && !p.dead) {
        S.orbs.splice(i, 1);
        Engine.addXp(S, o.value);
        S.pickupCount += 1;
        Engine.pushSfx(S, 'pickup', 0.92 + (S.pickupCount % 5) * 0.075);
        Engine.burst(S, px, py, { count: 2, colors: ['#ffe6a6', '#ffc35c', '#b6f5e4'], speed: [8, 26], life: [0.15, 0.3], size: [1, 1], glow: true, drag: 0.9 });
      }
    }
  }

  function updateEffects(S, dt) {
    for (let i = S.particles.length - 1; i >= 0; i--) {
      const q = S.particles[i];
      q.life -= dt;
      if (q.life <= 0) { S.particles.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.vy += q.gravity * dt;
      if (q.drag !== 1) { const f = Math.pow(q.drag, dt * 60); q.vx *= f; q.vy *= f; }
    }
    for (let i = S.texts.length - 1; i >= 0; i--) {
      const t = S.texts[i];
      t.life -= dt;
      if (t.life <= 0) { S.texts.splice(i, 1); continue; }
      t.y += t.vy * dt; t.vy *= Math.exp(-3 * dt);
    }
    for (let i = S.ghosts.length - 1; i >= 0; i--) {
      const g = S.ghosts[i];
      g.life -= dt;
      if (g.life <= 0) S.ghosts.splice(i, 1);
    }
    S.shake = Math.max(0, S.shake - dt * 26);
    S.hurtFlash = Math.max(0, S.hurtFlash - dt * 2.6);
    S.warmFlash = Math.max(0, S.warmFlash - dt * 1.3);
    S.fxTime += dt;
    if (S.banner) {
      S.banner.life -= dt;
      if (S.banner.life <= 0) S.banner = null;
    }
  }

  // Ambient embers rising from nearby lit campfires.
  function updateCampfireEmbers(S, dt) {
    const p = S.player;
    S.emberTimer -= dt;
    if (S.emberTimer > 0) return;
    S.emberTimer = 0.07;
    for (const f of S.world.campfires) {
      if (!f.burning) continue;
      const dx = f.x - p.x, dy = f.y - p.y;
      if (Math.abs(dx) > 380 || Math.abs(dy) > 250) continue;
      if (S.rng() < 0.62) {
        Engine.addParticle(S, {
          x: f.x + (S.rng() - 0.5) * 8, y: f.y - 10, vx: (S.rng() - 0.5) * 12,
          vy: -18 - S.rng() * 26, life: 0.6 + S.rng() * 0.7, size: S.rng() < 0.25 ? 2 : 1,
          color: S.rng() < 0.5 ? '#ffcb6b' : '#ff8a4c', glow: true, drag: 0.985
        });
      }
    }
  }

  Engine.updateCamera = function (S, dt) {
    const world = S.world;
    const maxX = world.width - VIEW.W, maxY = world.height - VIEW.H;
    let tx, ty;
    if (S.mode === 'title') {
      const t = S.fxTime;
      tx = world.spawn.x - VIEW.W / 2 + Math.sin(t * 0.16) * 26;
      ty = world.spawn.y - VIEW.H / 2 + Math.cos(t * 0.12) * 14 - 10;
    } else {
      tx = S.player.x - VIEW.W / 2;
      ty = S.player.y - VIEW.H / 2;
      if (!S.touchMode && S.input.mouseActive && S.mode === 'playing' && !S.input.autoAim) {
        tx += Config.clamp((S.input.mouseSX - VIEW.W / 2) * 0.06, -14, 14);
        ty += Config.clamp((S.input.mouseSY - VIEW.H / 2) * 0.06, -9, 9);
      }
    }
    tx = Config.clamp(tx, 0, maxX); ty = Config.clamp(ty, 0, maxY);
    const k = S.mode === 'title' ? 1 - Math.exp(-1.5 * dt) : 1 - Math.exp(-7 * dt);
    S.cam.x += (tx - S.cam.x) * k;
    S.cam.y += (ty - S.cam.y) * k;
  };

  // ---------------------------------------------------------------------------
  // Main per-frame update
  // ---------------------------------------------------------------------------
  Engine.update = function (S, dt) {
    dt = Math.min(dt, 0.05);
    S.fxTime += 0; // keep fxTime progression consistent in updateEffects
    if (S.mode === 'playing') {
      S.aliveTime += dt;
      S.timeLeft = Math.max(0, Config.RUN_TIME - S.aliveTime);
      if (S.aliveTime >= Config.RUN_TIME) {
        S.aliveTime = Config.RUN_TIME;
        S.timeLeft = 0;
        Engine.updateCamera(S, dt);
        Engine.finishRun(S, true);
        return;
      }
      // Wave banner
      const wave = Config.waveAt(S.aliveTime);
      if (wave !== S.wave) {
        S.wave = wave;
        Engine.setBanner(S, 'WAVE ' + wave, Config.WAVE_NAMES[wave - 1], 2.3, wave >= 8 ? '#ff9d7a' : '#ffe0a3');
        Engine.pushSfx(S, 'wave');
      }
      updatePlayer(S, dt);
      updateProjectiles(S, dt);
      if (E.Combat) E.Combat.update(S, dt);
      updateOrbs(S, dt);
      // Clean up the fallen after all damage sources have run.
      if (S.enemies.some(function (e) { return e.dead; })) {
        S.enemies = S.enemies.filter(function (e) { return !e.dead; });
      }
      if (S.boss && S.boss.dead) S.boss = null;
      updateCampfireEmbers(S, dt);
      updateEffects(S, dt);
      Engine.updateCamera(S, dt);
      if (S.mode === 'playing' && S.pendingUpgrades > 0 && !S.player.dead) {
        Engine.openUpgrade(S);
      }
    } else if (S.mode === 'dying') {
      S.endTimer -= dt;
      S.aliveTime += dt * 0.35; // slow-motion twilight
      updateEffects(S, dt);
      updateCampfireEmbers(S, dt);
      for (const e of S.enemies) e.anim += dt * 0.3;
      Engine.updateCamera(S, dt);
      if (S.endTimer <= 0) Engine.finishRun(S, false);
    } else if (S.mode === 'title') {
      S.fxTime += 0; // updateEffects advances fxTime
      updateCampfireEmbers(S, dt);
      updateEffects(S, dt);
      Engine.updateCamera(S, dt);
    } else if (S.mode === 'victory' || S.mode === 'gameover') {
      updateEffects(S, dt);
      for (const e of S.enemies) e.anim += dt * 0.15;
      Engine.updateCamera(S, dt);
    }
  };

  E.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
