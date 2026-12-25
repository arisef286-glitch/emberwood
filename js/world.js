/* Emberwood — deterministic world generation and tile collision.
   Pure logic: no DOM needed, so it can be unit-tested in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'));
  } else {
    root.Emberwood = root.Emberwood || {};
    root.Emberwood.World = factory(root.Emberwood.Config);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  const TILES = { GRASS: 0, DIRT: 1, WATER: 2, SAND: 3 };
  const TAU = Math.PI * 2;
  const MARGIN_TILES = 2;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, seed) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 144665)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function generate(seed) {
    seed = (seed >>> 0) || 1;
    const cols = Config.WORLD_TILES;
    const rows = Config.WORLD_TILES;
    const ts = Config.TILE;
    const rng = mulberry32(seed);
    const tiles = new Uint8Array(cols * rows);
    const solid = new Uint8Array(cols * rows);
    const noObject = new Uint8Array(cols * rows);
    const anyOcc = new Uint8Array(cols * rows);
    const solidOcc = new Uint8Array(cols * rows);
    const objects = [];
    const campfires = [];
    const center = { tx: Math.floor(cols / 2), ty: Math.floor(rows / 2) };
    const idx = function (tx, ty) { return ty * cols + tx; };
    const inMap = function (tx, ty) { return tx >= 0 && ty >= 0 && tx < cols && ty < rows; };
    const markCircle = function (arr, ctx, cty, rad, value) {
      const r = Math.ceil(rad);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const tx = ctx + dx, ty = cty + dy;
          if (inMap(tx, ty)) arr[idx(tx, ty)] = value;
        }
      }
      return arr;
    };

    // ---- 1. Campfire sites (center + three scattered shrines) -------------
    const sites = [{ tx: center.tx, ty: center.ty, main: true }];
    const angle0 = rng() * TAU;
    for (let i = 0; i < 3; i++) {
      for (let attempt = 0; attempt < 80; attempt++) {
        const angle = angle0 + i * (TAU / 3) + (rng() - 0.5) * 0.75;
        const dist = 11.5 + rng() * 5;
        const tx = Math.round(center.tx + Math.cos(angle) * dist);
        const ty = Math.round(center.ty + Math.sin(angle) * dist);
        if (tx < 7 || ty < 7 || tx > cols - 8 || ty > rows - 8) continue;
        let ok = true;
        for (const s of sites) {
          if (Math.hypot(s.tx - tx, s.ty - ty) < 7.5) { ok = false; break; }
        }
        if (ok) { sites.push({ tx: tx, ty: ty, main: false }); break; }
      }
    }

    // ---- 2. Ponds ----------------------------------------------------------
    const ponds = [];
    for (let p = 0; p < 2; p++) {
      for (let attempt = 0; attempt < 120; attempt++) {
        const angle = rng() * TAU;
        const dist = 10 + rng() * 10;
        const tx = Math.round(center.tx + Math.cos(angle) * dist);
        const ty = Math.round(center.ty + Math.sin(angle) * dist);
        if (tx < 7 || ty < 7 || tx > cols - 8 || ty > rows - 8) continue;
        const radius = 2.0 + rng() * 1.15;
        let ok = true;
        for (const s of sites) {
          if (Math.hypot(s.tx - tx, s.ty - ty) < radius + 5.2) { ok = false; break; }
        }
        if (ok) {
          for (const q of ponds) {
            if (Math.hypot(q.tx - tx, q.ty - ty) < radius + q.radius + 5) { ok = false; break; }
          }
        }
        if (ok) { ponds.push({ tx: tx, ty: ty, radius: radius, phase: rng() * TAU }); break; }
      }
    }
    for (const pond of ponds) {
      const r = Math.ceil(pond.radius + 2.2);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const tx = pond.tx + dx, ty = pond.ty + dy;
          if (!inMap(tx, ty)) continue;
          const d = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const wobble = 1 + 0.16 * Math.sin(ang * 3 + pond.phase) + 0.09 * Math.sin(ang * 5 - pond.phase * 2);
          const re = pond.radius * wobble;
          const i = idx(tx, ty);
          if (d < re + 1.25) {
            if (tiles[i] === TILES.GRASS) tiles[i] = TILES.SAND;
            if (d < re) tiles[i] = TILES.WATER;
            noObject[i] = 1;
          }
        }
      }
    }

    // ---- 3. Clearings ------------------------------------------------------
    function carveClearing(ctx, cty, radius, phase) {
      const r = Math.ceil(radius + 0.8);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const tx = ctx + dx, ty = cty + dy;
          if (!inMap(tx, ty)) continue;
          const ang = Math.atan2(dy, dx);
          const edge = radius + 0.45 * Math.sin(ang * 4 + phase) + 0.25 * Math.sin(ang * 7 - phase);
          if (Math.hypot(dx, dy) <= edge) {
            const i = idx(tx, ty);
            if (tiles[i] === TILES.GRASS) tiles[i] = TILES.DIRT;
            if (tiles[i] !== TILES.WATER) noObject[i] = 1;
          }
        }
      }
    }
    carveClearing(center.tx, center.ty, 2.75, rng() * TAU);
    for (const s of sites) {
      if (!s.main) carveClearing(s.tx, s.ty, 1.6, rng() * TAU);
    }

    // ---- 4. Winding dirt paths --------------------------------------------
    function carvePathTile(tx, ty) {
      if (!inMap(tx, ty)) return;
      const i = idx(tx, ty);
      if (tiles[i] === TILES.GRASS) tiles[i] = TILES.DIRT;
      if (tiles[i] !== TILES.WATER) noObject[i] = 1;
      if (rng() < 0.28) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const d = dirs[Math.floor(rng() * 4)];
        const nx = tx + d[0], ny = ty + d[1];
        if (inMap(nx, ny)) {
          const ni = idx(nx, ny);
          if (tiles[ni] === TILES.GRASS) { tiles[ni] = TILES.DIRT; noObject[ni] = 1; }
        }
      }
    }
    for (const s of sites) {
      if (s.main) continue;
      const dx = s.tx - center.tx, dy = s.ty - center.ty;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      let x = Math.round(center.tx + ux * 2.2);
      let y = Math.round(center.ty + uy * 2.2);
      let guard = 0;
      while (Math.hypot(s.tx - x, s.ty - y) > 1.4 && guard++ < 320) {
        const roll = rng();
        let sx = 0, sy = 0;
        if (roll < 0.56) {
          if (Math.abs(s.tx - x) >= Math.abs(s.ty - y) && s.tx !== x) sx = Math.sign(s.tx - x);
          else if (s.ty !== y) sy = Math.sign(s.ty - y);
          else sx = Math.sign(s.tx - x);
        } else if (roll < 0.74) {
          if (rng() < 0.5 && s.tx !== x) sx = Math.sign(s.tx - x);
          else sy = Math.sign(s.ty - y);
        } else {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          const d = dirs[Math.floor(rng() * 4)];
          sx = d[0]; sy = d[1];
        }
        x = Math.max(4, Math.min(cols - 5, x + sx));
        y = Math.max(4, Math.min(rows - 5, y + sy));
        carvePathTile(x, y);
      }
    }

    // ---- 5. Reserve campfire surroundings ----------------------------------
    for (const s of sites) {
      markCircle(noObject, s.tx, s.ty, 2.3, 1);
      if (inMap(s.tx, s.ty)) tiles[idx(s.tx, s.ty)] = TILES.DIRT;
    }

    // ---- 6. Border forest wall ---------------------------------------------
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        if (tx < MARGIN_TILES || ty < MARGIN_TILES || tx >= cols - MARGIN_TILES || ty >= rows - MARGIN_TILES) {
          solid[idx(tx, ty)] = 1;
        }
      }
    }

    function addTree(tx, ty, border, variantRng) {
      const isPine = variantRng() < 0.48;
      const x = tx * ts + 8 + (variantRng() - 0.5) * 6;
      const y = ty * ts + 13 + (variantRng() - 0.5) * 3;
      const obj = {
        type: isPine ? 'pine' : 'oak',
        tx: tx, ty: ty, x: x, y: y, sortY: y - 2,
        variant: Math.floor(variantRng() * 3),
        solid: true, border: !!border
      };
      objects.push(obj);
      solid[idx(tx, ty)] = 1;
      anyOcc[idx(tx, ty)] = 1;
      solidOcc[idx(tx, ty)] = 1;
      return obj;
    }

    // Border trees get placed first so the forest edge reads as dense.
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        if (tx < MARGIN_TILES || ty < MARGIN_TILES || tx >= cols - MARGIN_TILES || ty >= rows - MARGIN_TILES) {
          if (rng() < 0.78) addTree(tx, ty, true, rng);
        }
      }
    }

    function neighborSolid(tx, ty) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = tx + dx, ny = ty + dy;
          if (inMap(nx, ny) && solidOcc[idx(nx, ny)]) return true;
        }
      }
      return false;
    }
    function neighborAny(tx, ty) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = tx + dx, ny = ty + dy;
          if (inMap(nx, ny) && anyOcc[idx(nx, ny)]) return true;
        }
      }
      return false;
    }

    // ---- 7. Scatter objects ------------------------------------------------
    for (let ty = MARGIN_TILES; ty < rows - MARGIN_TILES; ty++) {
      for (let tx = MARGIN_TILES; tx < cols - MARGIN_TILES; tx++) {
        const i = idx(tx, ty);
        if (tiles[i] !== TILES.GRASS) continue;
        if (noObject[i] || anyOcc[i]) continue;
        const distC = Math.hypot(tx - center.tx, ty - center.ty);
        if (distC < 7) continue; // keep the opening clearing breathable

        // Is this tile close to a dirt path? Allow fewer solid objects there.
        let nearDirt = false;
        for (let dy = -1; dy <= 1 && !nearDirt; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx, ny = ty + dy;
            if (inMap(nx, ny) && tiles[idx(nx, ny)] === TILES.DIRT) { nearDirt = true; break; }
          }
        }

        const roll = rng();
        const dense = Math.max(0, Math.min(1, (distC - 7) / 15));
        const treeChance = (0.055 + 0.125 * dense) * (nearDirt ? 0.18 : 1);
        if (roll < treeChance) {
          if (!neighborSolid(tx, ty) && !neighborAny(tx, ty)) addTree(tx, ty, false, rng);
          continue;
        }
        if (roll < treeChance + 0.038) {
          if (!neighborSolid(tx, ty) && !neighborAny(tx, ty)) {
            const x = tx * ts + 8 + (rng() - 0.5) * 5;
            const y = ty * ts + 12 + (rng() - 0.5) * 3;
            objects.push({
              type: 'rock', tx: tx, ty: ty, x: x, y: y, sortY: y - 1,
              variant: Math.floor(rng() * 4), solid: true, border: false
            });
            solid[i] = 1; solidOcc[i] = 1; anyOcc[i] = 1;
          }
          continue;
        }
        if (roll < treeChance + 0.038 + 0.035) {
          if (!neighborAny(tx, ty)) {
            const x = tx * ts + 8 + (rng() - 0.5) * 6;
            const y = ty * ts + 12 + (rng() - 0.5) * 4;
            objects.push({
              type: 'bush', tx: tx, ty: ty, x: x, y: y, sortY: y - 1,
              variant: Math.floor(rng() * 3), solid: false, border: false
            });
            anyOcc[i] = 1;
          }
        }
      }
    }

    // ---- 8. Campfires (placed last so they always exist) -------------------
    for (const s of sites) {
      const i = idx(s.tx, s.ty);
      solid[i] = 1;
      const obj = {
        type: 'campfire', tx: s.tx, ty: s.ty,
        x: s.tx * ts + 8, y: s.ty * ts + 15, sortY: s.ty * ts + 13,
        main: !!s.main, burning: true, used: false, flicker: rng() * 20, solid: true
      };
      objects.push(obj);
      campfires.push(obj);
    }

    const world = {
      seed: seed, cols: cols, rows: rows, tileSize: ts,
      width: cols * ts, height: rows * ts,
      tiles: tiles, solid: solid, objects: objects, campfires: campfires,
      sites: sites, center: center, ponds: ponds,
      spawn: { x: center.tx * ts + 8, y: center.ty * ts + 8 + 34 }
    };
    return world;
  }

  function inBounds(world, tx, ty) {
    return tx >= 0 && ty >= 0 && tx < world.cols && ty < world.rows;
  }

  function tileAt(world, tx, ty) {
    if (!inBounds(world, tx, ty)) return TILES.GRASS;
    return world.tiles[ty * world.cols + tx];
  }

  function isSolidTile(world, tx, ty) {
    if (!inBounds(world, tx, ty)) return true;
    return world.solid[ty * world.cols + tx] === 1;
  }

  function isSolidAt(world, x, y) {
    const ts = world.tileSize;
    return isSolidTile(world, Math.floor(x / ts), Math.floor(y / ts));
  }

  function isBlocked(world, x, y, r) {
    const ts = world.tileSize;
    const k = r * 0.72;
    if (x - r < MARGIN_TILES * ts || y - r < MARGIN_TILES * ts ||
        x + r > world.width - MARGIN_TILES * ts || y + r > world.height - MARGIN_TILES * ts) {
      return true;
    }
    const pts = [
      [x - r, y], [x + r, y], [x, y - r], [x, y + r],
      [x - k, y - k], [x + k, y - k], [x - k, y + k], [x + k, y + k]
    ];
    for (let i = 0; i < pts.length; i++) {
      const tx = Math.floor(pts[i][0] / ts), ty = Math.floor(pts[i][1] / ts);
      if (isSolidTile(world, tx, ty)) return true;
    }
    return false;
  }

  function clampFly(world, x, y) {
    const lo = (MARGIN_TILES + 0.5) * world.tileSize;
    const hiX = world.width - lo, hiY = world.height - lo;
    return {
      x: x < lo + 16 ? lo + 16 : (x > hiX - 16 ? hiX - 16 : x),
      y: y < lo + 16 ? lo + 16 : (y > hiY - 16 ? hiY - 16 : y)
    };
  }

  // Axis-separated movement gives pleasant wall sliding for circles.
  function moveEntity(world, x, y, dx, dy, r, flying) {
    if (flying) return clampFly(world, x + dx, y + dy);
    let nx = x, ny = y;
    if (dx !== 0 && !isBlocked(world, x + dx, y, r)) nx = x + dx;
    if (dy !== 0 && !isBlocked(world, nx, y + dy, r)) ny = y + dy;
    return { x: nx, y: ny };
  }

  function hasLineOfSight(world, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    const steps = Math.ceil(dist / 4);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (isSolidAt(world, x0 + dx * t, y0 + dy * t)) return false;
    }
    return true;
  }

  function randomOpenPoint(world, rng, r, minFromCenter) {
    const ts = world.tileSize;
    const lo = (MARGIN_TILES + 1) * ts + r;
    for (let attempt = 0; attempt < 300; attempt++) {
      const x = lo + rng() * (world.width - lo * 2);
      const y = lo + rng() * (world.height - lo * 2);
      if (isBlocked(world, x, y, r)) continue;
      if (minFromCenter && Math.hypot(x - world.spawn.x, y - world.spawn.y) < minFromCenter) continue;
      return { x: x, y: y };
    }
    return { x: world.spawn.x, y: world.spawn.y };
  }

  // Spawns on a ring around the player, preferring open ground more than
  // ~250px away so foes never materialise on top of the wanderer.
  function findSpawnPoint(world, cx, cy, rng, minR, maxR) {
    minR = minR || 330; maxR = maxR || 390;
    const ts = world.tileSize;
    const lo = (MARGIN_TILES + 1) * ts + 8;
    const hiX = world.width - lo, hiY = world.height - lo;
    let fallback = null;
    for (let attempt = 0; attempt < 56; attempt++) {
      const angle = rng() * TAU;
      const dist = minR + rng() * (maxR - minR);
      let x = cx + Math.cos(angle) * dist;
      let y = cy + Math.sin(angle) * dist;
      x = Math.max(lo, Math.min(hiX, x));
      y = Math.max(lo, Math.min(hiY, y));
      if (isBlocked(world, x, y, 9)) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < 235) continue;
      // Flying enemies can spawn over water, grounded ones need real room.
      if (!fallback || d > fallback.d) fallback = { x: x, y: y, d: d };
      if (d > 290) return { x: x, y: y };
    }
    if (fallback) return { x: fallback.x, y: fallback.y };
    let best = null;
    for (let attempt = 0; attempt < 240; attempt++) {
      const x = lo + rng() * (hiX - lo);
      const y = lo + rng() * (hiY - lo);
      if (isBlocked(world, x, y, 9)) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < 220) continue;
      if (!best || d > best.d) best = { x: x, y: y, d: d };
      if (d > 300) return { x: x, y: y };
    }
    return best ? { x: best.x, y: best.y } : randomOpenPoint(world, rng, 9, 200);
  }

  return {
    TILES: TILES, generate: generate, mulberry32: mulberry32, hash2: hash2,
    tileAt: tileAt, isSolidTile: isSolidTile, isSolidAt: isSolidAt,
    isBlocked: isBlocked, moveEntity: moveEntity, clampFly: clampFly,
    hasLineOfSight: hasLineOfSight, findSpawnPoint: findSpawnPoint,
    randomOpenPoint: randomOpenPoint, inBounds: inBounds
  };
});
