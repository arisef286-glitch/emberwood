/* Emberwood — game tuning, upgrades, enemy definitions and pure helpers.
   Works as a classic browser script and as a CommonJS module (for tests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Emberwood = root.Emberwood || {};
    root.Emberwood.Config = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VIEW = { W: 640, H: 360 };
  const TILE = 16;
  const WORLD_TILES = 56;
  const RUN_TIME = 180;          // seconds until dawn
  const DAWN_START = 146;        // darkness begins to lift here
  const BOSS_TIMES = [66, 132];  // seconds into the run
  const MAX_ENEMIES = 75;

  const PLAYER = {
    radius: 5,
    baseHp: 6,
    baseDamage: 14,
    baseFireRate: 2.5,       // shots per second
    projectileSpeed: 300,
    baseSpeed: 94,
    baseDashCooldown: 2.4,
    dashSpeed: 300,
    dashTime: 0.15,
    dashInvuln: 0.28,
    hurtInvuln: 1.1,
    baseMagnet: 60,
    critMultiplier: 2,
    startXp: 0
  };

  const WAVE_INTERVALS = [1.45, 1.25, 1.1, 0.98, 0.88, 0.8, 0.72, 0.66, 0.6];
  const WAVE_NAMES = [
    'Dusk', 'Rustling Grass', 'Wingbeats', 'Rattling Bones', 'Whispers',
    'Hollow Howls', 'Gathering Dark', 'The Long Night', 'Last Hour'
  ];

  const ENEMIES = {
    slime: {
      name: 'Moss Slime', hp: 26, speed: 36, radius: 6, damage: 1, xp: 1, score: 10,
      flying: false, ranged: false, isBoss: false, knockback: 150, orb: '#7ee081'
    },
    bat: {
      name: 'Dusk Bat', hp: 15, speed: 78, radius: 5, damage: 1, xp: 1, score: 15,
      flying: true, ranged: false, isBoss: false, knockback: 190, orb: '#c59bff'
    },
    skeleton: {
      name: 'Bone Walker', hp: 40, speed: 32, radius: 6, damage: 1, xp: 2, score: 20,
      flying: false, ranged: true, isBoss: false, knockback: 110, orb: '#f4ead0'
    },
    wraith: {
      name: 'Hollow Wraith', hp: 58, speed: 49, radius: 7, damage: 2, xp: 3, score: 35,
      flying: true, ranged: false, isBoss: false, knockback: 80, orb: '#8ff5ef'
    },
    boss: {
      name: 'Hollow Stag', hp: 320, speed: 27, radius: 15, damage: 2, xp: 50, score: 500,
      flying: false, ranged: false, isBoss: true, knockback: 0, orb: '#ff9a4d'
    }
  };

  const ENEMY_WEIGHTS = {
    1: { slime: 100 },
    2: { slime: 70, bat: 30 },
    3: { slime: 50, bat: 28, skeleton: 22 },
    4: { slime: 42, bat: 28, skeleton: 20, wraith: 10 },
    5: { slime: 35, bat: 26, skeleton: 22, wraith: 17 },
    6: { slime: 32, bat: 26, skeleton: 23, wraith: 19 },
    7: { slime: 30, bat: 25, skeleton: 24, wraith: 21 },
    8: { slime: 28, bat: 25, skeleton: 24, wraith: 23 },
    9: { slime: 27, bat: 24, skeleton: 25, wraith: 24 }
  };

  const UPGRADES = [
    { id: 'damage', name: 'Ember Edge', max: 6, icon: 'bolt', desc: '+30% bolt damage.' },
    { id: 'firerate', name: 'Quick Hands', max: 6, icon: 'fire', desc: '+20% attack speed.' },
    { id: 'multishot', name: 'Twin Embers', max: 4, icon: 'fan', desc: '+1 bolt per shot.' },
    { id: 'pierce', name: 'Piercing Light', max: 4, icon: 'arrow', desc: 'Bolts pierce +1 foe.' },
    { id: 'speed', name: 'Fleet Feet', max: 5, icon: 'boot', desc: '+10% movement speed.' },
    { id: 'vitality', name: 'Kindled Heart', max: 5, icon: 'heart', desc: '+1 max heart. Heal 1 heart.' },
    { id: 'dash', name: 'Ash Step', max: 4, icon: 'wind', desc: '-20% dash cooldown.' },
    { id: 'aura', name: 'Cinder Aura', max: 5, icon: 'ring', desc: 'Scorch nearby foes over time.' },
    { id: 'magnet', name: 'Spark Magnet', max: 4, icon: 'magnet', desc: '+40% spark pickup reach.' },
    { id: 'regen', name: 'Slow Burn', max: 3, icon: 'leaf', desc: 'Mend 1 heart over time. Faster each level.' },
    { id: 'crit', name: 'Lucky Spark', max: 5, icon: 'star', desc: '+8% chance to deal double damage.' },
    { id: 'frost', name: 'Frost Ember', max: 3, icon: 'snow', desc: 'Bolts chill foes, slowing them. Stronger each level.' }
  ];

  const MINI_ICONS = {
    bolt: '...###...|..#O##...|..#OO##..|.#OOOO#..|.#OOOO#..|..#OO#...|...#O#...|....#....|.........',
    fire: '....#....|...##....|..#OO#...|.#OOOO#..|.#OOOOO#.|##OO#OO##|#OO###OO#|.#OOOOO#.|..#####..',
    fan: '..#...#..|..#O#O#..|.#OO#OO#.|.#OO#OO#.|..#O#O#..|..#...#..|.........|.........|.........',
    arrow: '....##...|....###..|####OO##.|##OOOOOO#|####OO##.|....###..|....##...|.........|.........',
    boot: '.#OO#....|.#OO#....|.#OO#....|.#OO#....|.#OOO#...|.#OOOO##.|#OOOOOOO#|########.|.........',
    heart: '.##...##.|#OO#.#OO#|#OOOOOOO#|#OOOOOOO#|.#OOOOO#.|..#OOO#..|...#O#...|....#....|.........',
    wind: '..####...|.#OOOO#..|#OO##OO#.|#OO#.#OO#|#OO#..#O#|#OO##OO#.|.#OOOO#..|..####...|.........',
    ring: '..#####..|.#OOOOO#.|#OO###OO#|#O#...#O#|#O#...#O#|#OO###OO#|.#OOOOO#.|..#####..|.........',
    magnet: '.##...##.|#OO#.#OO#|#OO#.#OO#|#OO#.#OO#|#OO###OO#|.#OOOOO#.|..#OOO#..|...###...|....#....',
    leaf: '.....###.|...##OO#.|..#OOOO#.|.#OO#OO#.|.#O#OO#..|.#OOOO#..|..#OO#...|...##....|.........',
    star: '....#....|...###...|...###...|####O####|.#OOOOO#.|..##O##..|..#O#O#..|.#O#.#O#.|.........',
    snow: '..#.#.#..|...###...|.#.#O#.#.|##OOOOO##|.#.#O#.#.|...###...|..#.#.#..|.........|.........'
  };

  // Convert the compact pipe-separated icon art into row arrays.
  for (const iconName in MINI_ICONS) MINI_ICONS[iconName] = MINI_ICONS[iconName].split('|');

  function xpNeeded(level) {
    // level 1 -> 6, then a gently accelerating curve: 6, 9, 13, 18, 23, 29, 35, 42, 50, 59...
    return 4 + Math.round(level * level * 0.35 + level * 2);
  }

  function waveAt(time) {
    return Math.max(1, Math.min(9, Math.floor(time / 20) + 1));
  }

  function waveInterval(wave) {
    return WAVE_INTERVALS[Math.max(0, Math.min(WAVE_INTERVALS.length - 1, wave - 1))];
  }

  function hpScaleAt(time) {
    const wave = waveAt(time);
    return 1 + 0.12 * (wave - 1) + Math.max(0, time - 160) * 0.006;
  }

  function speedScaleAt(time) {
    const wave = waveAt(time);
    return 1 + Math.min(0.22, 0.022 * (wave - 1));
  }

  function emptyLevels() {
    const levels = {};
    for (const u of UPGRADES) levels[u.id] = 0;
    return levels;
  }

  function computeStats(levels, hpNow) {
    const lv = Object.assign(emptyLevels(), levels || {});
    const stats = {
      maxHp: PLAYER.baseHp + lv.vitality,
      damage: PLAYER.baseDamage * Math.pow(1.30, lv.damage),
      fireRate: PLAYER.baseFireRate * Math.pow(1.20, lv.firerate),
      projectileSpeed: PLAYER.projectileSpeed,
      multishot: 1 + lv.multishot,
      pierce: lv.pierce,
      speed: Math.min(155, PLAYER.baseSpeed * Math.pow(1.10, lv.speed)),
      dashCooldown: Math.max(0.8, PLAYER.baseDashCooldown * Math.pow(0.8, lv.dash)),
      magnet: PLAYER.baseMagnet * Math.pow(1.4, lv.magnet),
      critChance: 0.08 * lv.crit,
      critMultiplier: PLAYER.critMultiplier,
      auraLevel: lv.aura,
      auraRadius: lv.aura > 0 ? 42 + lv.aura * 7 : 0,
      auraDps: lv.aura > 0 ? 6 + lv.aura * 6 : 0,
      regenLevel: lv.regen,
      regenInterval: [Infinity, 24, 16, 11][lv.regen] || Infinity,
      frostLevel: lv.frost,
      frostFactor: [1, 0.72, 0.6, 0.5][lv.frost] || 1,
      frostDuration: 1.4,
      levels: lv
    };
    return stats;
  }

  function pickWeighted(weights, rng) {
    let total = 0;
    for (const k in weights) total += weights[k];
    let roll = rng() * total;
    for (const k in weights) {
      roll -= weights[k];
      if (roll <= 0) return k;
    }
    return Object.keys(weights)[0];
  }

  function rollUpgrades(rng, levels, count) {
    const pool = UPGRADES.filter(function (u) { return (levels[u.id] || 0) < u.max; });
    // Fisher-Yates with the supplied rng
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    return pool.slice(0, count || 3);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function formatTime(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  return {
    VIEW: VIEW, TILE: TILE, WORLD_TILES: WORLD_TILES, RUN_TIME: RUN_TIME,
    DAWN_START: DAWN_START, BOSS_TIMES: BOSS_TIMES, MAX_ENEMIES: MAX_ENEMIES,
    PLAYER: PLAYER, WAVE_INTERVALS: WAVE_INTERVALS, WAVE_NAMES: WAVE_NAMES,
    ENEMIES: ENEMIES, ENEMY_WEIGHTS: ENEMY_WEIGHTS, UPGRADES: UPGRADES,
    MINI_ICONS: MINI_ICONS, xpNeeded: xpNeeded, waveAt: waveAt,
    waveInterval: waveInterval, hpScaleAt: hpScaleAt, speedScaleAt: speedScaleAt,
    emptyLevels: emptyLevels, computeStats: computeStats, pickWeighted: pickWeighted,
    rollUpgrades: rollUpgrades, clamp: clamp, lerp: lerp, formatTime: formatTime
  };
});
