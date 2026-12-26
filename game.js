// Bump the ?v= in index.html after changing any JS file so the browser fetches the new modules.
const V = new URL(import.meta.url).search;
const { createWorld, stepWorld, resetWorld, P } = await import('./physics.js' + V);
const { LEVELS } = await import('./levels.js' + V);
const { INTRO, INTERLUDES, FINAL, SCENE_TEXT, validateStory } = await import('./story.js' + V);

export function startDemo(document) {
  validateStory();
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const scene = document.getElementById('scene');
  const images = document.getElementById('scene-images');
  const button = document.getElementById('scene-next');
  const choice = document.getElementById('scene-choice');
  const yesBtn = document.getElementById('scene-yes');
  const noBtn = document.getElementById('scene-no');
  const blessing = document.getElementById('scene-blessing');
  const reward = document.getElementById('scene-reward');
  const giftLink = document.getElementById('scene-gift');
  const letterEl = document.getElementById('scene-letter');
  const bodyText = document.getElementById('scene-text');
  const kickerEl = document.getElementById('scene-kicker');
  let levelIndex = 0;
  let world = createWorld(LEVELS[0]);
  let keys = {};
  let sceneKind = 'intro';
  let sceneStage = null;         // null in game · 'open' · 'choosing' · 'yes'
  let transition = null;
  let sceneShownAt = 0;          // when the panel appeared (guards keys held from gameplay)
  let carriedKeys = new Set();   // keys physically held when the panel appeared
  const downKeys = new Set();
  let lastDodgeAt = -Infinity;
  const OPEN_TIME = 0.72;
  const FLASH_TIME = 1.25;
  const KEY_GUARD_MS = 250;
  const DODGE_COOLDOWN_MS = 220;
  const DODGE_REACH_PX = 56;

  function beginTransition(kind, time) {
    const p = world.player;
    const sites = kind === 'final' ? world.items.trees : world.items.doors;
    let target = null, nearest = Infinity;
    for (const site of sites) {
      const d = Math.hypot(site.x + 0.5 - (p.x + P.playerWidth / 2), site.y + 0.5 - (p.y + P.playerHeight / 2));
      if (d < nearest) { nearest = d; target = site; }
    }
    return { kind, startTime: time, target: target || { x: Math.floor(p.x), y: Math.floor(p.y) } };
  }

  const rectOf = el => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
  const keyName = event => (event.key === ' ' ? 'Space' : event.key);

  // Show a letter line by line: the greeting, the body, the sign-off and a closing question each get
  // their own style. The newline text nodes keep el.textContent identical to the source text.
  function setLetter(el, text, asLetter) {
    el.replaceChildren();
    if (!text) { el.hidden = true; return; }
    el.hidden = false;
    const lines = text.split('\n');
    const first = lines.findIndex(line => line.trim());
    let last = lines.length - 1;
    while (last >= 0 && !lines[last].trim()) last--;
    lines.forEach((line, i) => {
      if (line.trim()) {
        const span = document.createElement('span');
        let cls = 'letter-line';
        if (asLetter && i === first) cls += ' letter-salute';
        else if (asLetter && i === last && i !== first) cls += line.trim().endsWith('?') ? ' letter-question' : ' letter-sign';
        span.className = cls;
        span.textContent = line;
        el.append(span);
      }
      if (i < lines.length - 1) el.append(document.createTextNode('\n'));
    });
  }

  function showStory(kind, index = 0) {
    let data = kind === 'intro' ? INTRO : kind === 'final' ? FINAL : INTERLUDES[index];
    // A missing interlude falls back to the ending, so the level exit can never loop forever.
    if (!data) { kind = 'final'; data = FINAL; }
    sceneKind = kind;
    sceneStage = kind === 'final' ? 'choosing' : 'open';
    keys = {};
    carriedKeys = new Set(downKeys);
    sceneShownAt = performance.now();
    document.getElementById('scene-title').textContent = data.title || SCENE_TEXT.fallbackTitle;
    kickerEl.textContent = data.kicker || '';
    kickerEl.hidden = !kickerEl.textContent;
    setLetter(bodyText, data.message || data.text || '', kind === 'interlude');
    setLetter(letterEl, data.letter || '', true);
    images.className = kind === 'final' ? 'final' : '';
    images.replaceChildren();
    const paths = data.images || [];
    Promise.all(paths.map(path => new Promise(resolve => {
      const img = new Image();
      img.src = path;
      img.alt = data.alt || SCENE_TEXT.fallbackAlt;
      img.onload = () => { resolve({ ok: true, img }); };
      img.onerror = () => { resolve({ ok: false }); };
    }))).then(results => {
      for (const result of results) if (result.ok) images.append(result.img);
      if (results.some(r => !r.ok)) document.getElementById('status').textContent = SCENE_TEXT.imageError;
    });
    document.getElementById('status').textContent = '';
    // Ending question: the "Có"/"Không" choice, the blessing and the gift link wait for an answer.
    const ending = kind === 'final';
    choice.hidden = !ending;
    blessing.hidden = true;
    blessing.textContent = '';
    reward.hidden = true;
    giftLink.textContent = '';
    giftLink.removeAttribute('href');
    lastDodgeAt = -Infinity;
    if (ending) {
      yesBtn.textContent = data.yesButton;
      noBtn.textContent = data.noButton;
      noBtn.classList.remove('floating');
      noBtn.style.left = '';
      noBtn.style.top = '';
    }
    button.hidden = ending;
    button.textContent = ending ? data.replayButton : data.button;
    button.disabled = true;
    Promise.resolve().then(() => { button.disabled = false; });
    scene.hidden = false;
    scene.scrollTop = 0;
    // Focus the dialog itself, never a button: a key still held from gameplay must not click.
    scene.focus({ preventScroll: true });
  }

  function start() {
    if (sceneKind === 'interlude') levelIndex = Math.min(levelIndex + 1, LEVELS.length - 1);
    else if (sceneKind === 'final') levelIndex = 0;
    world = createWorld(LEVELS[levelIndex]);
    sceneKind = null;
    sceneStage = null;
    scene.hidden = true;
    choice.hidden = true;
    canvas.focus();
    keys = {};
    carriedKeys = new Set(downKeys);
    sceneShownAt = performance.now();
  }

  // Hidden test shortcut: three quick clicks on the HUD (the "Quà x/y" counter or the level name)
  // collect every gift and put the hero right on the exit door, so E there finishes the level normally.
  // The clicks must come within SKIP_GAP_MS of each other, so slow clicks never add up.
  const SKIP_GAP_MS = 650;
  let skipClicks = 0;
  let lastSkipClick = -Infinity;
  function skipLevel() {
    keys = {};
    if (transition || !scene.hidden) return;
    if (!skipToExit(world)) return;
    sceneKind = null;
    sceneStage = null;
    transition = null;
    keys = {};
    carriedKeys = new Set(downKeys);
    sceneShownAt = performance.now();
    canvas.focus();
    updateHud();
  }
  document.getElementById('hud').addEventListener('click', () => {
    if (!scene.hidden || transition) return;
    const now = performance.now();
    if (now - lastSkipClick > SKIP_GAP_MS) skipClicks = 0;
    lastSkipClick = now;
    skipClicks++;
    if (skipClicks >= 3) {
      skipClicks = 0;
      skipLevel();
    }
  });

  function showYes() {
    if (sceneKind !== 'final' || sceneStage !== 'choosing') return;
    sceneStage = 'yes';
    choice.hidden = true;
    blessing.textContent = FINAL.yesBlessing;
    blessing.hidden = false;
    giftLink.textContent = FINAL.giftLabel;
    giftLink.href = giftUrl(FINAL.yesLink);
    reward.hidden = false;
    button.hidden = false;
    button.textContent = FINAL.replayButton;
    button.disabled = false;
    reward.scrollIntoView({ block: 'nearest' });
    button.focus({ preventScroll: true });
  }

  // "Không" never accepts: it hops to a random spot inside the window, clear of "Có" and the letter.
  function placeNo() {
    const size = { w: noBtn.offsetWidth, h: noBtn.offsetHeight };
    const view = { width: window.innerWidth, height: window.innerHeight };
    const avoid = [rectOf(yesBtn), rectOf(letterEl)];
    const here = rectOf(noBtn);
    const farFromHere = { left: here.left - 48, top: here.top - 48, right: here.right + 48, bottom: here.bottom + 48 };
    const spot = dodgeSpot(Math.random, view, [...avoid, farFromHere], size) || dodgeSpot(Math.random, view, avoid, size);
    if (spot) {
      noBtn.style.left = spot.x + 'px';
      noBtn.style.top = spot.y + 'px';
    }
    return !!spot;
  }

  function dodgeNo() {
    if (sceneKind !== 'final' || sceneStage !== 'choosing' || scene.hidden) return;
    const now = performance.now();
    if (now - lastDodgeAt < DODGE_COOLDOWN_MS) return;
    lastDodgeAt = now;
    noBtn.classList.add('floating');
    placeNo();
  }

  button.addEventListener('click', () => {
    if (!scene.hidden && !button.hidden) start();
  });
  yesBtn.addEventListener('click', event => { event.preventDefault(); showYes(); });
  // Every way of pressing "Không" — mouse, touch, keyboard — only makes it hop away.
  noBtn.addEventListener('pointerdown', event => { event.preventDefault(); dodgeNo(); });
  noBtn.addEventListener('click', event => { event.preventDefault(); dodgeNo(); });
  noBtn.addEventListener('focus', () => { dodgeNo(); });
  document.addEventListener('pointermove', event => {
    if (sceneKind !== 'final' || sceneStage !== 'choosing' || scene.hidden) return;
    const r = rectOf(noBtn);
    const reach = DODGE_REACH_PX;
    if (event.clientX >= r.left - reach && event.clientX <= r.right + reach &&
        event.clientY >= r.top - reach && event.clientY <= r.bottom + reach) dodgeNo();
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (sceneKind !== 'final' || sceneStage !== 'choosing' || !noBtn.classList.contains('floating')) return;
    const spot = dodgeSpot(Math.random, { width: window.innerWidth, height: window.innerHeight },
      [rectOf(yesBtn), rectOf(letterEl)], { w: noBtn.offsetWidth, h: noBtn.offsetHeight });
    if (spot) { noBtn.style.left = spot.x + 'px'; noBtn.style.top = spot.y + 'px'; }
  });

  const BLOCKED_KEYS = ['a', 'd', 'r', 'e', 'w', 'W', 'ArrowLeft', 'ArrowRight', 'ArrowUp', ' '];
  document.addEventListener('keydown', event => {
    const key = keyName(event);
    if (!event.repeat) downKeys.add(key);
    // Space must still work on a focused dialog control; elsewhere block page scrolling.
    const onControl = !scene.hidden && event.target instanceof Element && event.target.closest('button, a') !== null;
    if (BLOCKED_KEYS.includes(event.key) && !(onControl && event.key === ' ')) event.preventDefault();
    if (transition) return;
    if (!scene.hidden) {
      // A key held from gameplay (or one the OS is repeating) must never press anything.
      if (event.repeat || carriedKeys.has(key)) return;
      if (performance.now() - sceneShownAt < KEY_GUARD_MS) return;
      const activate = event.key === 'e' || event.key === 'E';
      if (sceneStage === 'choosing') {
        // Only the two buttons answer the question: E, or Enter/Space on "Không", just dodges it.
        if (activate || ((event.key === ' ' || event.key === 'Enter') && document.activeElement === noBtn)) dodgeNo();
        return;
      }
      if (activate) { start(); return; }
      return;
    }
    if (event.key === 'r') resetWorld(world);
    keys[key] = true;
  });
  document.addEventListener('keyup', event => {
    const key = keyName(event);
    downKeys.delete(key);
    carriedKeys.delete(key);
    keys[key] = false;
  });
  window.addEventListener('blur', () => { keys = {}; downKeys.clear(); carriedKeys.clear(); });

  function isSolid(x, y) {
    const tile = world.tiles[y]?.[x];
    return tile === '#' || tile === 'I' || tile === 'F' || tile === '>' || tile === '<';
  }

  const wrap = (v, span) => ((v % span) + span) % span;

  function pine(x, baseY, height, half, dark, light, snowy) {
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(x - 2.5, baseY - height * 0.14, 5, height * 0.2);
    for (let k = 0; k < 3; k++) {
      const top = baseY - height + height * 0.26 * k;
      const halfW = half * (0.52 + 0.24 * k);
      const bottom = top + height * 0.52;
      ctx.fillStyle = k % 2 ? light : dark;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + halfW, bottom);
      ctx.lineTo(x - halfW, bottom);
      ctx.closePath(); ctx.fill();
      if (snowy) {
        ctx.fillStyle = 'rgba(228, 244, 255, 0.62)';
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + halfW * 0.36, top + height * 0.2);
        ctx.quadraticCurveTo(x + halfW * 0.12, top + height * 0.15, x, top + height * 0.21);
        ctx.quadraticCurveTo(x - halfW * 0.12, top + height * 0.15, x - halfW * 0.36, top + height * 0.2);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawBackground(time = 0) {
    const sky = ctx.createLinearGradient(0, 0, 0, 576);
    sky.addColorStop(0, '#06132e');
    sky.addColorStop(0.42, '#10305b');
    sky.addColorStop(0.75, '#1f5677');
    sky.addColorStop(1, '#2d7088');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 960, 576);

    const cam = cameraFor(world.player.x);
    const scroll = cam * 48;

    // Aurora ribbons
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const band = ctx.createLinearGradient(0, 40 + i * 24, 0, 200 + i * 26);
      band.addColorStop(0, 'rgba(96, 228, 200, 0)');
      band.addColorStop(0.45, i === 1 ? 'rgba(126, 172, 255, 0.09)' : 'rgba(94, 226, 196, 0.11)');
      band.addColorStop(1, 'rgba(126, 172, 255, 0)');
      ctx.fillStyle = band;
      ctx.beginPath();
      ctx.moveTo(0, 576);
      ctx.lineTo(0, 168 + i * 22);
      for (let x = 0; x <= 960; x += 48) {
        ctx.lineTo(x, 148 + i * 24 + Math.sin(x / 180 + time / 6000 + i * 1.8) * 24);
      }
      ctx.lineTo(960, 576);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Twinkling stars
    for (let i = 0; i < 84; i++) {
      const x = (i * 83 + 47) % 960;
      const y = (i * 41 + 19) % 300;
      const tw = 0.5 + 0.5 * Math.sin(time / (650 + (i % 5) * 270) + i * 1.9);
      ctx.globalAlpha = 0.25 + tw * 0.75;
      ctx.fillStyle = i % 9 ? '#e8f3ff' : '#ffe9b0';
      ctx.beginPath(); ctx.arc(x, y, 0.7 + (i % 4) * 0.35, 0, Math.PI * 2); ctx.fill();
      if (i % 13 === 0 && tw > 0.55) {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = tw;
        sparkle(x, y, 3.4 + tw * 3.4);
      }
    }
    ctx.globalAlpha = 1;

    // Moon
    const moonX = 812 - cam * 2.2, moonY = 92;
    const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 92);
    halo.addColorStop(0, 'rgba(255, 236, 184, 0.32)');
    halo.addColorStop(1, 'rgba(255, 236, 184, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(moonX, moonY, 92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffeab5';
    ctx.beginPath(); ctx.arc(moonX, moonY, 28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(214, 176, 112, 0.32)';
    ctx.beginPath();
    ctx.arc(moonX - 8, moonY - 6, 5.5, 0, Math.PI * 2);
    ctx.arc(moonX + 8, moonY + 8, 4, 0, Math.PI * 2);
    ctx.arc(moonX + 1, moonY - 14, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Snow-capped mountain ranges with parallax
    function peaks(offset, spacing, base, heights, rock, snow) {
      const shift = wrap(offset, spacing);
      for (let i = -1; i <= 960 / spacing + 1; i++) {
        const cx0 = i * spacing - shift + spacing / 2;
        const h = heights[wrap(i, heights.length)];
        const w = spacing * 0.68;
        const top = base - h;
        ctx.fillStyle = rock;
        ctx.beginPath(); ctx.moveTo(cx0 - w, base); ctx.lineTo(cx0, top); ctx.lineTo(cx0 + w, base); ctx.closePath(); ctx.fill();
        ctx.fillStyle = snow;
        ctx.beginPath();
        ctx.moveTo(cx0, top);
        ctx.lineTo(cx0 + w * 0.36, top + h * 0.32);
        ctx.lineTo(cx0 + w * 0.15, top + h * 0.26);
        ctx.lineTo(cx0, top + h * 0.38);
        ctx.lineTo(cx0 - w * 0.16, top + h * 0.27);
        ctx.lineTo(cx0 - w * 0.36, top + h * 0.32);
        ctx.closePath(); ctx.fill();
      }
    }
    peaks(scroll * 0.08, 210, 492, [128, 168, 104, 146], '#143458', 'rgba(196, 224, 248, 0.42)');
    peaks(scroll * 0.16, 150, 505, [78, 108, 64, 92], '#174067', 'rgba(214, 237, 252, 0.55)');

    // Distant forest silhouette
    const farShift = wrap(scroll * 0.22, 132);
    for (let i = -1; i <= 960 / 132 + 1; i++) {
      const x = i * 132 - farShift + 30;
      const h = 74 + wrap(i * 37, 5) * 12;
      ctx.fillStyle = (i + 8) % 2 ? '#164355' : '#123a4c';
      ctx.beginPath();
      ctx.moveTo(x, 512 - h);
      ctx.lineTo(x + 32, 512);
      ctx.lineTo(x - 32, 512);
      ctx.closePath(); ctx.fill();
    }

    // Near pines with snow on their crowns
    const nearShift = wrap(scroll * 0.45, 216);
    for (let i = -1; i <= 960 / 216 + 1; i++) {
      const x = i * 216 - nearShift + 70;
      const h = 150 + wrap(i * 53, 4) * 22;
      pine(x, 530, h, h * 0.4, '#0f3e49', '#155460', true);
    }

    // Drifting far snow
    for (let i = 0; i < 64; i++) {
      const speed = 16 + (i % 7) * 8;
      const x = wrap(i * 137 + 53 + Math.sin(time / 1400 + i) * 24 - scroll * 0.2, 960);
      const y = wrap(i * 97 + 31 + (time / 1000) * speed, 576);
      ctx.globalAlpha = 0.3 + (i % 5) * 0.11;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, 0.9 + (i % 4) * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    return cam;
  }

  function drawSnowfront(time) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 16; i++) {
      const speed = 44 + (i % 4) * 13;
      const x = wrap(i * 83 + 29 + Math.sin(time / 900 + i * 2) * 30, 1000) - 20;
      const y = wrap(i * 211 + 70 + (time / 1000) * speed, 624) - 24;
      ctx.globalAlpha = 0.42 + (i % 3) * 0.16;
      ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGroundTile(x, y) {
    const px = x * 48, py = y * 48;
    const above = isSolid(x, y - 1), left = isSolid(x - 1, y), right = isSolid(x + 1, y);
    const below = y + 1 < world.tiles.length && isSolid(x, y + 1);
    const seed = ((x * 73856093) ^ (y * 19349663)) >>> 0;
    const grad = ctx.createLinearGradient(0, py, 0, py + 48);
    grad.addColorStop(0, '#3c587b'); grad.addColorStop(0.55, '#2e4668'); grad.addColorStop(1, '#22334c');
    ctx.fillStyle = grad; ctx.fillRect(px, py, 48.5, 48.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(px + 4 + (seed % 9), py + 18 + (seed % 12), 13, 2);
    ctx.fillRect(px + 23 + (seed % 5), py + 30 + (seed % 6), 9, 2);
    ctx.fillStyle = 'rgba(7, 16, 32, 0.22)';
    ctx.fillRect(px + 12 + (seed % 11), py + 23 + (seed % 8), 15, 3);
    if (!left) {
      ctx.fillStyle = 'rgba(210, 236, 255, 0.10)'; ctx.fillRect(px + 2, py, 2, 48);
      ctx.fillStyle = 'rgba(6, 14, 28, 0.26)'; ctx.fillRect(px, py, 2, 48);
    }
    if (!right) {
      ctx.fillStyle = 'rgba(6, 14, 28, 0.26)'; ctx.fillRect(px + 46, py, 2, 48);
    }
    if (!above) {
      const cap = ctx.createLinearGradient(0, py - 1, 0, py + 12);
      cap.addColorStop(0, '#ffffff'); cap.addColorStop(0.55, '#e2f1ff'); cap.addColorStop(1, '#bcd8ef');
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.moveTo(px, py + 10);
      ctx.quadraticCurveTo(px + 8, py + 4 + (seed % 3), px + 17, py + 8);
      ctx.quadraticCurveTo(px + 24, py + 1, px + 33, py + 7);
      ctx.quadraticCurveTo(px + 41, py + 3, px + 48, py + 10);
      ctx.lineTo(px + 48, py + 12); ctx.lineTo(px, py + 12);
      ctx.closePath(); ctx.fill();
      if (!left) { ctx.beginPath(); ctx.ellipse(px + 2, py + 11, 2.6, 4.2, 0, 0, Math.PI * 2); ctx.fill(); }
      if (!right) { ctx.beginPath(); ctx.ellipse(px + 46, py + 11, 2.6, 4.2, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillRect(px + 6 + (seed % 7), py + 1.5, 7, 1.6);
    }
    if (!below) {
      ctx.fillStyle = '#1d2d45'; ctx.fillRect(px, py + 43, 48, 5);
      ctx.fillStyle = 'rgba(219, 241, 255, 0.92)';
      for (let i = 0; i < 4; i++) {
        const ix = px + 7 + i * 11 + ((seed >> i) & 3);
        const len = 5 + ((seed >> (i + 2)) & 7);
        ctx.beginPath();
        ctx.moveTo(ix - 2.6, py + 46); ctx.lineTo(ix + 2.6, py + 46); ctx.lineTo(ix, py + 46 + len);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawIceTile(x, y, time) {
    const px = x * 48, py = y * 48;
    const above = isSolid(x, y - 1);
    const below = y + 1 < world.tiles.length && isSolid(x, y + 1);
    const grad = ctx.createLinearGradient(px, py, px + 48, py + 48);
    grad.addColorStop(0, '#b2e8fa'); grad.addColorStop(0.45, '#69b9dc'); grad.addColorStop(1, '#3f8db6');
    ctx.fillStyle = grad; ctx.fillRect(px, py, 48.5, 48.5);
    ctx.fillStyle = 'rgba(235, 251, 255, 0.4)';
    ctx.beginPath();
    ctx.moveTo(px + 5, py + 48); ctx.lineTo(px + 20, py + 4); ctx.lineTo(px + 27, py + 4); ctx.lineTo(px + 11, py + 48);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(232, 251, 255, 0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px + 14 + (x % 5), py + 20); ctx.lineTo(px + 22, py + 27); ctx.lineTo(px + 18, py + 35);
    ctx.stroke();
    if (!above) {
      ctx.fillStyle = '#eafaff';
      ctx.beginPath();
      ctx.moveTo(px, py); ctx.lineTo(px + 48, py); ctx.lineTo(px + 48, py + 5);
      ctx.quadraticCurveTo(px + 34, py + 8, px + 24, py + 5);
      ctx.quadraticCurveTo(px + 10, py + 8, px, py + 5);
      ctx.closePath(); ctx.fill();
      const tw = 0.5 + 0.5 * Math.sin(time / 380 + x * 1.9 + y);
      ctx.globalAlpha = 0.35 + tw * 0.65;
      ctx.fillStyle = '#ffffff';
      sparkle(px + 12 + ((x * 7) % 24), py + 9 + ((x * 3) % 8), 2.2 + tw * 1.5);
      ctx.globalAlpha = 1;
    }
    if (!below) { ctx.fillStyle = '#2b5f83'; ctx.fillRect(px, py + 44, 48, 4); }
  }

  function drawCrate(c) {
    const px = c.x * 48, py = c.y * 48;
    if (Math.abs(c.vx) > 0.4) {
      ctx.fillStyle = 'rgba(214, 242, 255, 0.55)';
      for (let k = 0; k < 4; k++) ctx.fillRect(px + 4 + k * 11 - Math.sign(c.vx) * 7, py + 43 + (k % 2) * 2, 5, 2);
    }
    ctx.fillStyle = 'rgba(4, 12, 24, 0.26)';
    ctx.beginPath(); ctx.ellipse(px + 24, py + 47, 20, 3, 0, 0, Math.PI * 2); ctx.fill();
    const x = px + 3, y = py + 4, w = 42, h = 42;
    const wood = ctx.createLinearGradient(x, y, x + w, y + h);
    wood.addColorStop(0, '#c68b52'); wood.addColorStop(0.5, '#a76a3c'); wood.addColorStop(1, '#7f4d2a');
    ctx.fillStyle = wood; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#3e2315'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeStyle = 'rgba(60, 34, 20, 0.55)'; ctx.lineWidth = 1;
    for (let k = 1; k < 3; k++) {
      ctx.beginPath(); ctx.moveTo(x + 1, y + k * 14); ctx.lineTo(x + w - 1, y + k * 14); ctx.stroke();
    }
    ctx.fillStyle = '#efc45d'; ctx.fillRect(x + w / 2 - 3, y + 1, 6, h - 2);
    ctx.fillStyle = 'rgba(255, 246, 210, 0.55)'; ctx.fillRect(x + w / 2 - 2.2, y + 1, 1.4, h - 2);
    ctx.fillStyle = '#d5dce4';
    for (const [bx, by] of [[x, y], [x + w - 4, y], [x, y + h - 4], [x + w - 4, y + h - 4]]) ctx.fillRect(bx, by, 4, 4);
    ctx.fillStyle = '#f3fbff';
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 1);
    ctx.quadraticCurveTo(x + 11, y - 2.4, x + 21, y + 0.6);
    ctx.quadraticCurveTo(x + 31, y - 1.6, x + w - 1, y + 1.6);
    ctx.lineTo(x + w - 1, y + 5.4);
    ctx.quadraticCurveTo(x + w / 2, y + 8, x + 1, y + 5.4);
    ctx.closePath(); ctx.fill();
  }

  function drawPlate(x, y, pressed, time, fan = false) {
    const px = x * 48, py = y * 48;
    const glow = 0.5 + 0.5 * Math.sin(time / 300);
    ctx.fillStyle = 'rgba(4, 14, 28, 0.3)';
    ctx.beginPath(); ctx.ellipse(px + 24, py + 46, 21, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pressed ? '#2e8f5f' : '#5d4a3a';
    ctx.fillRect(px + 4, py + 39, 40, 9);
    ctx.strokeStyle = '#17222f'; ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 4.5, py + 39.5, 39, 8);
    const top = py + (pressed ? 43 : 36);
    const pad = ctx.createLinearGradient(0, top, 0, py + 45);
    pad.addColorStop(0, pressed ? '#8ff0b4' : '#ffd27a');
    pad.addColorStop(1, pressed ? '#2f9e63' : '#c07c31');
    ctx.fillStyle = pad;
    ctx.fillRect(px + 8, top, 32, 8);
    ctx.strokeStyle = '#17222f'; ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 8.5, top + 0.5, 31, 7);
    ctx.fillStyle = pressed ? '#d8ffe8' : '#fff1c9';
    ctx.fillRect(px + 13, top + 2, 5, 1.5);
    ctx.fillRect(px + 30, top + 2, 5, 1.5);
    if (pressed) {
      const halo = ctx.createRadialGradient(px + 24, py + 40, 2, px + 24, py + 40, 34);
      halo.addColorStop(0, `rgba(120, 240, 170, ${0.32 + glow * 0.18})`);
      halo.addColorStop(1, 'rgba(120, 240, 170, 0)');
      ctx.fillStyle = halo; ctx.fillRect(px - 12, py - 2, 72, 60);
    }
    ctx.fillStyle = pressed ? 'rgba(180,255,210,0.75)' : 'rgba(255,214,150,0.5)';
    ctx.fillRect(px + 12, top - 3, 2, 3);
    ctx.fillRect(px + 23, top - 4, 2, 4);
    ctx.fillRect(px + 34, top - 3, 2, 3);
    // A fan plate carries up-chevrons so it reads as the fan's own switch, not a gate plate.
    if (fan) {
      ctx.strokeStyle = pressed ? 'rgba(190, 255, 228, 0.95)' : 'rgba(214, 238, 255, 0.78)';
      ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const lift = pressed ? 3 + Math.sin(time / 220) * 2 : 0;
      for (let k = 0; k < 2; k++) {
        const ay = py + 25 - k * 9 - lift;
        ctx.beginPath();
        ctx.moveTo(px + 16, ay + 4); ctx.lineTo(px + 24, ay); ctx.lineTo(px + 32, ay + 4);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
  }

  function drawGate(x, y, open, time) {
    const px = x * 48, py = y * 48;
    ctx.fillStyle = 'rgba(4, 14, 28, 0.3)';
    ctx.beginPath(); ctx.ellipse(px + 24, py + 47, 21, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c3f58';
    ctx.fillRect(px + 1, py + 4, 8, 44);
    ctx.fillRect(px + 39, py + 4, 8, 44);
    ctx.fillStyle = '#3b5472';
    ctx.fillRect(px + 2, py + 4, 3, 44);
    ctx.fillRect(px + 40, py + 4, 3, 44);
    ctx.fillStyle = '#16263a';
    ctx.fillRect(px + 1, py + 3, 46, 4);
    const bar = ctx.createLinearGradient(px, 0, px + 48, 0);
    if (!open) {
      bar.addColorStop(0, '#d7b56a'); bar.addColorStop(0.5, '#f2dfa0'); bar.addColorStop(1, '#a67c3a');
      ctx.fillStyle = bar;
      for (const bx of [11, 19, 27, 35]) ctx.fillRect(px + bx, py + 6, 4.5, 42);
      ctx.fillStyle = '#7b5a2a';
      ctx.fillRect(px + 9, py + 16, 31, 4);
      ctx.fillRect(px + 9, py + 34, 31, 4);
      ctx.fillStyle = '#ffd45c';
      ctx.beginPath(); ctx.arc(px + 24, py + 27, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a3a12';
      ctx.beginPath(); ctx.arc(px + 24, py + 27, 1.2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 226, 140, 0.22)';
      ctx.fillRect(px + 9, py + 8, 31, 40);
      bar.addColorStop(0, '#c79c4d'); bar.addColorStop(0.5, '#d8bb78'); bar.addColorStop(1, '#96702f');
      ctx.fillStyle = bar;
      for (const bx of [11, 19, 27, 35]) ctx.fillRect(px + bx, py + 6, 4.5, 10);
      ctx.fillStyle = '#3f2b10';
      for (const bx of [11, 19, 27, 35]) ctx.fillRect(px + bx, py + 15, 4.5, 1.5);
      const shimmer = 0.4 + 0.35 * Math.sin(time / 240);
      ctx.fillStyle = `rgba(255, 240, 180, ${shimmer})`;
      ctx.fillRect(px + 12, py + 47, 24, 2);
      ctx.fillStyle = '#fff3c6';
      sparkle(px + 24, py + 30, 3.2 + shimmer * 2.4);
    }
  }

  function drawTree(x, y, unlocked, time) {
    const px = x * 48, py = y * 48;
    const base = py + 48;
    if (unlocked) {
      const glow = 0.55 + 0.45 * Math.sin(time / 420);
      const halo = ctx.createRadialGradient(px + 24, base - 44, 6, px + 24, base - 44, 62 + glow * 8);
      halo.addColorStop(0, `rgba(255, 216, 128, ${0.26 + glow * 0.12})`);
      halo.addColorStop(1, 'rgba(255, 218, 130, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(px - 44, base - 110, 136, 136);
    }
    ctx.fillStyle = 'rgba(4, 14, 28, 0.3)';
    ctx.beginPath(); ctx.ellipse(px + 24, base - 1, 20, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b3a22';
    ctx.fillRect(px + 20, base - 16, 8, 16);
    const tiers = [[34, base - 16, 58], [26, base - 38, 70], [18, base - 62, 80], [10, base - 84, 92]];
    tiers.forEach(([half, top, h], i) => {
      ctx.fillStyle = i % 2 ? '#1c8b62' : '#23a273';
      ctx.beginPath();
      ctx.moveTo(px + 24, base - h - 14);
      ctx.lineTo(px + 24 + half, top + 4);
      ctx.lineTo(px + 24 - half, top + 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(225, 246, 255, 0.42)';
      ctx.beginPath();
      ctx.moveTo(px + 24, base - h - 14);
      ctx.lineTo(px + 24 + half * 0.35, top + 4 - h * 0.08);
      ctx.lineTo(px + 24 - half * 0.35, top + 4 - h * 0.08);
      ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = '#ffd45c';
    sparkle(px + 24, base - 100, 7 + Math.sin(time / 300) * 1.4);
    const dots = ['#ff6b6b', '#ffd45c', '#8fe3ff', '#f6f1e0'];
    for (let i = 0; i < 10; i++) {
      const bx = px + 24 + Math.sin(i * 2.1) * (10 + (i % 3) * 6);
      const by = base - 70 + i * 5.6;
      ctx.fillStyle = dots[i % 4];
      ctx.beginPath(); ctx.arc(bx, by, 2.1, 0, Math.PI * 2); ctx.fill();
    }
    if (unlocked) {
      ctx.fillStyle = '#fff4c4';
      for (let i = 0; i < 4; i++) {
        const tw = Math.sin(time / 260 + i * 1.9);
        if (tw > 0.15) {
          ctx.globalAlpha = tw;
          sparkle(px + 24 + Math.cos(i * 2 + 0.6) * (22 + i * 5), base - 54 + Math.sin(i * 1.7) * 22, 2 + tw * 2);
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawPit(x, y) {
    const px = x * 48, py = y * 48;
    const grad = ctx.createLinearGradient(0, py, 0, py + 48);
    grad.addColorStop(0, '#060d1c');
    grad.addColorStop(1, '#0d2440');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, 48.5, 48.5);
  }

  // The fan's updraft: a full-height column of snow blown from the fan up into the sky (or up to
  // the first solid tile above it). The whole column is strong, because it lifts all the way up.
  function drawSnowColumn(x, padRow, time) {
    const cx = x * 48 + 24;
    const bottom = (padRow + 1) * 48 + 12;
    let top = 0;
    for (let r = padRow - 1; r >= 0; r--) {
      const t = world.tiles[r][x];
      if (t === '#' || t === 'I' || t === 'F') { top = (r + 1) * 48; break; }
    }
    const h = bottom - top;
    if (h <= 4) return;
    const body = ctx.createLinearGradient(0, bottom, 0, top);
    body.addColorStop(0, 'rgba(240, 251, 255, 0.56)');
    body.addColorStop(0.25, 'rgba(228, 246, 255, 0.38)');
    body.addColorStop(0.7, 'rgba(218, 240, 255, 0.27)');
    body.addColorStop(1, 'rgba(210, 234, 255, 0.20)');
    ctx.fillStyle = body;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const half = 22 + (17 - 22) * t;
      const wob = Math.sin(time / 380 + x * 1.3 + t * 7) * 2.8 * (0.35 + t);
      ctx.lineTo(cx - half + wob, bottom - t * h);
    }
    for (let i = 14; i >= 0; i--) {
      const t = i / 14;
      const half = 22 + (17 - 22) * t;
      const wob = Math.sin(time / 380 + x * 1.3 + t * 7 + 1.9) * 2.8 * (0.35 + t);
      ctx.lineTo(cx + half + wob, bottom - t * h);
    }
    ctx.closePath(); ctx.fill();
    ctx.lineCap = 'round';
    const count = Math.max(36, Math.min(160, Math.round(h / 3.6)));
    for (let i = 0; i < count; i++) {
      const seed = i * 12.9898 + x * 3.17;
      const rnd = n => { const v = Math.sin(seed * (n + 1) * 0.7371) * 43758.5453; return v - Math.floor(v); };
      const speed = 260 + rnd(1) * 560;
      const travel = (time / 1000 * speed + rnd(2) * h) % h;
      const y = bottom - travel;
      const t = travel / h;
      const spread = 20 - t * 8;
      const wob = Math.sin(time / 300 + seed + t * 5) * 5 * (0.3 + t);
      const sx = cx + (rnd(3) * 2 - 1) * spread + wob;
      const alpha = Math.min(1, (0.95 - t * 0.35) * (0.5 + rnd(4) * 0.5));
      const len = 6 + rnd(5) * 12;
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1 + rnd(6) * 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx + wob * 0.06, y + len);
      ctx.stroke();
      if (i % 5 === 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(sx, y, 1.5 + rnd(7) * 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.lineCap = 'butt';
  }

  // The fan buried in the snow under the column. A gated fan is wired to a plate: amber housing,
  // a switch box with a lever and a power lamp (green = blowing, red = switched off).
  function drawFan(x, y, time, off = false, gated = false) {
    const cx = x * 48 + 24, cy = y * 48 + 15;
    const rim = gated ? '#2a1508' : '#0f2133';
    ctx.fillStyle = off ? '#202a34' : gated ? '#3b2416' : '#173247';
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = off ? '#37434f' : gated ? '#b45309' : '#2c6d95';
    ctx.beginPath(); ctx.arc(cx, cy, 11.5, 0, Math.PI * 2); ctx.fill();
    const active = world.lastWind && world.lastWind.x === x && world.ticks - world.lastWind.tick < 6;
    const spin = off ? 0.7 : time / (active ? 15 : 46);
    ctx.fillStyle = off ? 'rgba(150, 166, 180, 0.55)' : gated ? 'rgba(255, 236, 207, 0.95)' : 'rgba(228, 245, 255, 0.92)';
    for (let i = 0; i < 4; i++) {
      const a = spin + i * Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 5.6, cy + Math.sin(a) * 4.6, 4.8, 2, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = off ? '#8a97a4' : gated ? '#fff3dd' : '#e8f4ff';
    ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(14, 30, 46, 0.5)'; ctx.lineWidth = 1;
    for (const k of [-6, -2, 2, 6]) { ctx.beginPath(); ctx.moveTo(cx + k, cy - 10.5); ctx.lineTo(cx + k, cy + 10.5); ctx.stroke(); }
    ctx.strokeStyle = rim; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.stroke();
    if (gated) {
      if (!off) {
        const pulse = 0.5 + 0.5 * Math.sin(time / 210 + x);
        ctx.strokeStyle = `rgba(255, 176, 82, ${(0.35 + pulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(cx, cy, 16.6, 0, Math.PI * 2); ctx.stroke();
      }
      const bx = cx + 9, by = cy - 17;
      ctx.fillStyle = '#1b2530';
      ctx.fillRect(bx, by, 12, 15);
      ctx.strokeStyle = '#0b1219'; ctx.lineWidth = 1.2;
      ctx.strokeRect(bx + 0.6, by + 0.6, 10.8, 13.8);
      ctx.fillStyle = off ? '#ef4444' : '#4ade80';
      ctx.beginPath(); ctx.arc(bx + 6, by + 4.6, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f3e0bd'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx + 6, by + 12);
      if (off) ctx.lineTo(bx + 2.6, by + 9.2); else ctx.lineTo(bx + 9.4, by + 9.2);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }

  // Sideways wind stream from a floor fan: snow streaks blow along the wind direction.
  function drawWindStream(fan, time) {
    const dir = fan.dir;
    const x0 = dir > 0 ? fan.x + 1 : fan.x - P.windRange;
    const left = x0 * 48, right = (x0 + P.windRange) * 48;
    const bottom = fan.y * 48;
    const length = right - left;
    const body = ctx.createLinearGradient(dir > 0 ? left : right, 0, dir > 0 ? right : left, 0);
    body.addColorStop(0, 'rgba(228, 245, 255, 0.22)');
    body.addColorStop(0.3, 'rgba(222, 242, 255, 0.10)');
    body.addColorStop(1, 'rgba(222, 242, 255, 0)');
    ctx.fillStyle = body;
    ctx.fillRect(left, 0, length, bottom);
    ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const seed = i * 9.721 + fan.x * 2.3;
      const rnd = n => { const v = Math.sin(seed * (n + 1) * 0.7391) * 43758.5453; return v - Math.floor(v); };
      const travel = (time / 1000 * (260 + rnd(1) * 420) + rnd(2) * length) % length;
      const px = dir > 0 ? left + travel : right - travel;
      const py = bottom - 16 - rnd(3) * (bottom - 34);
      const fade = Math.sin((travel / length) * Math.PI);
      const alpha = (0.22 + rnd(4) * 0.5) * fade;
      const len = 14 + rnd(5) * 26;
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1 + rnd(6) * 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + dir * len, py + Math.sin(time / 300 + seed) * 2);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  // A floor vent blowing sideways, with spinning blades and direction chevrons.
  function drawWindVent(x, y, dir, time) {
    const px = x * 48, py = y * 48;
    drawGroundTile(x, y);
    const cx = px + 24, cy = py + 15;
    ctx.fillStyle = '#173247';
    ctx.beginPath(); ctx.ellipse(cx, cy, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c6d95';
    ctx.beginPath(); ctx.ellipse(cx, cy, 12.5, 7.2, 0, 0, Math.PI * 2); ctx.fill();
    const spin = time / 36;
    ctx.fillStyle = 'rgba(228, 245, 255, 0.92)';
    for (let i = 0; i < 4; i++) {
      const a = spin + i * Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 6, cy + Math.sin(a) * 3.2, 5, 1.8, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(14, 30, 46, 0.5)'; ctx.lineWidth = 1;
    for (const k of [-7, -3, 1, 5]) { ctx.beginPath(); ctx.moveTo(cx + k, cy - 7); ctx.lineTo(cx + k, cy + 7); ctx.stroke(); }
    ctx.strokeStyle = '#0f2133'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(cx, cy, 15, 9, 0, 0, Math.PI * 2); ctx.stroke();
    const pulse = 0.5 + 0.5 * Math.sin(time / 240);
    ctx.strokeStyle = `rgba(226, 246, 255, ${0.45 + pulse * 0.5})`;
    ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const ax = cx + dir * (5 + k * 8 + pulse * 3);
      ctx.beginPath();
      ctx.moveTo(ax - dir * 4, py - 8);
      ctx.lineTo(ax, py - 3);
      ctx.lineTo(ax - dir * 4, py + 2);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  function drawFragileTile(x, y, time) {
    const px = x * 48, py = y * 48;
    drawIceTile(x, y, time);
    ctx.fillStyle = 'rgba(244, 252, 255, 0.34)';
    ctx.fillRect(px, py, 48.5, 48.5);
    const f = world.fragile?.find(t => t.x === x && t.y === y);
    const stress = clamp(f?.load ?? 0, 0, 1);
    const wobble = stress > 0.45 ? Math.sin(time / 45 + x) * 1.2 * stress : 0;
    ctx.save();
    ctx.translate(wobble, 0);
    ctx.strokeStyle = `rgba(26, 70, 110, ${0.5 + stress * 0.45})`;
    ctx.lineWidth = 1.1 + stress * 1.3;
    const cracks = [
      [[6, 8], [15, 16], [11, 25], [20, 33], [16, 44]],
      [[15, 16], [27, 12], [36, 20], [43, 16]],
      [[11, 25], [24, 27], [31, 37], [40, 41]],
    ];
    for (const line of cracks) {
      ctx.beginPath();
      line.forEach(([cx, cy], i) => (i ? ctx.lineTo(px + cx, py + cy) : ctx.moveTo(px + cx, py + cy)));
      ctx.stroke();
    }
    ctx.restore();
    if (stress > 0.4) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(stress - 0.4) * 0.9})`;
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 7 + i * 8 + ((x * 3 + i * 5) % 4), py + 6 + ((i + y) % 4) * 3, 2, 1.2);
    }
  }

  function drawBrokenIce(x, y) {
    const px = x * 48, py = y * 48;
    drawPit(x, y);
    const f = world.fragile?.find(t => t.x === x && t.y === y);
    const refreeze = f ? clamp(1 - f.down / P.fragileReform, 0, 1) : 0;
    ctx.fillStyle = '#cdeeff';
    for (const [sx, sy, w] of [[2, 1, 10], [20, 1, 7], [33, 1, 12]]) {
      ctx.beginPath();
      ctx.moveTo(px + sx, py + sy);
      ctx.lineTo(px + sx + w, py + sy);
      ctx.lineTo(px + sx + w * 0.5, py + sy + 5);
      ctx.closePath(); ctx.fill();
    }
    if (refreeze > 0) {
      const h = 4 + refreeze * 24;
      const veil = ctx.createLinearGradient(0, py, 0, py + h);
      veil.addColorStop(0, `rgba(226, 248, 255, ${0.3 + refreeze * 0.5})`);
      veil.addColorStop(1, 'rgba(226, 248, 255, 0)');
      ctx.fillStyle = veil;
      ctx.fillRect(px, py, 48.5, h);
    }
  }

  const giftThemes = [
    ['#d9484f', '#f47c84', '#a22b38'],
    ['#2f9a78', '#60cba3', '#1e6c57'],
    ['#4f7bd6', '#87abf2', '#33569f'],
    ['#b45bc9', '#dc93ec', '#7d3f91'],
  ];

  function gift(x, y, time = 0, index = 0) {
    const [main, light, dark] = giftThemes[index % giftThemes.length];
    const bob = Math.sin(time / 520 + index * 1.7) * 1.4;
    const cx = x + 14, by = y + bob;
    const glow = ctx.createRadialGradient(cx, by + 20, 2, cx, by + 20, 25);
    glow.addColorStop(0, 'rgba(255, 225, 140, 0.3)');
    glow.addColorStop(1, 'rgba(255, 225, 140, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, by + 20, 25, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(4, 14, 28, 0.28)';
    ctx.beginPath(); ctx.ellipse(cx, y + 36.4, 12.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();

    const body = ctx.createLinearGradient(cx - 11, 0, cx + 11, 0);
    body.addColorStop(0, light); body.addColorStop(0.5, main); body.addColorStop(1, dark);
    ctx.fillStyle = body; ctx.fillRect(cx - 11, by + 18, 22, 18);
    ctx.strokeStyle = 'rgba(24, 10, 18, 0.5)'; ctx.lineWidth = 1;
    ctx.strokeRect(cx - 10.5, by + 18.5, 21, 17);

    const lid = ctx.createLinearGradient(0, by + 11.5, 0, by + 18.5);
    lid.addColorStop(0, light); lid.addColorStop(1, main);
    ctx.fillStyle = lid; ctx.fillRect(cx - 13, by + 11.5, 26, 7);
    ctx.strokeRect(cx - 12.5, by + 12, 25, 6);

    ctx.fillStyle = '#ffdf78';
    ctx.fillRect(cx - 2.2, by + 11.5, 4.4, 24.5);
    ctx.fillRect(cx - 13, by + 23, 26, 3.6);
    ctx.fillStyle = 'rgba(255, 251, 224, 0.6)';
    ctx.fillRect(cx - 1.4, by + 11.5, 1.2, 24.5);
    ctx.fillRect(cx - 13, by + 23.3, 26, 1);

    ctx.fillStyle = '#ffdf78'; ctx.strokeStyle = '#8e6418'; ctx.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(cx + side * 4.6, by + 8.6, 4.6, 3.3, side * 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#ffe9a8';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(cx + side * 4.4, by + 8.4, 2.1, 1.25, side * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e9b43c';
    ctx.beginPath(); ctx.arc(cx, by + 10.6, 2.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e9b43c';
    ctx.beginPath(); ctx.moveTo(cx - 1, by + 12); ctx.lineTo(cx - 5.5, by + 17); ctx.lineTo(cx - 2.4, by + 17.6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 1, by + 12); ctx.lineTo(cx + 5.5, by + 17); ctx.lineTo(cx + 2.4, by + 17.6); ctx.closePath(); ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(cx - 10.4, by + 19); ctx.lineTo(cx - 6.5, by + 19); ctx.lineTo(cx - 8.5, by + 35); ctx.lineTo(cx - 10.4, by + 35);
    ctx.closePath(); ctx.fill();

    const tw = 0.5 + 0.5 * Math.sin(time / 300 + index * 2.3);
    ctx.globalAlpha = 0.3 + tw * 0.7;
    ctx.fillStyle = '#fff7cf';
    sparkle(cx + 10.5, by + 12, 2 + tw * 2.2);
    ctx.globalAlpha = 1;
  }

  // The hero artwork is assets/hero.png used as-is; every motion is a canvas transform.
  // The hero artwork is assets/hero.png (idle) and assets/hero-run.png (running), used as-is.
  const heroImg = new Image();
  heroImg.src = 'assets/hero.png';
  const heroRunImg = new Image();
  heroRunImg.src = 'assets/hero-run.png';
  const HERO_HEIGHT = 64;

  function drawHero(p, alpha = 1, cameraPx = 0) {
    const ticks = world.ticks;
    const running = p.onGround && Math.abs(p.vx) > 0.3;
    const airborne = !p.onGround;
    const facing = p.facing || 1;
    const centerX = Math.round((p.x + P.playerWidth / 2) * 48 - cameraPx);
    const bottomY = Math.round((p.y + P.playerHeight) * 48);
    const sprite = running || airborne ? heroRunImg : heroImg;
    const ready = sprite.complete && sprite.naturalWidth > 0;
    const w = ready ? HERO_HEIGHT * sprite.naturalWidth / sprite.naturalHeight : 29;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(4, 16, 30, 0.26)';
    ctx.beginPath();
    ctx.ellipse(centerX, bottomY - 1, airborne ? 10 : 14, airborne ? 2.6 : 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (running) {
      ctx.fillStyle = '#e6f6ff';
      for (let i = 0; i < 3; i++) {
        const ph = ((ticks + i * 7) % 21) / 21;
        const size = 2 + Math.round(ph * 3);
        ctx.globalAlpha = alpha * (1 - ph) * 0.7;
        ctx.fillRect(
          Math.round(centerX - facing * (12 + ph * 22) - size / 2),
          bottomY - 4 - Math.round(ph * 9),
          size, size
        );
      }
      ctx.globalAlpha = alpha;
    }

    ctx.translate(centerX, bottomY);
    ctx.scale(facing, 1);
    if (running) {
      ctx.translate(0, -[1.5, 0][Math.floor(ticks / 5) % 2]);
    } else if (airborne) {
      ctx.rotate(-0.06);
      ctx.scale(0.98, 1.03);
    } else {
      const breath = Math.sin(ticks * Math.PI * 2 / 180);
      const sway = Math.sin(ticks * Math.PI * 2 / 260);
      ctx.rotate(sway * 0.016);
      ctx.scale(1 - breath * 0.006, 1 + breath * 0.014);
    }
    if (ready) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sprite, -w / 2, -HERO_HEIGHT, w, HERO_HEIGHT);
    }
    ctx.restore();
  }

  function arch(left, right, top, bottom) {
    const r = (right - left) / 2;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(left, top + r);
    ctx.arc(left + r, top + r, r, Math.PI, 0);
    ctx.lineTo(right, bottom);
    ctx.closePath();
  }

  function sparkle(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, rr = i % 2 ? r * 0.3 : r;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }

  function doorLeaf(x, top, w, h, unlocked) {
    const r = w / 2;
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(x, top + h);
      ctx.lineTo(x, top + r);
      ctx.arc(x + r, top + r, r, Math.PI, 0);
      ctx.lineTo(x + w, top + h);
      ctx.closePath();
    };
    const wood = ctx.createLinearGradient(x, 0, x + w, 0);
    wood.addColorStop(0, unlocked ? '#ad7040' : '#8d857e');
    wood.addColorStop(1, unlocked ? '#714324' : '#625c57');
    ctx.fillStyle = wood; shape(); ctx.fill();
    ctx.strokeStyle = unlocked ? '#3a2114' : '#49443f'; ctx.lineWidth = 1.2; shape(); ctx.stroke();

    ctx.save(); shape(); ctx.clip();
    ctx.strokeStyle = 'rgba(45, 24, 13, 0.45)'; ctx.lineWidth = 1;
    for (let k = 1; k <= 2; k++) {
      const px = x + w * k / 3;
      ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, top + h); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 216, 140, 0.14)';
    ctx.fillRect(x, top + h * 0.32, w, 2.5);
    ctx.fillRect(x, top + h * 0.68, w, 2.5);
    ctx.restore();

    const sx = w / 26;
    if (unlocked && sx > 0.3) {
      ctx.save(); ctx.translate(x + w / 2, top + h * 0.47); ctx.scale(sx, 1);
      ctx.strokeStyle = '#13582f'; ctx.lineWidth = 4.8;
      ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#2d9757'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(-0.4, -0.5, 5.6, Math.PI * 0.86, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = '#e1464a';
      for (const [bx, by] of [[-4.7, -2.9], [1.9, -5.3], [5.2, 0.9], [-3.9, 4], [1.8, 5.2]]) {
        ctx.beginPath(); ctx.arc(bx, by, 1.25, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#d6363c';
      ctx.beginPath(); ctx.ellipse(-2.6, 5.9, 2.1, 1.25, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(1.9, 6.1, 2.1, 1.25, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f5c35e'; ctx.beginPath(); ctx.arc(-0.3, 6, 0.95, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (unlocked && sx > 0.5) {
      ctx.fillStyle = '#ffd56b'; ctx.strokeStyle = '#7d5518'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x + w - 3.6, top + h * 0.6, 1.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  function drawDoor(x0, y0, unlocked, time, opening) {
    const cx = x0 + 24, archBase = y0 + 12;
    const pulse = 0.5 + 0.5 * Math.sin(time / 360);

    if (unlocked) {
      const halo = ctx.createRadialGradient(cx, y0 + 25, 3, cx, y0 + 25, 54 + pulse * 7);
      halo.addColorStop(0, `rgba(255, 214, 120, ${0.32 + pulse * 0.14})`);
      halo.addColorStop(1, 'rgba(255, 214, 120, 0)');
      ctx.fillStyle = halo; ctx.fillRect(cx - 64, y0 - 50, 128, 120);
    }

    ctx.fillStyle = unlocked ? '#6a3f25' : '#6f6a66'; arch(x0 + 4, x0 + 44, y0 - 8, y0 + 48); ctx.fill();
    ctx.fillStyle = unlocked ? '#f6dc9f' : '#b7b1aa'; arch(x0 + 7, x0 + 41, y0 - 5, y0 + 48); ctx.fill();
    ctx.fillStyle = unlocked ? '#3a2114' : '#56514d'; arch(x0 + 10, x0 + 38, y0 - 2, y0 + 48); ctx.fill();

    const left = x0 + 11, right = x0 + 37, top = y0 - 1, bottom = y0 + 47;

    if (opening > 0) {
      const inside = ctx.createLinearGradient(0, top, 0, bottom);
      inside.addColorStop(0, '#fffdf1');
      inside.addColorStop(0.5, '#ffe6a0');
      inside.addColorStop(1, '#f2b24b');
      ctx.fillStyle = inside; arch(left, right, top, bottom); ctx.fill();
      const core = ctx.createRadialGradient(cx, y0 + 24, 1, cx, y0 + 24, 24);
      core.addColorStop(0, `rgba(255, 255, 255, ${0.5 + opening * 0.4})`);
      core.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = core; arch(left, right, top, bottom); ctx.fill();
    }

    const leafW = (right - left) * Math.max(Math.cos(Math.min(opening, 1) * Math.PI * 0.47), 0.08);
    if (opening < 0.94) {
      ctx.save();
      arch(left - 0.5, right + 0.5, top - 0.5, bottom + 0.5); ctx.clip();
      doorLeaf(left, top, leafW, bottom - top, unlocked);
      ctx.restore();
    }

    if (!unlocked) {
      ctx.strokeStyle = '#d9d4cd'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(cx, top + 26, 4.2, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#d9d4cd'; ctx.fillRect(cx - 6.4, top + 26, 12.8, 10.5);
      ctx.fillStyle = '#6c655f'; ctx.beginPath(); ctx.arc(cx, top + 30.5, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - 0.7, top + 30.5, 1.4, 3.4);
      return;
    }

    const bulbs = ['#ffd45c', '#ff7b6b', '#8fe3ff', '#a6ef8d'];
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i + 0.5) / 7 * Math.PI;
      const bx = cx + Math.cos(a) * 21.5, by = archBase + Math.sin(a) * 21.5;
      ctx.globalAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time / 230 + i * 1.3));
      ctx.fillStyle = bulbs[i % 4];
      ctx.beginPath(); ctx.arc(bx, by, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.arc(bx - 0.5, by - 0.6, 0.6, 0, Math.PI * 2); ctx.fill();
    }
    for (const [bx, by, i] of [[x0 + 2.5, y0 + 28, 2], [x0 + 45.5, y0 + 28, 3], [x0 + 2.5, y0 + 40, 1], [x0 + 45.5, y0 + 40, 2]]) {
      ctx.globalAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time / 230 + i * 1.7));
      ctx.fillStyle = bulbs[i % 4]; ctx.beginPath(); ctx.arc(bx, by, 1.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#fff4c4';
    for (let i = 0; i < 5; i++) {
      const tw = Math.sin(time / 310 + i * 2.1);
      if (tw <= 0.1) continue;
      const sx = cx + Math.cos(i * 2.3 + 0.5) * (28 + (i % 3) * 5);
      const sy = y0 + 14 + Math.sin(i * 2.3 + 0.5) * (19 + (i % 2) * 8);
      ctx.globalAlpha = tw * 0.9; sparkle(sx, sy, 2 + tw * 2.2);
    }
    ctx.globalAlpha = 1;

    if (opening <= 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beam = Math.sin(Math.min(opening, 1) * Math.PI * 0.5);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI + (i + 0.5) / 7 * Math.PI + Math.sin(time / 420 + i) * 0.05;
      const len = 22 + beam * (58 + (i % 3) * 12);
      const spread = 0.09 + beam * 0.06;
      ctx.fillStyle = `rgba(255, 232, 158, ${(0.07 + beam * 0.20) * (0.55 + 0.45 * Math.sin(time / 130 + i * 1.9))})`;
      ctx.beginPath();
      ctx.moveTo(cx, y0 + 24);
      ctx.lineTo(cx + Math.cos(a - spread) * len, y0 + 24 + Math.sin(a - spread) * len);
      ctx.lineTo(cx + Math.cos(a + spread) * len, y0 + 24 + Math.sin(a + spread) * len);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    for (let i = 0; i < 16; i++) {
      const life = (opening * 1.45 + i * 0.137) % 1;
      const drift = Math.sin(i * 7.7 + time / 280) * 9;
      const px = cx + (i % 2 ? 1 : -1) * (2 + life * 15) + drift * 0.4;
      const py = bottom - 5 - life * 46;
      ctx.globalAlpha = (1 - life) * Math.min(1, opening * 2.5) * 0.95;
      ctx.fillStyle = i % 3 ? '#ffe793' : '#fff8dc';
      sparkle(px, py, 1.5 + (i % 3) * 0.9);
    }
    ctx.globalAlpha = 1;
  }

  function drawWorld(cameraX, time = 0) {
    ctx.save(); ctx.translate(-cameraX * 48, 0);
    const first = Math.max(0, Math.floor(cameraX) - 1);
    const last = Math.min(39, Math.floor(cameraX) + 21);
    for (const pad of world.items.pads) {
      if (pad.x >= first && pad.x <= last) drawSnowColumn(pad.x, pad.y, time);
    }
    world.items.gated.forEach((pad, i) => {
      if (world.gatedOn?.[i] === true && pad.x >= first && pad.x <= last) drawSnowColumn(pad.x, pad.y, time);
    });
    for (const fan of world.items.hFans) {
      const zx = fan.dir > 0 ? fan.x + 1 : fan.x - P.windRange;
      if (zx + P.windRange >= first && zx <= last) drawWindStream(fan, time);
    }
    for (let y = 0; y < world.tiles.length; y++) for (let x = first; x <= last; x++) {
      const tile = world.tiles[y][x];
      if (tile === '#') {
        drawGroundTile(x, y);
      } else if (tile === 'I') {
        drawIceTile(x, y, time);
      } else if (tile === 'g') {
        const index = world.items.gifts.findIndex(g => g.x === x && g.y === y);
        if (!world.collected.has(index)) gift(x * 48 + 10, y * 48 + 10, time, index);
      } else if (tile === 'S' || tile === 'P') {
        const list = tile === 'S' ? world.items.plates : world.items.fanPlates;
        const pi = list.findIndex(p => p.x === x && p.y === y);
        const on = tile === 'S' ? world.platesOn?.[pi] : world.fanPlatesOn?.[pi];
        drawPlate(x, y, !!on, time, tile === 'P');
      } else if (tile === '>' || tile === '<') {
        drawWindVent(x, y, tile === '>' ? 1 : -1, time);
      } else if (tile === 'K') {
        const gi = world.items.gates.findIndex(p => p.x === x && p.y === y);
        drawGate(x, y, !!world.switchOn?.[gi], time);
      } else if (tile === 'T') {
        drawTree(x, y, world.collected.size === world.items.gifts.length, time);
      } else if (tile === '~') {
        if (world.fragile?.some(f => f.broken && f.x === x && f.y === y)) drawBrokenIce(x, y);
        else drawPit(x, y);
      } else if (tile === 'F') {
        drawFragileTile(x, y, time);
      } else if (tile === 'D') {
        const unlocked = world.collected.size === world.items.gifts.length;
        const opening = transition && transition.kind === 'interlude' &&
          transition.target.x === x && transition.target.y === y
          ? clamp((time - transition.startTime) / 1000 / OPEN_TIME, 0, 1) : 0;
        drawDoor(x * 48, y * 48, unlocked, time, opening);
      }
    }
    for (const pad of world.items.pads) {
      if (pad.x >= first && pad.x <= last) drawFan(pad.x, pad.y + 1, time, false);
    }
    world.items.gated.forEach((pad, i) => {
      if (pad.x >= first && pad.x <= last) drawFan(pad.x, pad.y + 1, time, world.gatedOn?.[i] !== true, true);
    });
    // Dashed floor wires: each fan plate to its gated fan, and each gate plate to its gate.
    const wire = (from, to, pressed) => {
      const x1 = (Math.min(from.x, to.x) + 0.5) * 48, x2 = (Math.max(from.x, to.x) + 0.5) * 48;
      if (x2 < first * 48 || x1 > (last + 1) * 48) return;
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = pressed ? 'rgba(120, 235, 170, 0.9)' : 'rgba(255, 178, 80, 0.78)';
      ctx.beginPath();
      ctx.moveTo(x1, (from.y + 1) * 48 - 2);
      ctx.lineTo(x2, (from.y + 1) * 48 - 2);
      ctx.stroke();
      ctx.restore();
    };
    world.items.gated.forEach((pad, i) => {
      const plate = world.items.fanPlates[i];
      if (plate) wire(plate, pad, !!world.fanPlatesOn?.[i]);
    });
    world.items.gates.forEach((gate, i) => {
      const plate = world.items.plates[i];
      if (plate) wire(plate, gate, !!world.platesOn?.[i]);
    });
    for (const c of world.crates) drawCrate(c);
    ctx.restore();
    const cameraPx = cameraX * 48;
    if (transition) {
      const t = clamp((time - transition.startTime) / 1000 / OPEN_TIME, 0, 1);
      drawHero({
        ...world.player,
        x: world.player.x + (transition.target.x + 0.5 - P.playerWidth / 2 - world.player.x) * t,
        y: world.player.y + (transition.target.y + 1 - P.playerHeight - world.player.y) * t,
        vx: 0,
      }, 1 - t, cameraPx);
    } else {
      if (!world.player.onGround && world.launchIce) drawIceSpray(world.player, cameraPx);
      drawHero(world.player, 1, cameraPx);
    }
  }

  // Ice skate streaks trailing the jump so a launch from ice reads as momentum.
  function drawIceSpray(p, cameraPx) {
    const dir = Math.sign(p.vx) || 1;
    const feetX = (p.x + P.playerWidth / 2) * 48 - cameraPx;
    const feetY = (p.y + P.playerHeight) * 48;
    ctx.strokeStyle = 'rgba(214, 240, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const t = ((world.ticks * 1.4 + i * 6) % 12) / 12;
      const x = feetX - dir * (8 + t * 24);
      const y = feetY - 5 - (i % 2) * 6 - t * 6;
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - dir * 7, y - 3);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
  }

  let lastHud = '';
  function updateHud() {
    const signature = `${world.collected.size}/${world.items.gifts.length}|${world.level.name}`;
    if (signature === lastHud) return;
    lastHud = signature;
    document.getElementById('gifts').textContent = `Quà ${world.collected.size}/${world.items.gifts.length}`;
    document.getElementById('level-name').textContent = world.level.name;
    document.getElementById('gift-fill').style.width = `${world.items.gifts.length ? (world.collected.size / world.items.gifts.length) * 100 : 0}%`;
  }

  let previousTime;
  let accumulator = 0;
  function frame(time) {
    if (previousTime !== undefined) accumulator += Math.min((time - previousTime) / 1000, 0.1);
    previousTime = time;
    while (accumulator >= P.dt) {
      if (world.phase === 'playing' && scene.hidden) stepWorld(world, keys, P.dt);
      accumulator -= P.dt;
    }
    if (scene.hidden && !transition && world.phase !== 'playing') {
      transition = beginTransition(world.phase, time);
      keys = {};
    }
    updateHud();
    const camera = drawBackground(time);
    drawWorld(camera, time);
    drawSnowfront(time);
    if (transition) {
      const elapsed = (time - transition.startTime) / 1000;
      const flash = clamp((elapsed - 0.58) / (FLASH_TIME - 0.58), 0, 1);
      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 240, 196, ${flash * 0.9})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (elapsed >= FLASH_TIME) {
        const { kind } = transition;
        transition = null;
        showStory(kind, levelIndex);
      }
    }
    requestAnimationFrame(frame);
  }
  showStory('intro');
  updateHud();
  requestAnimationFrame(frame);
  return { showStory, get world() { return world; } };
}

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const cameraFor = playerX => clamp(playerX + P.playerWidth / 2 - 8, 0, 20);

// Hidden test shortcut helper: take every remaining gift and stand the hero right on the exit door
// (the last level's door leads to the ending), so pressing E there finishes the level normally.
export function skipToExit(world) {
  if (world.phase !== 'playing') return false;
  for (let i = 0; i < world.items.gifts.length; i++) world.collected.add(i);
  const site = world.items.doors[0] || world.items.trees[0];
  if (!site) return false;
  const p = world.player;
  p.x = site.x + 0.5 - P.playerWidth / 2;
  p.y = site.y + 1 - P.playerHeight;
  p.vx = 0;
  p.vy = 0;
  p.onGround = true;
  return true;
}

// Link used by the "Mở món quà" anchor: adds https:// when the pasted link has no scheme.
export function giftUrl(link) {
  const value = String(link || '').trim();
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : 'https://' + value.replace(/^\/+/, '');
}

// A random point where a box of `size` fits inside the view without touching any rectangle in
// `avoid` (the "Có" button, the letter text). Falls back to the roomiest free cell, or null.
export function dodgeSpot(random, view, avoid, size, pad = 8, gap = 6) {
  const maxX = Math.max(pad, view.width - size.w - pad);
  const maxY = Math.max(pad, view.height - size.h - pad);
  const free = (x, y) => !avoid.some(r =>
    x < r.right + gap && x + size.w > r.left - gap && y < r.bottom + gap && y + size.h > r.top - gap);
  for (let i = 0; i < 120; i++) {
    const x = pad + random() * (maxX - pad);
    const y = pad + random() * (maxY - pad);
    if (free(x, y)) return { x: Math.round(x), y: Math.round(y) };
  }
  let best = null;
  let room = -Infinity;
  for (let gy = 0; gy <= 14; gy++) for (let gx = 0; gx <= 18; gx++) {
    const x = pad + (maxX - pad) * gx / 18;
    const y = pad + (maxY - pad) * gy / 14;
    if (!free(x, y)) continue;
    let clear = Infinity;
    for (const r of avoid) {
      clear = Math.min(clear, Math.max(r.left - (x + size.w), x - r.right, r.top - (y + size.h), y - r.bottom));
    }
    if (clear > room) { room = clear; best = { x: Math.round(x), y: Math.round(y) }; }
  }
  return best;
}

if (typeof document !== 'undefined') startDemo(document);
