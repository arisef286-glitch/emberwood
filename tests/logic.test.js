/* Emberwood logic tests — no browser needed.
   Run with:  node --test tests/  (or npm test) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const Config = require('../js/config.js');
const World = require('../js/world.js');
globalThis.Emberwood = { Config, World };
require('../js/combat.js');
require('../js/engine.js');
const E = globalThis.Emberwood;
const Engine = E.Engine;
const Combat = E.Combat;

function freshRun(seed) {
  const S = Engine.createRun(seed || 1234, 'playing');
  S.player.invuln = 9999; // keep the test wanderer safe from random spawns
  S.spawnTimer = 9999;
  Engine.resetInput(S);
  S.sfx.length = 0;
  return S;
}
function step(S, seconds, dt) {
  dt = dt || 1 / 60;
  const n = Math.ceil(seconds / dt);
  for (let i = 0; i < n; i++) Engine.update(S, dt);
}

test('config: upgrades are well formed and every icon exists', function () {
  const ids = new Set();
  for (const u of Config.UPGRADES) {
    assert.ok(!ids.has(u.id), 'duplicate upgrade id ' + u.id);
    ids.add(u.id);
    assert.ok(u.max >= 1 && u.max <= 8, u.id + ' max level sane');
    assert.equal(typeof u.name, 'string');
    assert.ok(u.name.length > 2);
    assert.ok(u.desc.length > 6);
    const rows = Config.MINI_ICONS[u.icon];
    assert.ok(Array.isArray(rows), 'icon rows for ' + u.icon);
    assert.equal(rows.length, 9);
    for (const row of rows) assert.equal(row.length, 9, u.icon + ' row width');
  }
  assert.equal(Config.UPGRADES.length, 12);
  assert.ok(Config.UPGRADES.reduce(function (a, u) { return a + u.max; }, 0) >= 50);
});

test('config: xp curve grows and formatTime / wave helpers behave', function () {
  let prev = 0;
  for (let lv = 1; lv <= 20; lv++) {
    const need = Config.xpNeeded(lv);
    assert.ok(need > prev, 'xpNeeded must increase at level ' + lv);
    prev = need;
  }
  assert.equal(Config.xpNeeded(1), 6);
  assert.equal(Config.xpNeeded(2), 9);
  assert.equal(Config.formatTime(0), '0:00');
  assert.equal(Config.formatTime(59.2), '1:00');
  assert.equal(Config.formatTime(180), '3:00');
  assert.equal(Config.waveAt(0), 1);
  assert.equal(Config.waveAt(19.99), 1);
  assert.equal(Config.waveAt(20), 2);
  assert.equal(Config.waveAt(179), 9);
  assert.equal(Config.waveAt(999), 9);
  assert.ok(Config.waveInterval(1) > Config.waveInterval(9));
  assert.ok(Config.hpScaleAt(120) > Config.hpScaleAt(10));
  assert.ok(Config.speedScaleAt(120) >= Config.speedScaleAt(10));
  assert.equal(Config.BOSS_TIMES.length, 2);
  assert.equal(Config.RUN_TIME, 180);
  assert.ok(Config.DAWN_START < Config.RUN_TIME);
});

test('config: computeStats folds every upgrade level into derived stats', function () {
  const base = Config.computeStats(Config.emptyLevels());
  assert.equal(base.maxHp, Config.PLAYER.baseHp);
  assert.equal(base.multishot, 1);
  assert.equal(base.pierce, 0);
  assert.equal(base.critChance, 0);
  assert.equal(base.auraLevel, 0);
  assert.equal(base.regenInterval, Infinity);
  assert.equal(base.frostFactor, 1);

  const maxed = Config.emptyLevels();
  for (const u of Config.UPGRADES) maxed[u.id] = u.max;
  const st = Config.computeStats(maxed);
  assert.equal(st.maxHp, Config.PLAYER.baseHp + 5);
  assert.ok(st.damage > base.damage * 3);
  assert.ok(st.fireRate > base.fireRate * 2);
  assert.equal(st.multishot, 5);
  assert.equal(st.pierce, 4);
  assert.ok(st.speed <= 155);
  assert.ok(st.dashCooldown >= 0.8);
  assert.ok(st.magnet > base.magnet);
  assert.ok(st.critChance > 0.3);
  assert.ok(st.auraDps > 0 && st.auraRadius > 0);
  assert.ok(st.regenInterval < Infinity);
  assert.ok(st.frostFactor < 1);
});

test('config: rollUpgrades never exceeds maxed upgrades and is deterministic per rng', function () {
  const levels = Config.emptyLevels();
  for (const u of Config.UPGRADES) levels[u.id] = u.max;
  levels.damage = 0;
  const choices = Config.rollUpgrades(World.mulberry32(7), levels, 3);
  assert.equal(choices.length, 1);
  assert.equal(choices[0].id, 'damage');

  const levels2 = Config.emptyLevels();
  const a = Config.rollUpgrades(World.mulberry32(42), levels2, 3).map(function (u) { return u.id; });
  const b = Config.rollUpgrades(World.mulberry32(42), levels2, 3).map(function (u) { return u.id; });
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 3);

  // A full run's worth of level-ups should always leave three cards on offer.
  const levels3 = Config.emptyLevels();
  const rng = World.mulberry32(99);
  let picks = 0;
  for (let i = 0; i < 60; i++) {
    const opts = Config.rollUpgrades(rng, levels3, 3);
    if (!opts.length) break;
    levels3[opts[0].id] += 1;
    picks++;
  }
  assert.equal(picks, Config.UPGRADES.reduce(function (a, u) { return a + u.max; }, 0));
});

test('world: generation is deterministic, has four campfires and an open spawn', function () {
  for (let seed = 1; seed <= 40; seed++) {
    const w = World.generate(seed);
    assert.equal(w.campfires.length, 4, 'seed ' + seed + ' campfires');
    assert.equal(w.objects.filter(function (o) { return o.type === 'campfire'; }).length, 4);
    assert.ok(!World.isBlocked(w, w.spawn.x, w.spawn.y, 5), 'seed ' + seed + ' spawn blocked');
    // Every ground tile of the 2-tile border wall is solid.
    for (let i = 0; i < w.cols; i++) {
      for (let k = 0; k < 2; k++) {
        assert.ok(w.solid[k * w.cols + i], 'top border');
        assert.ok(w.solid[(w.rows - 1 - k) * w.cols + i], 'bottom border');
        assert.ok(w.solid[i * w.cols + k], 'left border');
        assert.ok(w.solid[i * w.cols + (w.cols - 1 - k)], 'right border');
      }
    }
    // All campfires are reachable on foot from the spawn via 4-neighbour tiles.
    const sx = Math.floor(w.spawn.x / w.tileSize), sy = Math.floor(w.spawn.y / w.tileSize);
    const seen = new Uint8Array(w.cols * w.rows);
    const queue = [sy * w.cols + sx];
    seen[queue[0]] = 1;
    for (let h = 0; h < queue.length; h++) {
      const idx = queue[h], cx = idx % w.cols, cy = (idx / w.cols) | 0;
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + d[0], ny = cy + d[1];
        if (nx < 0 || ny < 0 || nx >= w.cols || ny >= w.rows) continue;
        const ni = ny * w.cols + nx;
        if (seen[ni] || w.solid[ni]) continue;
        seen[ni] = 1; queue.push(ni);
      }
    }
    for (const f of w.campfires) {
      const ok = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) {
        const ni = (f.ty + d[1]) * w.cols + (f.tx + d[0]);
        return f.ty + d[1] >= 0 && f.ty + d[1] < w.rows && f.tx + d[0] >= 0 && f.tx + d[0] < w.cols && seen[ni];
      });
      assert.ok(ok, 'seed ' + seed + ' campfire at ' + f.tx + ',' + f.ty + ' is walled off');
    }
  }
  const a = World.generate(77), b = World.generate(77), c = World.generate(78);
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.campfires.map(function (f) { return [f.tx, f.ty]; }), b.campfires.map(function (f) { return [f.tx, f.ty]; }));
  assert.notDeepEqual(Array.from(a.tiles), Array.from(c.tiles));
});

test('world: spawn points and random open points are always walkable', function () {
  for (let seed = 1; seed <= 25; seed++) {
    const w = World.generate(seed);
    const rng = World.mulberry32(seed + 500);
    for (let i = 0; i < 12; i++) {
      const p = World.findSpawnPoint(w, w.spawn.x, w.spawn.y, rng, 300, 360);
      assert.ok(!World.isBlocked(w, p.x, p.y, 7), 'spawn point blocked seed ' + seed);
      assert.ok(p.x > 32 && p.x < w.width - 32 && p.y > 32 && p.y < w.height - 32);
    }
    for (let i = 0; i < 10; i++) {
      const p = World.randomOpenPoint(w, rng);
      assert.ok(!World.isBlocked(w, p.x, p.y, 4), 'random open point blocked');
    }
  }
});

test('world: movement respects solid tiles and water, flying ignores ground obstacles', function () {
  const w = World.generate(5);
  // Find a solid tile whose left neighbour tile is completely free.
  let solid = null;
  for (let ty = 3; ty < w.rows - 3 && !solid; ty++) {
    for (let tx = 3; tx < w.cols - 3; tx++) {
      const sx = (tx - 1) * w.tileSize + 8, sy = ty * w.tileSize + 8;
      if (w.solid[ty * w.cols + tx] && !World.isBlocked(w, sx, sy, 5)) { solid = { tx: tx, ty: ty, sx: sx, sy: sy }; break; }
    }
  }
  assert.ok(solid, 'found a solid tile beside open ground');
  // Walk right in small frames like the game does; never enter the solid tile.
  let x = solid.sx, y = solid.sy;
  for (let i = 0; i < 12; i++) {
    const m = World.moveEntity(w, x, y, 1, 0, 5, false);
    assert.ok(m.x <= solid.tx * w.tileSize - 5 + 1e-6, 'never overlaps the solid tile edge');
    assert.ok(!World.isBlocked(w, m.x, m.y, 4.9), 'always ends on free ground');
    x = m.x; y = m.y;
  }
  assert.ok(x > solid.sx, 'the wanderer advanced up to the obstacle before stopping');
  assert.ok(x <= solid.tx * w.tileSize - 5 + 1e-6, 'and stopped flush against the obstacle edge');
  // Walking away from the obstacle is unobstructed.
  assert.equal(World.moveEntity(w, x, y, -4, 0, 5, false).x, x - 4);
  // Flying enemies ignore ground obstacles and are clamped inside the playfield.
  assert.equal(World.moveEntity(w, solid.sx, solid.sy, 40, 0, 5, true).x, solid.sx + 40);
  const fly = World.clampFly(w, 0, 0);
  assert.ok(fly.x >= 28 && fly.y >= 28, 'flying entity is clamped inside the playfield');
});

test('engine: a new run starts with clean stats, full hearts and a title-safe input map', function () {
  const S = freshRun(101);
  assert.equal(S.mode, 'playing');
  assert.equal(S.level, 1);
  assert.equal(S.xp, 0);
  assert.equal(S.player.hp, Config.PLAYER.baseHp);
  assert.equal(S.player.maxHp, Config.PLAYER.baseHp);
  assert.equal(S.kills, 0);
  assert.equal(S.score, 0);
  assert.ok(S.world && S.world.campfires.length === 4);
  assert.equal(S.input.firing, false);
  assert.equal(S.input.autoAim, false);
  assert.equal(Engine.scorePreview(S), 0);
});

test('engine: level-ups queue boon choices, and choosing one applies it', function () {
  const S = freshRun(102);
  Engine.addXp(S, Config.xpNeeded(1));
  assert.equal(S.level, 2);
  assert.equal(S.xp, 0);
  assert.equal(S.pendingUpgrades, 1);
  assert.equal(S.xpNeed, Config.xpNeeded(2));
  Engine.update(S, 1 / 60);
  assert.equal(S.mode, 'upgrade');
  assert.equal(S.upgradeChoices.length, 3);
  const before = S.stats.damage;
  const pick = S.upgradeChoices.find(function (c) { return c.id === 'damage'; }) || S.upgradeChoices[0];
  assert.equal(Engine.chooseUpgrade(S, pick.id), true);
  assert.equal(S.mode, 'playing');
  assert.equal(S.pendingUpgrades, 0);
  assert.equal(S.levels[pick.id], 1);
  if (pick.id === 'damage') assert.ok(S.stats.damage > before);
  assert.equal(Engine.chooseUpgrade(S, pick.id), false, 'cannot choose outside upgrade mode');
});

test('engine: stacked level-ups chain into consecutive upgrade screens', function () {
  const S = freshRun(103);
  Engine.addXp(S, Config.xpNeeded(1) + Config.xpNeeded(2) + Config.xpNeeded(3));
  assert.equal(S.level, 4);
  assert.equal(S.pendingUpgrades, 3);
  S.mode = 'upgrade';
  let screens = 0;
  while (S.mode === 'upgrade') {
    const opened = Engine.openUpgrade(S);
    assert.equal(opened, true);
    assert.equal(S.upgradeChoices.length, 3);
    screens++;
    Engine.chooseUpgrade(S, S.upgradeChoices[0].id);
  }
  assert.equal(screens, 3);
  assert.equal(S.mode, 'playing');
  assert.equal(S.level, 4);
  assert.equal(Object.values(S.levels).reduce(function (a, b) { return a + b; }, 0), 3);
});

test('engine: vitality adds a maximum heart and heals one heart', function () {
  const S = freshRun(104);
  S.player.hp = 3;
  S.mode = 'upgrade';
  S.pendingUpgrades = 1;
  S.upgradeChoices = [Config.UPGRADES.find(function (u) { return u.id === 'vitality'; })];
  assert.equal(Engine.chooseUpgrade(S, 'vitality'), true);
  assert.equal(S.player.maxHp, Config.PLAYER.baseHp + 1);
  assert.equal(S.player.hp, 4);
  assert.equal(S.stats.maxHp, Config.PLAYER.baseHp + 1);
});

test('engine: resting at a campfire costs the fire and heals two hearts once', function () {
  const S = freshRun(105);
  const fire = S.world.campfires.find(function (f) { return f.burning; });
  S.player.x = fire.x; S.player.y = fire.y + 26; S.player.hp = 2;
  assert.ok(Engine.tryRest(S), 'rest should succeed beside a lit fire while hurt');
  assert.equal(S.player.hp, 4);
  assert.equal(fire.burning, false);
  assert.equal(fire.used, true);
  assert.equal(Engine.tryRest(S, fire), false, 'an extinguished fire cannot be used twice');
  const fire2 = S.world.campfires.find(function (f) { return f.burning; });
  S.player.x = fire2.x; S.player.y = fire2.y + 26; S.player.hp = S.player.maxHp;
  assert.equal(Engine.tryRest(S, fire2), false, 'resting at full health is refused');
  assert.equal(fire2.burning, true, 'a refused rest must not waste the campfire');
  S.player.hp = 1;
  assert.equal(Engine.tryRest(S), true, 'rest finds the nearest burning fire automatically');
});

test('engine: hurt invulnerability window and death sequence', function () {
  const S = freshRun(106);
  S.mode = 'playing';
  S.player.invuln = 0;
  assert.equal(Engine.damagePlayer(S, 1, 1, 0), true);
  assert.equal(S.player.hp, Config.PLAYER.baseHp - 1);
  assert.equal(Engine.damagePlayer(S, 1, 1, 0), false, 'invulnerable after a hit');
  S.player.invuln = 0;
  S.player.hp = 1;
  assert.equal(Engine.damagePlayer(S, 5, 0, 1), true);
  assert.equal(S.player.hp, 0);
  assert.equal(S.mode, 'dying');
  step(S, 1.6);
  assert.equal(S.mode, 'gameover');
  assert.ok(S.result && S.result.won === false);
  assert.equal(S.result.kills, 0);
  assert.equal(S.result.hearts, 0);
});

test('engine: surviving the full timer wins, with the dawn bonus in the score', function () {
  const S = freshRun(107);
  S.aliveTime = Config.RUN_TIME - 0.02;
  S.kills = 12; S.killScore = 350; S.level = 4;
  Engine.update(S, 0.05);
  assert.equal(S.mode, 'victory');
  assert.ok(S.result && S.result.won === true);
  assert.equal(S.result.time, Config.RUN_TIME);
  assert.equal(S.score, 350 + Config.RUN_TIME * 5 + 3 * 25 + 1000);
  assert.equal(S.result.score, S.score);
  step(S, 0.5);
  assert.equal(S.result.won, true, 'victory state keeps the result intact');
});

test('engine: killing enemies awards score, experience sparks and kills', function () {
  const S = freshRun(108);
  const slime = Combat.makeEnemy(S, 'slime', { x: S.player.x + 60, y: S.player.y }, {});
  S.enemies.push(slime);
  const hp = slime.hp;
  Engine.damageEnemy(S, slime, 5, { silent: true });
  assert.equal(slime.hp, hp - 5);
  Engine.damageEnemy(S, slime, 999, { crit: true, knockback: 150, kx: 1, ky: 0 });
  assert.equal(slime.dead, true);
  assert.equal(S.kills, 1);
  assert.equal(S.killScore, Config.ENEMIES.slime.score);
  assert.ok(S.orbs.length >= 1);
  assert.equal(S.orbs.reduce(function (a, o) { return a + o.value; }, 0), slime.xpValue);
  const elite = Combat.makeEnemy(S, 'wraith', { x: S.player.x + 80, y: S.player.y }, { elite: true });
  assert.ok(elite.maxHp > Combat.makeEnemy(S, 'wraith', { x: 0, y: 0 }, {}).maxHp);
  S.enemies.push(elite);
  Engine.killEnemy(S, elite, {});
  assert.equal(S.kills, 2);
  assert.equal(S.killScore, Config.ENEMIES.slime.score + Config.ENEMIES.wraith.score * 3);
});

test('engine: XP sparks inside magnet range come home, and distant ones seek after a while', function () {
  const S = freshRun(109);
  S.orbs.length = 0;
  Engine.spawnOrb(S, S.player.x + 30, S.player.y, 1);
  const o1 = S.orbs[0]; o1.vx = 0; o1.vy = 0;
  step(S, 1.2);
  assert.equal(S.orbs.length, 0, 'nearby spark collected');
  assert.equal(S.xp, 1, 'spark added its experience');

  Engine.spawnOrb(S, S.player.x + 320, S.player.y, 2);
  const far = S.orbs[0]; far.vx = 0; far.vy = 0;
  step(S, 1.0);
  assert.equal(S.orbs.length, 1, 'distant fresh spark waits where it fell');
  far.age = 9.5;
  step(S, 3.2);
  assert.equal(S.orbs.length, 0, 'old distant spark is vacuumed up');
  assert.equal(S.xp, 3, 'vacuumed spark adds its experience');
  assert.equal(S.level, 1);
});

test('engine: dash grants brief invulnerability and a cooldown', function () {
  const S = freshRun(110);
  S.player.invuln = 0;
  S.input.mouseActive = false;
  // Pick a dash direction with clear ground ahead of the spawn clearing.
  let key = null, sx = 0, sy = 0;
  for (const opt of [['right', 1, 0], ['left', -1, 0], ['down', 0, 1]]) {
    const clear = [10, 20, 30, 40, 50, 60].every(function (d) {
      return !World.isBlocked(S.world, S.player.x + opt[1] * d, S.player.y + opt[2] * d, 6);
    });
    if (clear) { key = opt[0]; sx = opt[1]; sy = opt[2]; break; }
  }
  assert.ok(key, 'found a clear dash lane');
  S.input[key] = true;
  S.input.dashPressed = true;
  const x0 = S.player.x, y0 = S.player.y;
  Engine.update(S, 1 / 60);
  assert.ok(S.player.dashT > 0, 'dash started');
  assert.ok(S.player.dashCd > 2.0, 'dash went on cooldown');
  assert.ok(S.player.invuln > 0.2, 'dash grants invulnerability frames');
  assert.equal(Engine.damagePlayer(S, 1, -sx, -sy), false, 'no damage during dash i-frames');
  step(S, 0.15);
  const moved = (S.player.x - x0) * sx + (S.player.y - y0) * sy;
  assert.ok(moved > 25, 'dashed a good distance (' + moved.toFixed(1) + 'px)');
  assert.ok(S.player.dashCd > 1.5, 'cooldown ticks down from its maximum');
  assert.ok(S.ghosts.length >= 1, 'dash leaves afterimages');
  S.input[key] = false;
  // The dash cannot be used again while on cooldown.
  S.input.dashPressed = true;
  const cd = S.player.dashCd;
  Engine.update(S, 1 / 60);
  assert.ok(S.player.dashCd < cd + 0.001 && S.player.dashT <= 0, 'no second dash during cooldown');
});

test('engine: stag boss arrives on schedule and later enemies are tougher', function () {
  const S = freshRun(111);
  S.aliveTime = Config.BOSS_TIMES[0] - 0.02;
  S.bossSpawned[0] = false;
  step(S, 0.1);
  assert.ok(S.boss, 'first boss spawned');
  assert.equal(S.boss.def.isBoss, true);
  assert.equal(S.boss.bossIndex, 0);
  assert.equal(S.boss.name, 'Hollow Stag');
  assert.ok(S.boss.hp > Config.ENEMIES.boss.hp, 'boss hp scales with the night');
  const early = Combat.makeEnemy(S, 'slime', { x: 0, y: 0 }, {});
  S.aliveTime = 170;
  S.wave = Config.waveAt(170);
  assert.equal(S.wave, 9);
  const late = Combat.makeEnemy(S, 'slime', { x: 0, y: 0 }, {});
  assert.ok(late.maxHp > early.maxHp);
  assert.ok(late.speed > early.speed);
  assert.ok(late.xpValue > early.xpValue);
});

test('engine: cinder aura scorches enemies close by over time', function () {
  const S = freshRun(112);
  S.mode = 'playing';
  S.levels.aura = 3;
  Engine.applyStats(S);
  const near = Combat.makeEnemy(S, 'slime', { x: S.player.x + 10, y: S.player.y }, {});
  const far = Combat.makeEnemy(S, 'slime', { x: S.player.x + 200, y: S.player.y }, {});
  S.enemies.push(near, far);
  const nearHp = near.hp, farHp = far.hp;
  // Move the far slime out of the way each frame: it is static test scenery.
  S.enemies.forEach(function (e) { e.speed = 0; });
  step(S, 0.8);
  assert.ok(near.hp < nearHp || near.dead, 'near enemy is burned by the aura');
  assert.equal(far.hp, farHp, 'far enemy is untouched');
});

test('engine: frost bolts chill what they hit', function () {
  const S = freshRun(113);
  S.mode = 'playing';
  S.levels.frost = 2;
  Engine.applyStats(S);
  S.player.x = S.world.spawn.x; S.player.y = S.world.spawn.y;
  S.player.aimX = S.player.x + 100; S.player.aimY = S.player.y - 2;
  S.input.mouseActive = true; S.input.autoAim = false; S.input.firing = true;
  S.enemies.length = 0;
  // Place a sturdy target in front of the wanderer, on open ground.
  const e = Combat.makeEnemy(S, 'slime', { x: S.player.x + 42, y: S.player.y }, {});
  e.speed = 0; e.xpValue = 1;
  e.hp = e.maxHp = 500;
  S.enemies.push(e);
  let chilled = false;
  for (let i = 0; i < 90 && !chilled; i++) {
    S.input.firing = true; S.input.mouseActive = true; S.input.autoAim = false;
    S.player.aimX = e.x; S.player.aimY = e.y - 2;
    Engine.update(S, 1 / 60);
    if (e.slowT > 0 && e.slowFactor < 1) chilled = true;
  }
  S.input.firing = false;
  assert.ok(chilled, 'a frost bolt should slow the target');
  assert.ok(e.slowFactor <= 0.6 + 1e-9);
});

test('engine: a full night can be simulated headlessly without crashing', function () {
  const sim = require('./balance-sim.js');
  for (const seed of [3, 13]) {
    const r = sim.runOne(seed, false);
    assert.ok(r.time > 5 && r.time <= Config.RUN_TIME, 'valid run time, got ' + r.time);
    assert.ok(r.level >= 1);
    assert.ok(Number.isFinite(r.score) && r.score >= 0);
    assert.equal(r.errors, null);
  }
});
