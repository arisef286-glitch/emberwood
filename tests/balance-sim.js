/* Headless balance simulation for Emberwood.
   Runs a simple kiting bot through the real Engine + Combat code (no DOM)
   and reports survival rate, time, level and kills for a batch of seeds.
   Usage: node tests/balance-sim.js [runs=20] [startSeed=1] [verbose=0] */
'use strict';
const path = require('path');
const Config = require('../js/config.js');
const World = require('../js/world.js');
globalThis.Emberwood = Object.assign(globalThis.Emberwood || {}, { Config, World });
if (!globalThis.Emberwood.Combat) require('../js/combat.js');
if (!globalThis.Emberwood.Engine) require('../js/engine.js');
const E = globalThis.Emberwood;
const Engine = E.Engine;

const UPGRADE_ORDER = [
  'damage', 'firerate', 'multishot', 'vitality', 'aura', 'pierce',
  'crit', 'speed', 'dash', 'magnet', 'regen', 'frost'
];

function pickUpgrade(S) {
  const choices = S.upgradeChoices.slice();
  choices.sort(function (a, b) {
    return UPGRADE_ORDER.indexOf(a.id) - UPGRADE_ORDER.indexOf(b.id);
  });
  // Spread a point into vitality early so the bot has a cushion.
  if (S.levels.vitality < 2 && choices.some(function (c) { return c.id === 'vitality'; }) && S.level >= 3) {
    const v = choices.find(function (c) { return c.id === 'vitality'; });
    return Engine.chooseUpgrade(S, v.id);
  }
  return Engine.chooseUpgrade(S, choices[0].id);
}

function steer(S, seed) {
  const p = S.player, inp = S.input, w = S.world;
  inp.up = inp.down = inp.left = inp.right = false;
  inp.firing = true; inp.autoAim = true;
  let nx = 0, ny = 0;

  // Threat vector: away from close enemies.
  let nearest = null, nearestD = 1e9;
  for (const e of S.enemies) {
    if (e.dead) continue;
    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy) - e.radius;
    if (d < nearestD) { nearestD = d; nearest = e; }
    if (d < 120) {
      const k = Math.pow((120 - Math.max(0, d)) / 120, 1.5) * (e.def.isBoss ? 2.2 : 1);
      nx += (dx / (Math.hypot(dx, dy) || 1)) * k * 2.2;
      ny += (dy / (Math.hypot(dx, dy) || 1)) * k * 2.2;
    }
    // Sidestep around enemies to avoid getting cornered
    if (d < 70) {
      const px = -dy, py = dx, l = Math.hypot(px, py) || 1;
      nx += (px / l) * 0.7; ny += (py / l) * 0.7;
    }
  }

  // Head to a campfire when hurt.
  if (p.hp <= p.maxHp - 2) {
    let fire = null, fd = 1e9;
    for (const f of w.campfires) {
      if (!f.burning) continue;
      const d = Math.hypot(f.x - p.x, f.y - 4 - p.y);
      if (d < fd) { fd = d; fire = f; }
    }
    if (fire) {
      if (fd < 40) {
        if (p.hp < p.maxHp) Engine.tryRest(S, fire);
      } else if (nearestD > 60 || fd < 140) {
        nx += (fire.x - p.x) / fd * 1.4; ny += (fire.y - 4 - p.y) / fd * 1.4;
      }
    }
  }

  // Drift toward the middle of the map so the bot does not hug the border.
  const cx = w.width / 2, cy = w.height / 2;
  const cd = Math.hypot(cx - p.x, cy - p.y);
  if (cd > 170) { nx += (cx - p.x) / cd * 0.55; ny += (cy - p.y) / cd * 0.55; }

  // Wall avoidance: probe free directions.
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]];
  for (const d of dirs) {
    const free = !World.isBlocked(w, p.x + d[0] * 20, p.y + d[1] * 20, 5) && !World.isBlocked(w, p.x + d[0] * 38, p.y + d[1] * 38, 5);
    if (free) { nx += d[0] * 0.3; ny += d[1] * 0.3; }
    else { nx -= d[0] * 0.8; ny -= d[1] * 0.8; }
  }

  // Wobble to avoid getting stuck when no input dominates
  const wob = Math.sin(S.aliveTime * 1.7 + seed) * 0.35;
  const tx = nx + wob * 0.6, ty = ny - wob * 0.4;

  inp.right = tx > 0.18; inp.left = tx < -0.18;
  inp.down = ty > 0.18; inp.up = ty < -0.18;

  // Dash away when something is about to touch the player.
  if (nearestD < 30 && p.dashCd <= 0 && p.dashT <= 0) inp.dashPressed = true;
  if (S.boss && S.boss.windup > 0.35 && nearestD < 90 && p.dashCd <= 0) {
    inp.dashPressed = true;
  }
}

function runOne(seed, verbose) {
  const S = Engine.createRun(seed, 'playing');
  S.touchMode = false;
  Engine.resetInput(S);
  S.sfx.length = 0;
  const dt = 1 / 60;
  let steps = 0, upgradesChosen = 0, maxEnemies = 0, campfiresUsed = 0;
  const mark = {};
  let lastEvents = [];
  let hurtTicks = 0, fireMin = 1e9, hpLost = 0, lastHp = S.player.hp;
  while (S.mode === 'playing' || S.mode === 'upgrade' || S.mode === 'dying') {
    if (S.mode === 'upgrade') {
      pickUpgrade(S);
      upgradesChosen++;
      if (S.mode === 'playing') { S.input.autoAim = true; }
    }
    const firesBefore = S.world.campfires.filter(function (f) { return !f.burning; }).length;
    if (S.mode === 'playing') steer(S, seed);
    if (S.mode === 'playing' && S.player.hp < S.player.maxHp) {
      hurtTicks++;
      for (const f of S.world.campfires) {
        if (f.burning) fireMin = Math.min(fireMin, Math.hypot(f.x - S.player.x, f.y - 4 - S.player.y));
      }
    }
    const bossBefore = S.bossSpawned.slice();
    Engine.update(S, dt);
    const firesAfter = S.world.campfires.filter(function (f) { return !f.burning; }).length;
    if (firesAfter > firesBefore) campfiresUsed++;
    if (S.enemies.length > maxEnemies) maxEnemies = S.enemies.length;
    {
      if (S.bossSpawned[0] && !mark.boss1) { mark.boss1 = S.aliveTime; lastEvents.push('boss1@' + S.aliveTime.toFixed(0) + ' hp=' + S.player.hp + ' lvl=' + S.level); }
      if (S.bossSpawned[1] && !mark.boss2) { mark.boss2 = S.aliveTime; lastEvents.push('boss2@' + S.aliveTime.toFixed(0) + ' hp=' + S.player.hp + ' lvl=' + S.level + (S.boss && S.bossIndex === 0 ? ' boss1Alive@' + Math.round(100 * S.boss.hp / S.boss.maxHp) + '%' : '')); }
      if (!mark.w5 && S.wave >= 5) { mark.w5 = 1; lastEvents.push('wave5@' + S.aliveTime.toFixed(0) + ' hp=' + S.player.hp + ' lvl=' + S.level + ' kills=' + S.kills); }
      if (!mark.w8 && S.wave >= 8) { mark.w8 = 1; lastEvents.push('wave8@' + S.aliveTime.toFixed(0) + ' hp=' + S.player.hp + ' lvl=' + S.level + ' kills=' + S.kills); }
    }
    steps++;
    if (steps > 60 * 260) { throw new Error('run exceeded max steps'); }
  }
  const r = S.result || { won: false, time: S.aliveTime, kills: S.kills, level: S.level, wave: S.wave, score: 0, bosses: S.bossesKilled };
  if (S.boss && !S.boss.dead) lastEvents.push('bossAlive@' + Math.round(100 * S.boss.hp / S.boss.maxHp) + '%');
  return {
    seed: seed, won: r.won, time: +r.time.toFixed(1), kills: r.kills, level: r.level, wave: r.wave,
    score: r.score, bosses: r.bosses, campfiresUsed: campfiresUsed, upgrades: upgradesChosen,
    maxEnemies: maxEnemies, bossTimes: [mark.boss1 || null, mark.boss2 || null], events: lastEvents,
    hurtTicks: hurtTicks, fireMin: fireMin === 1e9 ? null : +fireMin.toFixed(1), orbsLeft: S.orbs.length,
    levels: Object.assign({}, S.levels), errors: S.lastError || null
  };
}

function main() {
  const runs = parseInt(process.argv[2] || '20', 10);
  const startSeed = parseInt(process.argv[3] || '1', 10);
  const verbose = process.argv[4] === '1';
  const results = [];
  for (let i = 0; i < runs; i++) {
    const seed = startSeed + i;
    try {
      const r = runOne(seed, verbose || runs === 1);
      results.push(r);
      console.log(
        'seed ' + String(seed).padStart(3) + '  ' + (r.won ? 'DAWN   ' : 'FALLEN ') +
        ' t=' + String(r.time).padStart(5) + '  lvl=' + String(r.level).padStart(2) +
        '  kills=' + String(r.kills).padStart(3) + '  wave=' + r.wave +
        '  score=' + String(r.score).padStart(5) + '  bosses=' + r.bosses +
        '  fires=' + r.campfiresUsed + '  maxFoes=' + String(r.maxEnemies).padStart(2) +
        (r.events.length ? '  [' + r.events.join(' | ') + ']' : '') +
        (verbose ? '  hurtTicks=' + r.hurtTicks + ' fireMin=' + r.fireMin + ' orbsLeft=' + r.orbsLeft + ' lv=' + JSON.stringify(r.levels) : '')
      );
    } catch (err) {
      console.log('seed ' + seed + '  CRASH: ' + (err && err.stack || err));
      results.push({ seed: seed, crash: String(err) });
    }
  }
  const ok = results.filter(function (r) { return !r.crash; });
  const wins = ok.filter(function (r) { return r.won; });
  const avg = function (f) { return ok.length ? (ok.reduce(function (a, r) { return a + f(r); }, 0) / ok.length) : 0; };
  console.log('\n=== ' + runs + ' runs ===');
  console.log('survived: ' + wins.length + '/' + ok.length + ' (' + Math.round(100 * wins.length / Math.max(1, ok.length)) + '%)');
  console.log('avg time: ' + avg(function (r) { return r.time; }).toFixed(1) + 's  avg level: ' + avg(function (r) { return r.level; }).toFixed(1) + '  avg kills: ' + avg(function (r) { return r.kills; }).toFixed(1) + '  avg score: ' + Math.round(avg(function (r) { return r.score; })) + '  bosses felled: ' + ok.reduce(function (a, r) { return a + r.bosses; }, 0));
  const deaths = ok.filter(function (r) { return !r.won; });
  if (deaths.length) {
    const buckets = {};
    for (const d of deaths) { const b = Math.floor(d.time / 30) * 30; buckets[b] = (buckets[b] || 0) + 1; }
    console.log('deaths by 30s bucket:', JSON.stringify(buckets));
  }
  if (results.some(function (r) { return r.crash; })) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = { runOne: runOne, pickUpgrade: pickUpgrade };
