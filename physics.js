export const P = Object.freeze({
  playerWidth: 0.8,
  playerHeight: 0.9,
  giftSize: 0.6,
  pushSpeed: 2,
  runSpeed: 3.8,
  groundPush: 40,
  groundFriction: 55,
  icePush: 16,
  iceFriction: 1.2,
  iceAirPush: 4,
  crateIceFriction: 0.8,
  airPush: 30,
  airRange: 3,
  gravity: 32,
  fallSpeed: 18,
  jumpSpeed: Math.sqrt(160),
  windSpeed: 8,
  windPush: 110,
  windHold: 70,
  windSteer: 2.4,
  crateWindSpeed: 2.5,
  windDrift: 2.6,
  windRange: 6,
  windAirRange: 2,
  fragileTime: 0.3,
  fragileReform: 4,
  dt: 1 / 120,
  edge: 1e-8,
  interactionRange: 1.25,
});

export const overlaps = (a, b) =>
  a.x < b.x + b.w - P.edge && a.x + a.w > b.x + P.edge &&
  a.y < b.y + b.h - P.edge && a.y + a.h > b.y + P.edge;

const rect = (x, y, w, h) => ({ x, y, w, h });
const playerRect = p => rect(p.x, p.y, P.playerWidth, P.playerHeight);
const crateRect = c => rect(c.x, c.y, 1, 1);
const approach = (v, target, amount) =>
  v < target ? Math.min(v + amount, target) : Math.max(v - amount, target);

function parseLevel(level) {
  const items = { gifts: [], crates: [], plates: [], fanPlates: [], gates: [], doors: [], trees: [], fragile: [], pads: [], gated: [], hFans: [] };
  let spawn;
  const tiles = level.rows.map((row, y) => [...row].map((tile, x) => {
    const at = { x, y };
    if ("gCDSKTFB".includes(tile)) {
      ({ g: items.gifts, C: items.crates, S: items.plates, K: items.gates, D: items.doors, T: items.trees, F: items.fragile, B: items.pads }[tile]).push(at);
    }
    if (tile === "b") items.gated.push(at);
    // P is the fan's own plate: the gated fan stands still until this plate is pressed.
    if (tile === "P") items.fanPlates.push(at);
    if (tile === ">" || tile === "<") items.hFans.push({ x, y, dir: tile === ">" ? 1 : -1 });
    if (tile === "R") spawn = { x: x + 0.1, y };
    return tile;
  }));
  if (!spawn) throw new Error("Map is missing a spawn R");
  if (tiles.some(row => row.length !== tiles[0].length)) throw new Error("Map must be rectangular");
  for (const pad of [...items.pads, ...items.gated]) {
    const below = tiles[pad.y + 1]?.[pad.x];
    if (below !== "#" && below !== "I") throw new Error(`Wind fan at ${pad.x},${pad.y} must stand on solid ground`);
  }
  for (const fan of items.hFans) {
    const above = tiles[fan.y - 1]?.[fan.x];
    if (above === undefined || "#IF><".includes(above)) throw new Error(`Horizontal fan at ${fan.x},${fan.y} needs open air above`);
  }
  return { tiles, items, spawn };
}

export function createWorld(level) {
  const { tiles, items, spawn } = parseLevel(level);
  const world = {
    level,
    tiles,
    items,
    spawn,
    player: { ...spawn, vx: 0, vy: 0, onGround: true, facing: 1 },
    crates: items.crates.map(({ x, y }) => ({ x, y, vx: 0, vy: 0 })),
    fragile: items.fragile.map(({ x, y }) => ({ x, y, load: 0, down: 0, broken: false, touched: false, fuse: 0 })),
    collected: new Set(),
    phase: "playing",
    ticks: 0,
  };
  evaluatePlates(world);
  return world;
}

// Switch state for every frame. Every plate is pressed by the hero or a crate standing on it.
// Gate plate i ('S') opens gate i; fan plate i ('P') is the only thing that runs gated fan i,
// so the two switches are separate and a gated fan is always off until its own plate is held down.
function evaluatePlates(world) {
  const p = world.player;
  const pressed = plate => overlaps(playerRect(p), rect(plate.x, plate.y, 1, 1)) ||
    world.crates.some(c => overlaps(crateRect(c), rect(plate.x, plate.y, 1, 1)));
  const on = world.items.plates.map(pressed);
  const fanOn = world.items.fanPlates.map(pressed);
  world.platesOn = on;
  world.fanPlatesOn = fanOn;
  world.switchOn = world.items.gates.map((_, i) => !!on[i]);
  world.gatedOn = world.items.gated.map((_, i) => !!fanOn[i]);
}


export function resetWorld(world) {
  const fresh = createWorld(world.level);
  for (const key of Object.keys(world)) delete world[key];
  Object.assign(world, fresh);
}

function solidAt(world, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  if (y >= world.tiles.length) return false;
  if (y < 0 || x < 0 || x >= world.tiles[0].length) return true;
  const tile = world.tiles[y][x];
  if (tile === "K") {
    const index = world.items.gates.findIndex(g => g.x === x && g.y === y);
    return world.switchOn ? !world.switchOn[index] : true;
  }
  return tile === "#" || tile === "I" || tile === "F" || tile === ">" || tile === "<";
}

// The whole column above the fan, up to the sky: anything inside it is blown upward.
const fanZone = pad => rect(pad.x, 0, 1, pad.y + 1.05);

// The first active updraft column covering the body, or null. Gated fans blow only while their own plate is pressed.
function updraftAt(world, body) {
  for (const pad of world.items.pads) if (overlaps(body, fanZone(pad))) return pad;
  for (let i = 0; i < world.items.gated.length; i++) {
    if (world.gatedOn?.[i] === true && overlaps(body, fanZone(world.items.gated[i]))) return world.items.gated[i];
  }
  return null;
}

// Horizontal drift (tiles/s) from every sideways fan whose wind covers the body.
function hWindDrift(world, body) {
  let drift = 0;
  for (const fan of world.items.hFans) {
    const left = fan.dir > 0 ? fan.x + 1 : fan.x - P.windRange;
    if (overlaps(body, rect(left, 0, P.windRange, fan.y))) drift += fan.dir * P.windDrift;
  }
  return drift;
}

function touchesStatic(world, body) {
  for (let y = Math.floor(body.y); y <= Math.floor(body.y + body.h - P.edge); y++) {
    for (let x = Math.floor(body.x); x <= Math.floor(body.x + body.w - P.edge); x++) {
      if (solidAt(world, x, y)) return true;
    }
  }
  return false;
}

function blocked(world, body, ignoredCrate = -1) {
  return touchesStatic(world, body) || world.crates.some((crate, i) => i !== ignoredCrate && overlaps(body, crateRect(crate)));
}

function largestMove(world, body, dx, ignoredCrate = -1) {
  if (!blocked(world, rect(body.x + dx, body.y, body.w, body.h), ignoredCrate)) return dx;
  let allowed = 0;
  for (let i = 1; i <= 128; i++) {
    const next = dx * i / 128;
    if (blocked(world, rect(body.x + next, body.y, body.w, body.h), ignoredCrate)) return allowed;
    allowed = next;
  }
  return allowed;
}

function movePlayerX(world, dx, pushing) {
  const p = world.player;
  const dir = Math.sign(dx);
  if (!dir) return;
  if (pushing) for (const crate of world.crates) {
    const index = world.crates.indexOf(crate);
    if (!overlaps(rect(p.x + dx, p.y, P.playerWidth, P.playerHeight), crateRect(crate))) continue;
    const wanted = dir * Math.min(Math.abs(dx), P.pushSpeed * P.dt);
    const moved = largestMove(world, crateRect(crate), wanted, index);
    crate.x += moved;
    crate.vx = moved / P.dt;
    crate.pushed = true;
    if (Math.abs(moved) < Math.abs(dx)) dx = moved;
  }
  p.x += largestMove(world, playerRect(p), dx);
}

function moveVertical(world, body, dy, hasCrates, ignoredCrate = -1) {
  if (!dy) return false;
  const direction = Math.sign(dy);
  let allowed = 0;
  const collided = (amount) => blocked(world, rect(body.x, body.y + amount, body.w, body.h), ignoredCrate) ||
    (hasCrates && world.crates.some(c => overlaps(rect(body.x, body.y + amount, body.w, body.h), crateRect(c))));
  if (!collided(dy)) allowed = dy;
  else {
    let bad = dy;
    for (let i = 0; i < 32; i++) {
      const mid = (allowed + bad) / 2;
      if (collided(mid)) bad = mid;
      else allowed = mid;
    }
  }
  body.y += allowed;
  // Binary search leaves float drift at contact; align tile surfaces exactly, but keep the exact
  // contact height when landing on a crate that floats at a fractional height.
  if (direction > 0 && Math.abs(allowed) < Math.abs(dy)) {
    const snapped = Math.round(body.y + body.h) - body.h;
    const snappedRect = rect(body.x, snapped, body.w, body.h);
    const hitsCrate = hasCrates && world.crates.some(c => overlaps(snappedRect, crateRect(c)));
    if (!hitsCrate) body.y = snapped;
    return true;
  }
  return false;
}

function updateCrates(world, dt) {
  world.crates.forEach((crate, index) => {
    const onIce = world.tiles[Math.floor(crate.y + 1)]?.[Math.floor(crate.x + 0.5)] === "I";
    if (crate.pushed) {
      crate.pushed = false;
      if (!onIce) crate.vx = 0;
    } else if (crate.vx) {
      if (!onIce) {
        crate.vx = 0;
      } else {
        const dx = crate.vx * dt;
        const moved = largestMove(world, crateRect(crate), dx, index);
        crate.x += moved;
        if (Math.abs(moved) < Math.abs(dx) - 1e-9) crate.vx = 0;
        else {
          const loss = P.crateIceFriction * dt;
          crate.vx = Math.sign(crate.vx) * Math.max(0, Math.abs(crate.vx) - loss);
        }
      }
    }
    const sideWind = hWindDrift(world, crateRect(crate));
    if (sideWind) crate.x += largestMove(world, crateRect(crate), sideWind * dt, index);
    const startY = crate.y;
    const previousVy = crate.vy;
    crate.vy = Math.min(previousVy + P.gravity * dt, P.fallSpeed);
    if (updraftAt(world, crateRect(crate))) crate.vy = approach(crate.vy, -P.crateWindSpeed, P.windPush * dt);
    const body = crateRect(crate);
    const wanted = (previousVy + crate.vy) / 2 * dt;
    const landed = moveVertical(world, body, wanted, false, index);
    crate.y = body.y;
    if (landed) crate.vy = 0;
    else if (wanted < 0 && body.y > startY + wanted + 1e-9) crate.vy = 0;
    // A crate rising into the hero stops under their feet instead of overlapping them.
    if (overlaps(crateRect(crate), playerRect(world.player))) { crate.y = startY; crate.vy = 0; }
  });
}

// Thin ice collapses as soon as it is touched: the touch starts a short fuse (a passing step is
// enough, standing still is not needed) and a collapsing tile touches its neighbours in turn.
function touchIce(world, x, y) {
  for (const f of world.fragile) {
    if (f.broken || f.x !== x || f.y !== y) continue;
    if (!f.touched) { f.touched = true; f.fuse = P.fragileTime; }
    else f.fuse = Math.min(f.fuse, P.fragileTime);
    return;
  }
}

function breakIce(world, f) {
  f.broken = true;
  f.touched = false;
  f.fuse = 0;
  f.load = 0;
  f.down = P.fragileReform;
  world.tiles[f.y][f.x] = "~";
  touchIce(world, f.x - 1, f.y);
  touchIce(world, f.x + 1, f.y);
}

function updateFragile(world, dt) {
  const p = world.player;
  const col = Math.floor(p.x + P.playerWidth / 2);
  const feetRow = Math.floor(p.y + P.playerHeight);
  for (const f of world.fragile) {
    const cell = rect(f.x, f.y, 1, 1);
    if (f.broken) {
      if (f.down > 0) f.down = Math.max(0, f.down - dt);
      if (f.down <= 0) {
        const crowded = overlaps(playerRect(p), cell) || world.crates.some(c => overlaps(crateRect(c), cell));
        if (!crowded) {
          f.broken = false;
          f.touched = false;
          f.fuse = 0;
          f.load = 0;
          world.tiles[f.y][f.x] = "F";
        }
      }
      continue;
    }
    if (p.onGround && feetRow === f.y && col === f.x) touchIce(world, f.x, f.y);
    if (!f.touched) continue;
    f.fuse -= dt;
    f.load = Math.min(1, 1 - f.fuse / P.fragileTime);
    if (f.fuse <= 0) breakIce(world, f);
  }
}

function near(a, b) {
  return Math.hypot(a.x + a.w / 2 - (b.x + 0.5), a.y + a.h / 2 - (b.y + 0.5)) <= P.interactionRange;
}

export function stepWorld(world, input = {}, dt = P.dt) {
  if (input.r || input.R) { resetWorld(world); return; }
  if (world.phase !== "playing") return;
  const p = world.player;
  const left = input.a || input.left || input.ArrowLeft;
  const right = input.d || input.right || input.ArrowRight;
  const direction = right ? 1 : left ? -1 : 0;
  if (direction) p.facing = direction;
  const groundRow = world.tiles[Math.floor(p.y + P.playerHeight)];
  const ice = p.onGround && groundRow?.[Math.floor(p.x + P.playerWidth / 2)] === "I";
  const acceleration = p.onGround ? (ice ? P.icePush : P.groundPush) : world.launchIce ? P.iceAirPush : P.airPush;
  const targetVx = direction * P.runSpeed;
  const friction = direction ? acceleration : p.onGround ? (ice ? P.iceFriction : P.groundFriction) : 0;
  p.vx = approach(p.vx, targetVx, friction * dt);
  if (Math.abs(p.vx) < 1e-7 && !direction) p.vx = 0;

  const jump = input.Space || input.space || input.jump || input.w || input.W || input.ArrowUp || input.up;
  if (jump && p.onGround) { p.vy = -P.jumpSpeed; p.onGround = false; world.jumpStartX = p.x; world.launchIce = ice; }
  const previousVy = p.vy;
  p.vy = Math.min(previousVy + P.gravity * dt, P.fallSpeed);
  const sideWind = hWindDrift(world, playerRect(p));
  world.inHWind = sideWind !== 0;
  movePlayerX(world, (p.vx + sideWind) * dt, direction !== 0 && p.onGround);
  if (!p.onGround && Number.isFinite(world.jumpStartX)) {
    // Sideways wind carries a jump further along with it than against it.
    const low = world.jumpStartX - P.airRange - (sideWind < 0 ? P.windAirRange : 0);
    const high = world.jumpStartX + P.airRange + (sideWind > 0 ? P.windAirRange : 0);
    const bounded = Math.max(low, Math.min(high, p.x));
    if (bounded !== p.x) p.vx = 0;
    p.x = bounded;
  }
  // The fan's updraft lifts the hero for the whole height of the column: ride it up to the sky
  // and steer sideways out of the column at the height you want (leaving it stops the lift).
  const inWind = updraftAt(world, playerRect(p));
  if (inWind) {
    if (!world.inWind) world.jumpStartX = p.x;
    p.vy = approach(p.vy, -P.windSpeed, P.windPush * dt);
    p.onGround = false;
    world.launchIce = false;
    world.lastWind = { x: inWind.x, tick: world.ticks };
    // The stream holds the hero in its middle while they let go; steering walks them out.
    if (!direction) {
      const toCentre = inWind.x + 0.5 - (p.x + P.playerWidth / 2);
      p.vx = approach(p.vx, Math.max(-P.windSteer, Math.min(P.windSteer, toCentre * 8)), P.windHold * dt);
    }
  }
  world.inWind = !!inWind;
  const body = playerRect(p);
  const hitGround = moveVertical(world, body, (previousVy + p.vy) / 2 * dt, true);
  p.y = body.y;
  p.onGround = hitGround;
  if (hitGround) {
    p.vy = 0;
    world.jumpStartX = undefined;
    world.launchIce = false;
    world.inWind = false;
  }
  updateCrates(world, dt);
  evaluatePlates(world);
  for (let i = 0; i < world.items.gifts.length; i++) {
    const g = world.items.gifts[i];
    if (!world.collected.has(i) && overlaps(playerRect(p), rect(g.x + 0.2, g.y + 0.2, P.giftSize, P.giftSize))) {
      world.collected.add(i);
    }
  }
  if (world.player.y > world.tiles.length + 1) resetWorld(world);
  updateFragile(world, dt);
  if (input.e || input.E) {
    const all = world.collected.size === world.items.gifts.length;
    const atTree = world.items.trees.some(t => near(playerRect(p), t));
    const atDoor = world.items.doors.some(d => near(playerRect(p), d));
    // The last level ends at its Christmas tree; its door is the same exit, so both end the game.
    if (all && (atTree || (atDoor && world.items.trees.length > 0))) world.phase = "final";
    else if (all && atDoor) world.phase = "interlude";
  }
  world.ticks++;
}
