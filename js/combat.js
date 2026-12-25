/* Emberwood — enemy spawning, movement, boss encounters and pack separation. */
(function (root) {
  'use strict';
  const E = root.Emberwood = root.Emberwood || {};
  const Config = E.Config;
  const World = E.World;
  const TAU = Math.PI * 2;

  const Combat = {};
  let enemyId = 1;

  function makeEnemy(S, type, pos, opts) {
    const Engine = E.Engine;
    opts = opts || {};
    const def = Config.ENEMIES[type];
    const elite = !!opts.elite;
    const time = S.aliveTime;
    const hpMult = Config.hpScaleAt(time) * (elite ? 2.4 : 1) * (opts.hpMult || 1);
    const hp = Math.ceil(def.hp * hpMult);
    const speed = def.speed * Config.speedScaleAt(time) * (elite ? 1.08 : 1) * (opts.speedMult || 1);
    const radius = def.radius * (elite ? 1.16 : 1) * (opts.scale || 1);
    // Later waves grant a little extra experience so upgrades keep flowing.
    const waveXp = def.isBoss ? 1 : 1 + Math.max(0, S.wave - 1) * 0.14;
    const xp = Math.max(1, Math.round(def.xp * waveXp * (elite ? 3 : 1) * (opts.xpMult || 1)));
    const e = {
      id: enemyId++, type: type, def: def, name: opts.name || def.name, elite: elite,
      x: pos.x, y: pos.y, kx: 0, ky: 0, hp: hp, maxHp: hp, speed: speed, radius: radius,
      damage: def.damage, xpValue: xp, anim: S.rng() * 10, flash: 0, slowT: 0, slowFactor: 1,
      dead: false, shootCd: 1.1 + S.rng() * 1.9, wobblePhase: S.rng() * TAU,
      hopPhase: S.rng() * TAU, chargeCd: 3.4, windup: 0, chargeT: 0, chargeX: 0, chargeY: 0,
      summonCd: 5.5, enraged: false, bossIndex: opts.bossIndex || 0
    };
    if (def.isBoss) {
      e.shootCd = 999; e.chargeCd = Math.max(1.8, 3.6 - Engine.aliveTime * 0.004);
      e.summonCd = 5.5;
    }
    return e;
  }

  function spawnRegular(S) {
    const Engine = E.Engine;
    const weights = Config.ENEMY_WEIGHTS[S.wave] || Config.ENEMY_WEIGHTS[9];
    const type = Config.pickWeighted(weights, S.rng);
    const elite = S.wave >= 4 && S.rng() < 0.04 + S.wave * 0.007;
    const p = S.player;
    const pos = World.findSpawnPoint(S.world, p.x, p.y, S.rng, 325, 385);
    const e = makeEnemy(S, type, pos, { elite: elite });
    S.enemies.push(e);
    Engine.burst(S, pos.x, pos.y, {
      count: elite ? 9 : 5, colors: elite ? ['#ffd27a', '#4a2b86', '#1b1230'] : ['#2b1a4f', '#4a2b86', '#1b1230'],
      speed: [10, 42], life: [0.25, 0.55], size: [1, 2], glow: !!elite, drag: 0.9
    });
  }

  function spawnBossNow(S, index) {
    const Engine = E.Engine;
    const p = S.player;
    // Prefer a ring a little closer than regular spawns so the stag makes an entrance.
    const pos = World.findSpawnPoint(S.world, p.x, p.y, S.rng, 250, 310);
    const second = index > 0;
    const e = makeEnemy(S, 'boss', pos, {
      scale: second ? 1.16 : 1, hpMult: second ? 1.4 : 1, speedMult: second ? 1.08 : 1,
      name: second ? 'Elder Stag' : 'Hollow Stag', bossIndex: index, xpMult: second ? 1.5 : 1
    });
    e.chargeCd = 3.2; e.summonCd = 6.0; e.enraged = false;
    S.enemies.push(e);
    S.boss = e; S.bossIndex = index;
    Engine.setBanner(S, e.name.toUpperCase() + ' APPROACHES', second ? 'The ground trembles beneath old antlers.' : 'Dash sideways when it lowers its antlers.', 3.2, '#ff9d7a');
    Engine.pushSfx(S, 'boss');
    S.shake = Math.max(S.shake, 9);
    S.warmFlash = Math.max(S.warmFlash, 0.3);
    Engine.burst(S, e.x, e.y, { count: 26, colors: ['#ff8a4c', '#b58cf0', '#2a2342', '#ffd27a'], speed: [25, 120], life: [0.4, 0.9], size: [1, 3], glow: true, drag: 0.9 });
  }

  function bossVelocity(S, e, dt, dist, ux, uy, speed) {
    const Engine = E.Engine;
    const p = S.player;
    e.summonCd -= dt;
    if (e.summonCd <= 0 && !p.dead && S.enemies.length < Config.MAX_ENEMIES + 10) {
      e.summonCd = e.enraged ? 7.2 : 8.8;
      const count = e.bossIndex > 0 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + S.rng() * 0.7;
        const r = 30 + S.rng() * 12;
        const x = Config.clamp(e.x + Math.cos(a) * r, 48, S.world.width - 48);
        const y = Config.clamp(e.y + Math.sin(a) * r, 48, S.world.height - 48);
        if (!World.isBlocked(S.world, x, y, 8)) {
          const bat = makeEnemy(S, 'bat', { x: x, y: y }, {});
          bat.xpValue = 1;
          S.enemies.push(bat);
        }
      }
      Engine.burst(S, e.x, e.y - 6, { count: 18, colors: ['#b58cf0', '#4a2b6b', '#ff8a4c'], speed: [22, 86], life: [0.3, 0.65], size: [1, 2], glow: true, drag: 0.9 });
      if (S.aliveTime - (S.lastRoarSfx == null ? -9 : S.lastRoarSfx) > 1.2) {
        S.lastRoarSfx = S.aliveTime;
        Engine.pushSfx(S, 'roar');
      }
    }
    if (!e.enraged && e.hp <= e.maxHp * 0.5) {
      e.enraged = true;
      e.speed *= 1.22;
      Engine.addText(S, e.x, e.y - 40, 'ENRAGED', '#ff8a4c', 10);
      Engine.burst(S, e.x, e.y, { count: 24, colors: ['#ff6b4a', '#ffd27a', '#ff8a4c'], speed: [25, 110], life: [0.4, 0.8], size: [1, 3], glow: true, drag: 0.9 });
      Engine.pushSfx(S, 'roar');
      S.shake = Math.max(S.shake, 7);
    }
    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        e.chargeT = 0.95;
        Engine.pushSfx(S, 'charge');
      }
      return { vx: 0, vy: 0 };
    }
    if (e.chargeT > 0) {
      e.chargeT -= dt;
      if (S.rng() < 0.75) {
        Engine.addParticle(S, { x: e.x + (S.rng() - 0.5) * 18, y: e.y + 10 + (S.rng() - 0.5) * 8, vx: -e.chargeX * 30 + (S.rng() - 0.5) * 20, vy: -18 - S.rng() * 24, life: 0.35 + S.rng() * 0.25, size: S.rng() < 0.4 ? 2 : 1, color: S.rng() < 0.5 ? '#6e5b84' : '#a189b8', drag: 0.92 });
      }
      if (e.chargeT <= 0) e.chargeCd = e.enraged ? 3.6 : 5.2;
      const chargeSpeed = e.enraged ? 208 : 188;
      return { vx: e.chargeX * chargeSpeed, vy: e.chargeY * chargeSpeed };
    }
    e.chargeCd -= dt;
    if (e.chargeCd <= 0 && !p.dead && dist < 255 && dist > 26) {
      e.windup = e.enraged ? 0.62 : 0.88;
      e.chargeCd = e.enraged ? 4.4 : 5.6;
      e.chargeX = ux; e.chargeY = uy;
      // Telegraph: a red flash above the stag and a puff of dust.
      Engine.addText(S, e.x, e.y - 38, '!', '#ff6b5c', 12);
      Engine.burst(S, e.x, e.y + 8, { count: 8, colors: ['#8a6d7a', '#5b465c'], speed: [14, 48], life: [0.2, 0.45], size: [1, 2], drag: 0.9, angle: Math.PI / 2, spread: 2.4 });
      return { vx: 0, vy: 0 };
    }
    return { vx: ux * speed, vy: uy * speed };
  }

  function updateEnemy(S, e, dt) {
    const Engine = E.Engine;
    const p = S.player;
    if (e.dead) return;
    e.anim += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.slowT > 0) {
      e.slowT -= dt;
      if (e.slowT <= 0) e.slowFactor = 1;
    }
    const speed = e.speed * (e.slowT > 0 ? e.slowFactor : 1);
    const dx = p.x - e.x, dy = (p.y - 2) - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist, uy = dy / dist;
    let vx = 0, vy = 0;
    const flying = !!e.def.flying;

    if (e.type === 'slime') {
      const hop = 0.42 + 0.58 * Math.abs(Math.sin(e.anim * 3.3 + e.hopPhase));
      vx = ux * speed * hop; vy = uy * speed * hop;
    } else if (e.type === 'bat') {
      const wob = Math.sin(e.anim * 7.2 + e.wobblePhase) * speed * 0.62;
      vx = ux * speed - uy * wob; vy = uy * speed + ux * wob;
    } else if (e.type === 'skeleton') {
      const los = World.hasLineOfSight(S.world, e.x, e.y - 4, p.x, p.y - 2);
      if (dist > 108 || !los) { vx = ux * speed; vy = uy * speed; }
      else if (dist < 62) { vx = -ux * speed * 0.65; vy = -uy * speed * 0.65; }
      e.shootCd -= dt;
      if (e.shootCd <= 0 && dist < 190 && !p.dead && los) {
        e.shootCd = 2.6 + S.rng() * 1.2;
        const a = Math.atan2((p.y - 2) - (e.y - 5), p.x - e.x) + (S.rng() - 0.5) * 0.08;
        S.projectiles.push({
          owner: 'enemy', kind: 'bone', x: e.x + Math.cos(a) * 7, y: e.y - 5 + Math.sin(a) * 7,
          vx: Math.cos(a) * 104, vy: Math.sin(a) * 104, r: 3, damage: 1, life: 3.2, hit: [], pierce: 0
        });
        Engine.addText(S, e.x, e.y - 20, '!', '#ffb347', 8);
      }
    } else if (e.type === 'wraith') {
      const pulse = 0.9 + 0.2 * Math.sin(e.anim * 3.1 + e.wobblePhase);
      vx = ux * speed * pulse; vy = uy * speed * pulse;
    } else if (e.type === 'boss') {
      const bv = bossVelocity(S, e, dt, dist, ux, uy, speed);
      vx = bv.vx; vy = bv.vy;
    }

    // Knockback decay + move.
    const kb = Math.exp(-10 * dt);
    e.kx *= kb; e.ky *= kb;
    const tx = (vx + e.kx) * dt, ty = (vy + e.ky) * dt;
    if (flying) {
      const pos = World.clampFly(S.world, e.x + tx, e.y + ty);
      e.x = pos.x; e.y = pos.y;
    } else {
      if (e.type === 'boss' && e.chargeT > 0) {
        // During a charge the stag barrels in a straight line and can stun
        // itself against trees and boulders.
        const nx = e.x + tx, ny = e.y + ty;
        if (World.isBlocked(S.world, nx, ny, e.radius * 0.8)) {
          e.chargeT = 0; e.chargeCd = e.enraged ? 3.8 : 5.4;
          Engine.addText(S, e.x, e.y - 36, 'STUNNED', '#ffe0a3', 8);
          Engine.burst(S, e.x + e.chargeX * e.radius, e.y + e.chargeY * e.radius, { count: 14, colors: ['#cdbfa8', '#8a6d7a', '#ff8a4c'], speed: [25, 95], life: [0.25, 0.6], size: [1, 3], drag: 0.9 });
          S.shake = Math.max(S.shake, 5);
          const stopped = World.moveEntity(S.world, e.x, e.y, e.kx * dt, e.ky * dt, e.radius * 0.8, false);
          e.x = stopped.x; e.y = stopped.y;
        } else {
          e.x = nx; e.y = ny;
        }
      } else {
        const moved = World.moveEntity(S.world, e.x, e.y, tx, ty, e.radius * 0.82, false);
        e.x = moved.x; e.y = moved.y;
      }
    }

    // Contact with the wanderer.
    if (S.mode === 'playing' && !e.dead && !p.dead) {
      const rr = e.radius * (e.def.isBoss ? 0.72 : 0.82) + 5.5;
      if (Math.hypot(p.x - e.x, (p.y - 1) - e.y) < rr) {
        const hit = Engine.damagePlayer(S, e.damage, ux, uy);
        if (hit && e.type === 'boss') { e.chargeT = 0; e.windup = 0; }
      }
    }
  }

  function separate(S) {
    const list = S.enemies;
    const w = S.world.width, h = S.world.height;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const minD = (a.radius + b.radius) * 0.82;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = (minD - d);
        const nx = dx / d, ny = dy / d;
        const aBoss = a.type === 'boss', bBoss = b.type === 'boss';
        if (aBoss && !bBoss) { b.x += nx * push; b.y += ny * push; }
        else if (bBoss && !aBoss) { a.x -= nx * push; a.y -= ny * push; }
        else { a.x -= nx * push * 0.5; a.y -= ny * push * 0.5; b.x += nx * push * 0.5; b.y += ny * push * 0.5; }
      }
    }
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      e.x = Config.clamp(e.x, 44, w - 44);
      e.y = Config.clamp(e.y, 44, h - 44);
    }
  }

  Combat.update = function (S, dt) {
    const Engine = E.Engine;
    // Bosses arrive at fixed moments in the night.
    for (let i = 0; i < Config.BOSS_TIMES.length; i++) {
      if (!S.bossSpawned[i] && S.aliveTime >= Config.BOSS_TIMES[i]) {
        S.bossSpawned[i] = true;
        spawnBossNow(S, i);
      }
    }

    // Regular wave spawns.
    S.spawnTimer -= dt / (S.boss ? 1.16 : 1);
    if (S.spawnTimer <= 0) {
      const interval = Config.waveInterval(S.wave);
      S.spawnTimer += interval * (0.82 + S.rng() * 0.36);
      if (S.spawnTimer < 0) S.spawnTimer = interval * 0.5;
      const room = Config.MAX_ENEMIES - S.enemies.length;
      if (room > 0) {
        let batch = 1;
        if (S.wave >= 5 && S.rng() < 0.24) batch = 2;
        if (S.wave >= 8 && S.rng() < 0.22) batch += 1;
        batch = Math.min(batch, room);
        for (let i = 0; i < batch; i++) spawnRegular(S);
      }
    }

    // Think + move every foe. Newly summoned bats join the back of the list
    // and simply act next frame if the loop bound was captured.
    const count = S.enemies.length;
    for (let i = 0; i < count; i++) {
      const e = S.enemies[i];
      if (!e || e.dead) continue;
      updateEnemy(S, e, dt);
      if (S.mode !== 'playing') break;
    }
    if (S.mode === 'playing') separate(S);
  };

  Combat.spawnRegular = spawnRegular;
  Combat.makeEnemy = makeEnemy;
  E.Combat = Combat;
})(typeof window !== 'undefined' ? window : globalThis);
