# Emberwood

**A cozy-dark, top-down pixel-art survival game that runs in your browser.**

Outlast the Hollow Night. For three minutes, waves of moss slimes, dusk bats, bone walkers and hollow wraiths close in through a moonlit forest. Gather embers of experience, choose a boon at every level, warm yourself at dying campfires, and stand your ground when the **Hollow Stag** — and later its **Elder** — lowers its antlers to charge. Survive until dawn and watch the dark lift.

No build step, no install, no dependencies. Just open it and play.

> **Play online:** <https://arisef286-glitch.github.io/emberwood/>

---

## Features

- **One 3-minute night, endlessly replayable** — procedurally generated forest every run (trees, boulders, bushes, ponds and four campfires), randomized boons, and a persistent best score.
- **9 escalating waves** across 180 seconds, from *Dusk* to *Last Hour*, with elites mixing in from wave 4.
- **Two boss encounters** — the **Hollow Stag** at 1:06 and the enraged **Elder Stag** at 2:12. Both telegraph charges with a red flash, summon bats, enrage at half health, and can be baited into stunning themselves on trees.
- **12 stackable boons** with 54 total levels — multishot, piercing bolts, cinder aura, frost embers, crits, dash cooldown, regeneration, extra hearts, spark magnet and more. Level-ups queue up and let you draft one of three cards.
- **Campfire rest stops** — stand by a lit fire and rest to mend 2 hearts. Each fire burns out after one use, so route your kiting around them.
- **Game feel** — hit flash, knockback, screen shake, dash afterimages, ember particles, daybreak lighting that warms as dawn approaches, floating damage numbers, Y-sorted sprites, and a minimap.
- **Procedural pixel art and audio** — every sprite is painted at runtime onto 16px canvases; every sound effect and the layered ambient soundtrack are synthesized live with the Web Audio API (no audio files). Music intensity rises in later waves and pauses with the game.
- **Keyboard + mouse or touch** — WASD/arrows, mouse aim, hold to fire; on phones and tablets a virtual stick appears with auto-aim and a DASH button.
- **Playable offline (PWA)** — installable, with a service worker that caches the whole game after the first visit. Works in Chrome, Edge, Firefox and Safari on **Windows, macOS and Linux**.
- **Accessible & respectful** — keyboard-navigable menus, focus rings, an ARIA live region for announcements, and reduced-motion support.

---

## Controls

| Action | Input |
| --- | --- |
| Move | `W` `A` `S` `D` or arrow keys |
| Aim | Mouse |
| Fire ember bolts | Hold left mouse button |
| Dash (brief invulnerability) | `Space` |
| Rest at a lit campfire (+2 hearts) | `E` while standing beside it |
| Choose a boon | Click a card, or press `1` `2` `3` |
| Pause / resume | `P` or `Esc` |
| Mute / unmute | `M` |

**Touch:** drag the virtual stick (bottom-left) to move; ember bolts auto-aim at the nearest foe. Tap **DASH** (bottom-right) to dash.

### Tips

- You can fire while resting at a campfire: standing by it and pressing **E** heals 2 hearts without stopping your attack.
- The Hollow Stag's antlers flash a red **!** before it charges. Dash sideways at the last moment, or sidestep behind a tree and let it stun itself.
- Bosses drop a big bundle of sparks — collect them and your next boon is usually waiting.
- Sparks left behind while kiting come back to you on their own after a few seconds (and are vacuumed up after about nine), so it's safe to move on.
- At half health the Stag **enrages**: it speeds up and charges more often.

---

## Run it locally

**Option A — bundled dev server (needs Node 18+):**

```bash
npm start            # http://127.0.0.1:8080
# or pick a port:  node tools/serve.js 9000
```

**Option B — any static file server:**

```bash
python -m http.server 8080
# then open http://localhost:8080
```

**Option C — just double-click `index.html`.** The game runs from `file://` too; only the service worker (offline install) needs `http://localhost` or HTTPS.

The commands work identically in PowerShell, cmd, macOS Terminal and Linux shells.

---

## Testing & tuning

```bash
npm test                          # 21 logic tests: world gen, upgrades, combat, bosses, runs
npm run sim                       # headless balance bot: 20 seeds  (≈75 seconds)
node tests/balance-sim.js 40 21   # more seeds / different starting seed
node tests/balance-sim.js 1 7 1   # one run with verbose output
```

- `tests/logic.test.js` uses Node's built-in test runner and exercises the real game modules without a browser: deterministic world generation invariants (four reachable campfires, solid borders, open spawn), movement and collision, upgrade rolling, XP curve and derived stats, campfire resting, dash invulnerability, boss spawns, frost, cinder aura, victory/defeat scoring, and a full headless night.
- `tests/balance-sim.js` runs a simple kiting bot through the actual `Engine` + `Combat` code and reports survival rate, average time, level, kills and bosses felled. Current tuning (Hollow Stag 320 HP, health scaling +12% per wave) lands the bot at roughly **30% survival**, with the first Stag felled in about a third of runs and most deaths coming in the final 30 seconds — a fair challenge for a human who aims and routes campfires better than the bot.

## Tech

- Vanilla **HTML5 Canvas 2D**, **CSS** and **JavaScript** — no frameworks, no bundler, no runtime dependencies.
- Fixed logical resolution of **640×360** (16px tiles, 56×56 tile world) scaled uniformly to any window with crisp pixel rendering (`image-rendering: pixelated`).
- Classic `<script>` files with a small UMD-style wrapper on the shared data/logic modules so the same code runs in the browser and under Node for tests.
- **Silkscreen** pixel font (SIL Open Font License 1.1), bundled locally so nothing is fetched from a CDN.
- **PWA**: `manifest.webmanifest`, maskable icons, and `sw.js` (network-first navigation, stale-while-revalidate assets, versioned cache).
- localStorage keys: `emberwood-best-v1`, `emberwood-muted-v1`.

### Project layout

```
index.html                 screens, overlays, canvas and script tags
style.css                  pixel-art UI, screens, cards, touch controls
manifest.webmanifest       PWA metadata and icons
sw.js                      offline service worker
js/
  config.js                tuning, upgrades, enemies, pure helpers (xp curve, stats, rolls)
  world.js                 seeded procedural forest, collision, line of sight, spawn points
  audio.js                 Web Audio SFX and procedural ambient music
  sprites.js               procedural pixel sprites, icons, baked background, minimap
  combat.js                enemy factory, waves, AI, boss encounters, separation
  engine.js                run state, player actions, projectiles, XP, upgrades, scoring
  hud.js                   canvas HUD, minimap, boss bar, banners, crosshair
  render.js                world renderer, lighting, particles, Y-sorting
  game.js                  boot, input, screen flow, main loop, PWA registration
assets/
  fonts/                   Silkscreen 400/700 + OFL.txt
  icons/                   favicon, PWA icons, maskable icon, Apple touch icon
tests/
  logic.test.js            node:test suite for game logic
  balance-sim.js           headless balance bot
tools/
  serve.js                 zero-dependency local static server
  make_icons.py            regenerates icons from pixel art (dev-time, needs Pillow)
```

## Deploying to GitHub Pages

Everything is served as static files from the repository root, with relative URLs so it works under the `/<repo>/` subpath.

1. Push this folder to a public GitHub repository (`main` branch).
2. In **Settings → Pages**, set **Source** to *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. The game is published at `https://<user>.github.io/<repo>/`.

After deploying a new version, bump `VERSION` in `sw.js` so returning players' offline caches refresh cleanly.

## Credits & license

- Game code, pixel art, level generation and audio: original work for Emberwood.
- **Silkscreen** font © 2001 The Silkscreen Project Authors, licensed under the [SIL Open Font License 1.1](assets/fonts/OFL.txt).
- Emberwood is released under the [MIT License](LICENSE).

Built for anyone who ever stayed up too late around a campfire.
