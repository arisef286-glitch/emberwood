/* Emberwood — boot, UI wiring, input, audio dispatch and the main loop. */
(function () {
  'use strict';
  const E = window.Emberwood;
  const Config = E.Config, Engine = E.Engine, Renderer = E.Renderer, SFX = E.SFX;
  const VIEW = Config.VIEW;

  const $ = function (id) { return document.getElementById(id); };
  const stage = $('stage');
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const live = $('live');
  const upgradeCards = $('upgrade-cards');

  // -------------------------------------------------------------------------
  // Persistence
  // -------------------------------------------------------------------------
  const KEY_BEST = 'emberwood-best-v1';
  const KEY_MUTE = 'emberwood-muted-v1';
  function readStore(key, fallback) {
    try { const v = window.localStorage.getItem(key); return v == null ? fallback : v; } catch (err) { return fallback; }
  }
  function writeStore(key, value) {
    try { window.localStorage.setItem(key, String(value)); } catch (err) { /* storage may be unavailable */ }
  }
  let best = Math.max(0, parseInt(readStore(KEY_BEST, '0'), 10) || 0);
  let muted = readStore(KEY_MUTE, '0') === '1';
  SFX.setMuted(muted);

  // -------------------------------------------------------------------------
  // Initial state
  // -------------------------------------------------------------------------
  const coarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  let S;
  let uiMode = 'none';
  let howtoOpen = false;
  let howtoReturn = 'title';
  let lastWaveSeen = 1;

  function makeTitleState() {
    const fresh = Engine.createRun(undefined, 'title');
    fresh.touchMode = coarsePointer;
    fresh.best = best;
    Renderer.init(fresh);
    return fresh;
  }
  S = makeTitleState();

  // -------------------------------------------------------------------------
  // Scaling: logical 640×360 scaled uniformly to fit any window
  // -------------------------------------------------------------------------
  function resizeStage() {
    const vw = window.innerWidth || VIEW.W, vh = window.innerHeight || VIEW.H;
    const scale = Math.max(0.2, Math.min(vw / VIEW.W, vh / VIEW.H));
    stage.style.setProperty('--scale', String(scale));
  }
  window.addEventListener('resize', resizeStage);
  window.addEventListener('orientationchange', function () { setTimeout(resizeStage, 80); });
  resizeStage();

  // -------------------------------------------------------------------------
  // Screens & overlays
  // -------------------------------------------------------------------------
  const SCREENS = ['title', 'howto', 'upgrade', 'pause', 'over', 'win'];
  function showScreen(name) {
    for (const id of SCREENS) {
      const el = $('screen-' + id);
      if (el) el.classList.toggle('hidden', id !== name);
    }
  }
  function hideScreens() { showScreen(null); }
  function announce(message) { live.textContent = message; }

  function updateSoundLabels() {
    const label = 'Sound: ' + (muted ? 'Off' : 'On');
    document.querySelectorAll('[data-sound-label]').forEach(function (el) { el.textContent = label; });
  }
  function toggleSound() {
    SFX.unlock();
    muted = !muted;
    SFX.setMuted(muted);
    writeStore(KEY_MUTE, muted ? '1' : '0');
    updateSoundLabels();
    if (!muted) SFX.play('click');
  }
  function refreshBestLabels() {
    const el = $('title-best');
    if (el) el.textContent = 'Best score · ' + best;
  }
  updateSoundLabels();
  refreshBestLabels();

  // -------------------------------------------------------------------------
  // Touch controls
  // -------------------------------------------------------------------------
  const touchControls = $('touch-controls');
  const stick = $('touch-stick');
  const knob = $('touch-knob');
  const dashBtn = $('touch-dash');
  let stickId = null;
  let stickCenter = { x: 0, y: 0 };
  let stickRadius = 38;

  function resetStick() {
    stickId = null;
    if (S && S.input) { S.input.touchActive = false; S.input.touchX = 0; S.input.touchY = 0; }
    knob.style.transform = 'translate(0px, 0px)';
  }
  function enableTouchMode() {
    if (!S) return;
    if (!S.touchMode) { S.touchMode = true; S.input.autoAim = true; }
    stage.classList.add('touch');
    updateTouchVisibility();
  }
  function updateTouchVisibility() {
    const on = !!S && S.touchMode && S.mode === 'playing' && howtoOpen === false;
    touchControls.classList.toggle('enabled', on);
    touchControls.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  function onStickDown(e) {
    if (S.mode !== 'playing') return;
    e.preventDefault();
    stickId = e.pointerId;
    try { stick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const r = stick.getBoundingClientRect();
    stickCenter.x = r.left + r.width / 2;
    stickCenter.y = r.top + r.height / 2;
    stickRadius = r.width * 0.31;
    onStickMove(e);
  }
  function onStickMove(e) {
    if (stickId !== e.pointerId) return;
    e.preventDefault();
    let dx = e.clientX - stickCenter.x, dy = e.clientY - stickCenter.y;
    const len = Math.hypot(dx, dy);
    const k = Math.min(1, len / stickRadius);
    const nx = len > 0.001 ? dx / len : 0, ny = len > 0.001 ? dy / len : 0;
    S.input.touchActive = len > 4;
    S.input.touchX = nx * k; S.input.touchY = ny * k;
    knob.style.transform = 'translate(' + (nx * k * stickRadius).toFixed(1) + 'px, ' + (ny * k * stickRadius).toFixed(1) + 'px)';
  }
  function onStickUp(e) {
    if (stickId !== e.pointerId) return;
    resetStick();
  }
  stick.addEventListener('pointerdown', onStickDown);
  stick.addEventListener('pointermove', onStickMove);
  stick.addEventListener('pointerup', onStickUp);
  stick.addEventListener('pointercancel', onStickUp);
  stick.addEventListener('lostpointercapture', function () { if (stickId !== null) resetStick(); });
  dashBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (S.mode === 'playing') { S.touchMode = true; S.input.autoAim = true; S.input.dashPressed = true; }
  });
  dashBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('touchstart', function () { if (S && S.mode === 'playing') enableTouchMode(); }, { passive: true });

  // -------------------------------------------------------------------------
  // Keyboard & mouse
  // -------------------------------------------------------------------------
  const KEY_CODES = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right'
  };
  function clearKeys() {
    const inp = S.input;
    inp.up = inp.down = inp.left = inp.right = false;
    inp.firing = false;
  }
  function blurFocus() { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  function focusFirst(selector) {
    const el = document.querySelector(selector);
    if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); } }
  }

  window.addEventListener('keydown', function (e) {
    const code = e.code || '';
    const key = (e.key || '').toLowerCase();
    const mode = S.mode;

    if (mode === 'playing') {
      const dir = KEY_CODES[code];
      if (dir) { S.input[dir] = true; e.preventDefault(); return; }
      if (code === 'Space') { e.preventDefault(); if (!e.repeat) S.input.dashPressed = true; return; }
      if (key === 'e') { e.preventDefault(); if (!e.repeat) S.input.interactPressed = true; return; }
      if (key === 'p' || key === 'escape') { e.preventDefault(); pauseGame(); return; }
      if (key === 'm') { e.preventDefault(); toggleSound(); return; }
      return;
    }
    if (mode === 'paused') {
      if (key === 'escape' || key === 'p') {
        e.preventDefault();
        if (howtoOpen) closeHowto(); else resumeGame();
        return;
      }
      if (key === 'm') { e.preventDefault(); toggleSound(); return; }
      return;
    }
    if (mode === 'upgrade') {
      if (key === '1' || key === '2' || key === '3' || code === 'Numpad1' || code === 'Numpad2' || code === 'Numpad3') {
        const idx = parseInt(key, 10) - 1;
        if (S.upgradeChoices[idx]) { e.preventDefault(); chooseUpgrade(S.upgradeChoices[idx].id); }
        return;
      }
      if (key === 'm') { e.preventDefault(); toggleSound(); }
      return;
    }
    if (mode === 'title') {
      if (howtoOpen) {
        if (key === 'escape') { e.preventDefault(); closeHowto(); }
        return;
      }
      if (key === 'enter' && e.target === document.body) { e.preventDefault(); beginRun(); return; }
      if (key === 'm') { e.preventDefault(); toggleSound(); }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (!S) return;
    const dir = KEY_CODES[e.code || ''];
    if (dir) S.input[dir] = false;
  });

  function pointerPos(e) {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * VIEW.W,
      y: ((e.clientY - rect.top) / rect.height) * VIEW.H
    };
  }
  window.addEventListener('pointermove', function (e) {
    if (!S || S.mode !== 'playing' || e.pointerType === 'touch' || S.touchMode) return;
    const pos = pointerPos(e);
    S.input.mouseSX = pos.x; S.input.mouseSY = pos.y;
    if (e.pointerType === 'mouse' && (Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 0 || !S.input.mouseActive)) {
      S.input.mouseActive = true; S.input.autoAim = false;
    }
  });
  window.addEventListener('pointerdown', function (e) {
    if (!S) return;
    if (e.pointerType === 'touch') {
      if (S.mode === 'playing') enableTouchMode();
      return;
    }
    if (S.mode !== 'playing' || e.button !== 0) return;
    // Ignore clicks on touch buttons (they are only shown in touch mode anyway).
    if (e.target && e.target.closest && e.target.closest('#touch-controls')) return;
    e.preventDefault();
    const pos = pointerPos(e);
    S.input.mouseSX = pos.x; S.input.mouseSY = pos.y;
    S.input.mouseActive = true; S.input.autoAim = false;
    S.input.firing = true;
    blurFocus();
  });
  window.addEventListener('pointerup', function (e) {
    if (S && (e.button === 0 || e.pointerType === 'touch')) S.input.firing = false;
  });
  window.addEventListener('pointercancel', function () { if (S) S.input.firing = false; });
  window.addEventListener('blur', function () { if (S && S.mode === 'playing') pauseGame(); });
  window.addEventListener('contextmenu', function (e) { if (S && S.mode === 'playing') e.preventDefault(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && S && S.mode === 'playing') pauseGame();
  });

  // -------------------------------------------------------------------------
  // Game flow
  // -------------------------------------------------------------------------
  function beginRun() {
    SFX.unlock();
    SFX.setMusicPaused(false);
    howtoOpen = false;
    resetStick();
    const wasTouch = !!S.touchMode;
    Engine.startRun(S, null);
    S.touchMode = wasTouch;
    S.best = best;
    Renderer.init(S);
    S.input.autoAim = !!wasTouch;
    lastWaveSeen = 1;
    SFX.startMusic();
    SFX.setIntensity(1);
    hideScreens();
    blurFocus();
    if (S.touchMode) stage.classList.add('touch');
    announce('The night begins. Survive three minutes until dawn.');
    syncMode();
  }

  function quitToTitle() {
    resetStick();
    clearKeys();
    SFX.setMusicPaused(false);
    SFX.stopMusic();
    howtoOpen = false;
    const wasTouch = !!S.touchMode;
    S = makeTitleState();
    S.touchMode = wasTouch;
    stage.classList.toggle('touch', wasTouch);
    showScreen('title');
    refreshBestLabels();
    announce('Emberwood. Begin the night when you are ready.');
    syncMode();
    focusFirst('#screen-title [data-action="start"]');
  }

  function pauseGame() {
    if (S.mode !== 'playing') return;
    S.mode = 'paused';
    clearKeys();
    resetStick();
    SFX.setMusicPaused(true);
    $('pause-stats').textContent = 'Wave ' + S.wave + ' · ' + Config.formatTime(S.timeLeft) + ' until dawn · Level ' + S.level;
    showScreen('pause');
    blurFocus();
    announce('Game paused.');
    syncMode();
  }

  function resumeGame() {
    if (S.mode !== 'paused' || howtoOpen) return;
    S.mode = 'playing';
    SFX.unlock();
    SFX.setMusicPaused(false);
    hideScreens();
    blurFocus();
    syncMode();
    announce('Resumed.');
  }

  function openHowto(from) {
    howtoReturn = from;
    howtoOpen = true;
    // When opened from pause, the game stays paused behind the guide.
    S.input.firing = false;
    showScreen('howto');
    syncMode();
    focusFirst('#screen-howto [data-action="close-howto"]');
  }
  function closeHowto() {
    howtoOpen = false;
    if (howtoReturn === 'paused') {
      showScreen('pause');
      focusFirst('#screen-pause [data-action="resume"]');
    } else {
      showScreen('title');
      focusFirst('#screen-title [data-action="start"]');
    }
    syncMode();
  }

  // ------------------------------ Level up ---------------------------------
  function enterUpgrade() {
    upgradeCards.innerHTML = '';
    const lvl = $('upgrade-level');
    if (lvl) lvl.textContent = String(S.level);
    S.upgradeChoices.forEach(function (u, i) {
      const cur = S.levels[u.id] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card';
      btn.dataset.upgrade = u.id;
      btn.setAttribute('aria-label', u.name + '. ' + u.desc + ' Level ' + (cur + 1) + ' of ' + u.max + '. Press ' + (i + 1) + ' to choose.');
      const keyEl = document.createElement('span'); keyEl.className = 'card-key'; keyEl.textContent = String(i + 1);
      const iconBox = document.createElement('span'); iconBox.className = 'card-icon';
      iconBox.appendChild(E.Sprites.renderIcon(u.icon, 'amber', 4));
      const nameEl = document.createElement('span'); nameEl.className = 'card-name'; nameEl.textContent = u.name;
      const descEl = document.createElement('span'); descEl.className = 'card-desc'; descEl.textContent = u.desc;
      const lvEl = document.createElement('span'); lvEl.className = 'card-level'; lvEl.textContent = 'LV ' + cur + ' → ' + (cur + 1);
      btn.appendChild(keyEl); btn.appendChild(iconBox); btn.appendChild(nameEl); btn.appendChild(descEl); btn.appendChild(lvEl);
      btn.addEventListener('click', function () { chooseUpgrade(u.id); });
      btn.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch' && SFX.isReady()) SFX.play('hover'); });
      upgradeCards.appendChild(btn);
    });
    showScreen('upgrade');
    currentUpgradeFocus = -1;
    announce('Level ' + S.level + '. Choose a boon: ' + S.upgradeChoices.map(function (u) { return u.name; }).join(', ') + '.');
    focusFirst('#upgrade-cards .card');
  }
  let currentUpgradeFocus = -1;
  function chooseUpgrade(id) {
    if (S.mode !== 'upgrade') return;
    const chosen = S.upgradeChoices.find(function (c) { return c.id === id; });
    const ok = Engine.chooseUpgrade(S, id);
    if (!ok) return;
    if (S.mode === 'upgrade') {
      // Another level is waiting — show the next three cards.
      enterUpgrade();
    } else {
      S.mode = 'playing';
      SFX.setMusicPaused(false);
      hideScreens();
      blurFocus();
      syncMode();
      if (chosen) announce(chosen.name + ' chosen. ' + (S.pendingUpgrades > 0 ? S.pendingUpgrades + ' boons remain.' : 'The night continues.'));
    }
  }

  // ------------------------------ Results ----------------------------------
  function enterResult(won) {
    resetStick();
    clearKeys();
    SFX.setMusicPaused(false);
    SFX.stopMusic();
    const r = S.result || { won: won, time: S.aliveTime, kills: S.kills, wave: S.wave, level: S.level, hearts: S.player.hp, score: 0 };
    const isNew = r.score > best;
    if (isNew) { best = r.score; writeStore(KEY_BEST, best); }
    S.best = Math.max(best, r.score);
    r.newBest = isNew;
    refreshBestLabels();
    const prefix = won ? 'win' : 'over';
    $(prefix + '-time').textContent = Config.formatTime(r.time);
    $(prefix + '-kills').textContent = String(r.kills);
    $(prefix + '-level').textContent = String(r.level);
    $(prefix + '-score').textContent = String(r.score);
    if (won) {
      $('win-hearts').textContent = r.hearts + ' / ' + S.player.maxHp;
      $('win-line').textContent = r.bosses >= 2
        ? 'Both Hollow Stags fell. Emberwood will sing of this dawn.'
        : 'You outlasted the Hollow Night. Emberwood is safe — for now.';
    } else {
      $('over-wave').textContent = String(r.wave);
      $('over-line').textContent = r.time >= 130
        ? 'So close to sunrise... the embers remember your name.'
        : (r.time >= 45 ? 'The embers fade... but dawn always returns.' : 'The dark is hungry tonight. Rise again.');
    }
    const rec = $(prefix + '-record');
    if (rec) rec.classList.toggle('hidden', !isNew);
    showScreen(won ? 'win' : 'over');
    focusFirst('#screen-' + prefix + ' [data-action="restart"]');
    announce(won
      ? 'Dawn breaks! You survived. Final score ' + r.score + '.'
      : 'Darkness falls. You survived ' + Config.formatTime(r.time) + '. Final score ' + r.score + '.');
    syncMode();
  }

  // Mode-change synchronizer, called after updates and UI actions.
  function syncMode() {
    if (!S) return;
    const mode = S.mode;
    if (mode === uiMode) {
      updateTouchVisibility();
      return;
    }
    uiMode = mode;
    stage.classList.toggle('playing', mode === 'playing');
    if (mode !== 'playing') resetStick();
    stage.classList.toggle('touch', !!S.touchMode);

    if (mode === 'playing') {
      hideScreens();
      blurFocus();
    } else if (mode === 'upgrade') {
      enterUpgrade();
    } else if (mode === 'gameover') {
      enterResult(false);
    } else if (mode === 'victory') {
      enterResult(true);
    } else if (mode === 'dying') {
      stage.classList.remove('playing');
      hideScreens();
    }
    updateTouchVisibility();
  }

  // -------------------------------------------------------------------------
  // Button wiring
  // -------------------------------------------------------------------------
  document.addEventListener('click', function (e) {
    const btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!btn) return;
    const action = btn.dataset.action;
    SFX.unlock();
    if (action === 'sound') { toggleSound(); return; }
    SFX.play('click');
    if (action === 'start') beginRun();
    else if (action === 'howto') openHowto('title');
    else if (action === 'close-howto') closeHowto();
    else if (action === 'resume') resumeGame();
    else if (action === 'pause-howto') openHowto('paused');
    else if (action === 'restart') beginRun();
    else if (action === 'quit') quitToTitle();
  });
  document.querySelectorAll('.btn').forEach(function (btn) {
    btn.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'touch' && SFX.isReady()) SFX.play('hover');
    });
  });
  // Clicking empty dim space around the pause panel should not unpause accidentally.
  canvas.addEventListener('pointerdown', function () { canvas.focus && canvas.focus({ preventScroll: true }); });

  // -------------------------------------------------------------------------
  // Main loop
  // -------------------------------------------------------------------------
  let lastTime = performance.now();
  let sawFirstFrame = false;

  function drainSfx() {
    if (!S.sfx || !S.sfx.length) return;
    for (let i = 0; i < S.sfx.length; i++) {
      const ev = S.sfx[i];
      SFX.play(ev.name, ev.arg);
    }
    S.sfx.length = 0;
  }

  function frame(now) {
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (!sawFirstFrame) { dt = 1 / 60; sawFirstFrame = true; }
    if (!(dt > 0)) dt = 1 / 60;
    dt = Math.min(dt, 0.05);

    if (S.mode === 'playing' && !S.touchMode && !S.input.autoAim && S.input.mouseActive) {
      S.player.aimX = S.cam.x + S.input.mouseSX;
      S.player.aimY = S.cam.y + S.input.mouseSY;
    }

    Engine.update(S, dt);
    drainSfx();

    if (S.mode === 'playing' && S.wave !== lastWaveSeen) {
      lastWaveSeen = S.wave;
      SFX.setIntensity(S.wave >= 4 ? 2 : 1);
    }
    syncMode();
    Renderer.draw(ctx, S);
    window.requestAnimationFrame(frame);
  }

  // Pause when the tab is restored is not automatic; the player presses P.
  document.addEventListener('visibilitychange', function () { lastTime = performance.now(); });

  // Debug / test hook (also handy for tinkering from the console).
  window.__emberwood = {
    get state() { return S; },
    engine: Engine, config: Config, renderer: Renderer,
    beginRun: beginRun, pauseGame: pauseGame, resumeGame: resumeGame, quitToTitle: quitToTitle,
    chooseUpgrade: chooseUpgrade, toggleSound: toggleSound
  };

  // Register the service worker for offline desktop / mobile play.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline mode is optional */ });
    });
  }

  // Show the title overlay and start the loop.
  showScreen('title');
  refreshBestLabels();
  syncMode();
  if (S.touchMode) stage.classList.add('touch');
  window.requestAnimationFrame(frame);
})();
