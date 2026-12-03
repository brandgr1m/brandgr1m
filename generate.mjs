#!/usr/bin/env node
// Turns a GitHub contribution calendar into an animated SVG:
// every green square is a pea, and a little pixel person walks the grid
// collecting handfuls of peas in both hands, stopping every few peas to
// alternate hands shoving them into their mouth one at a time.
// At the end they puke the peas back, slowly trudge off feeling woozy,
// and get punted back to the start by a giant bare foot to loop seamlessly.
//
//   GITHUB_TOKEN=... node generate.mjs <username>     real data
//   node generate.mjs --demo                          random data, no token needed
//
// Writes dist/pea-fork.svg (light) and dist/pea-fork-dark.svg (dark).

import { mkdir, writeFile } from "node:fs/promises";

const args = process.argv.slice(2);
const demo = args.includes("--demo");
const login = process.env.GITHUB_USER || args.find((a) => !a.startsWith("--"));
const token = process.env.GITHUB_TOKEN;
const outDir = process.env.OUT_DIR || "dist";

// How many peas the character collects before stopping to eat (picked at random per batch).
const MIN_BATCH = 3;
const MAX_BATCH = 8;

// ---------------------------------------------------------------------------
// The character. Each frame is 14 x 20 pixels; every letter is a colour below,
// "." is transparent. Edit these to make it look like you.
// ---------------------------------------------------------------------------
const SPRITE_COLORS = {
  d: "#101216", // dark outline & closed eyes
  h: "#181a1f", // curly black hair base
  H: "#383e4a", // curly black hair highlight
  a: "#5c4435", // short mustache & jawline stubble
  f: "#323740", // thin round wire glasses frame & beak
  l: "#e8f2fc", // glasses lens shine
  e: "#4a2812", // dark brown eyes
  s: "#deb18d", // warm light-olive tan skin
  S: "#c08f6b", // tan skin shadow
  c: "#d88a78", // cheek blush
  m: "#9a5444", // closed smile
  M: "#421115", // open mouth interior
  r: "#c94c4c", // tongue accent
  v: "#8a96a6", // silver chain at collar
  t: "#e4e2dc", // white-washed shirt base
  T: "#f3f2ee", // white-washed shirt highlight
  u: "#c5c2b9", // white-washed shirt shadow
  p: "#23272f", // black pants base
  P: "#3a404c", // black pants crease highlight
  b: "#dedcd6", // white-washed shoe upper
  B: "#b5b2a8", // white-washed shoe sole / shading
  g: "#94b25c", // queasy skin, right before the peas come back up
  G: "#748f44", // queasy skin shadow
  z: "#c7c38a", // slightly pale/woozy skin while trudging off after puking
  Z: "#a4a06d", // woozy skin shadow
  q: "#58a6ff", // sweat drop
  // Shoulder conure parrot colors
  o: "#e84b1e", // conure orange-red head / belly
  O: "#f7941d", // conure bright orange crown
  w: "#ffffff", // conure white eye-ring / impact flash
  y: "#f7cf26", // conure yellow wing patch / impact star
  n: "#2b7a29", // conure forest green wing/tail
  N: "#46a638", // conure bright green highlight
};

const HEAD_TOP = [
  "..dddd.dddd...",
  ".dhHhhhHhhHhd.",
  "dhHhhHhhHhhHhd",
  "dhhHhhHhhHhhhd",
];

const FACE_NEUTRAL = [
  "dhhssffssffsd.",
  ".dhsflefflefd.",
  ".dhSsffssffsd.",
  ".daassssaaasd.",
  "..daasssmmsad.",
  "...ddaaaaadd..",
];
const FACE_EAT_OPEN = [
  "dhhssffssffsd.",
  ".dhsflefflefd.",
  ".dhSsffssffsd.",
  ".daassssaaasd.",
  "..daasssMMMsd.",
  "...ddaaaMrdd..",
];
const FACE_CHEW_CLOSED = [
  "dhhssffssffsd.",
  ".dhsfddffddfd.",
  ".dhSsffssffsd.",
  ".daasscsaaasd.",
  "..daasssmmcsd.",
  "...ddaaaaadd..",
];
const FACE_SICK = [
  "dhhqgffggffgd.",
  ".dhqflefflefd.",
  ".dhGgffggffgd.",
  ".daaggggaaagd.",
  "..daaggmgmgad.",
  "...ddaaaaadd..",
];
const FACE_PUKE = [
  "dhhggffggffgd.",
  ".dhgfdlffldfd.",
  ".dhGgffggffgd.",
  ".daaggggaaagd.",
  "..daagggMMMgd.",
  "...ddaaaMMdd..",
];
const FACE_WOOZY = [
  "dhhqzffzzffzd.",
  ".dhqfddffddfd.",
  ".dhZzffzzffzd.",
  ".daazzzzaaazd.",
  "..daazzmzmzad.",
  "...ddaaaaadd..",
];
const FACE_FLY = [
  "dhhqsffssffsd.",
  ".dhqflefflefd.",
  ".dhSsffssffsd.",
  ".daassssaaasd.",
  "..daasssMMMsd.",
  "...ddaaaMMdd..",
];

// Clean white-washed torso (both hands are rendered separately so they can carry & feed peas).
const BODY = [
  "...dddddddd...",
  "..duuvsssvtud.",
  ".duutTvvvttud.",
  ".duutttttttud.",
  "..duutttttud..",
  "..dPppppppPd..",
];

// Little sun/jenday conure perched on the shoulder (10 x 7 pixels).
const PARROT = [
  "......ddd.",
  ".....dOood",
  "....dOowof",
  "..ddnNyood",
  ".dnnyNnoo.",
  "dnnnNNod..",
  "dd..ddd...",
];

const LEGS_STAND = [
  "..dPppddppPd..",
  "..dPpPddpPPd..",
  "..dbbbd.dbbbd.",
  "..dBBBd.dBBBd.",
];
const LEGS_STEP_A = [
  "..dPppddppPd..",
  ".dPppd..dppPd.",
  "dbbbd....dbbbd",
  "dBBBd....dBBBd",
];
const LEGS_PASS = [
  "...dPppppPd...",
  "...dPppdPPd...",
  "...dbbbdbbd...",
  "...dBBBdBBd...",
];
const LEGS_STEP_B = [
  "..dppPddPppd..",
  ".dppPd..dPppd.",
  "dbbbd....dbbbd",
  "dBBBd....dBBBd",
];

const FRAMES = {
  stand: [...HEAD_TOP, ...FACE_NEUTRAL, ...BODY, ...LEGS_STAND],
  walk0: [...HEAD_TOP, ...FACE_NEUTRAL, ...BODY, ...LEGS_STEP_A],
  walk1: [...HEAD_TOP, ...FACE_NEUTRAL, ...BODY, ...LEGS_PASS],
  walk2: [...HEAD_TOP, ...FACE_NEUTRAL, ...BODY, ...LEGS_STEP_B],
  woozy0: [...HEAD_TOP, ...FACE_WOOZY, ...BODY, ...LEGS_STEP_A],
  woozy1: [...HEAD_TOP, ...FACE_WOOZY, ...BODY, ...LEGS_PASS],
  woozy2: [...HEAD_TOP, ...FACE_WOOZY, ...BODY, ...LEGS_STEP_B],
  eatOpen: [...HEAD_TOP, ...FACE_EAT_OPEN, ...BODY, ...LEGS_STAND],
  chewClosed: [...HEAD_TOP, ...FACE_CHEW_CLOSED, ...BODY, ...LEGS_STAND],
  sick: [...HEAD_TOP, ...FACE_SICK, ...BODY, ...LEGS_STAND],
  puke: [...HEAD_TOP, ...FACE_PUKE, ...BODY, ...LEGS_STAND],
  fly: [...HEAD_TOP, ...FACE_FLY, ...BODY, ...LEGS_STEP_A],
};

// Pixel-art cupped hand (4 x 4 pixels, centered on its anchor).
const HAND = [
  ".dd.",
  "dssd",
  "dSsd",
  ".dd.",
];

// Giant bare pixel foot & shin (20 x 17 pixels, pointing left: bare shin top-right, toes left, curved arch).
const FOOT_COLORS = {
  d: "#101216", // outline & toe crease
  s: "#f0c29e", // bare foot skin
  S: "#cfa07c", // sole / arch / heel shading
  n: "#ffe4d0", // toenail highlight
};
const FOOT = [
  "..............ddddd.",
  ".............dssssSd",
  "............dsssssSd",
  "............dsssssSd",
  "...........dssssssSd",
  "...........dssssssSd",
  "..........dssssssSd.",
  ".........dsssssssSd.",
  "........dssssssssSd.",
  ".......dsssssssssSd.",
  ".....ddssssssssssSd.",
  "..dddnnssssssssssSd.",
  ".dnnsssssssssssssSd.",
  "dsssddsssssssssssSd.",
  "dsssSsssssSSsssssSd.",
  ".dddSSddd..ddSSSdd..",
  "....ddd......ddd....",
];

// Comic impact starburst on kick contact (9 x 9 pixels).
const POW = [
  "....y....",
  ".y..y..y.",
  "..yOwOy..",
  "...www...",
  "yyOwwwOyy",
  "...www...",
  "..yOwOy..",
  ".y..y..y.",
  "....y....",
];

const PX = 2; // screen pixels per sprite pixel
const SPRITE_W = 14 * PX;
const SPRITE_H = 20 * PX;
const SPRITE_OX = -SPRITE_W / 2;
const SPRITE_OY = -SPRITE_H + 6; // feet just below the pea's centre
const MOUTH = [SPRITE_OX + 9 * PX, SPRITE_OY + 8 * PX]; // where peas enter & come out
const PARROT_OFFSET = [SPRITE_OX - 7 * PX, SPRITE_OY + 5 * PX]; // perched high on left shoulder behind ear
const FOOT_OFFSET = [-15 * PX, -2 * PX]; // bare foot pixels relative to upper shin pivot (col 15, row 2)

// Two hands holding cupped handfuls of peas (up to 4 per hand, alternating pickups & bites).
const HANDS = [
  {
    rest: [-7, -5],     // left hand cupped in front of left torso (below shoulder parrot)
    eat: [2, -13],      // lifted right under the open mouth
    clutch: [-3, -4],   // clutching stomach while sick / puking / trudging
    fly: [-13, -17],    // flung up in panic while punted through the air
  },
  {
    rest: [12, -6],     // right hand cupped out on the right
    eat: [7, -13],      // lifted right beside/under the open mouth
    clutch: [4, -4],    // clutching stomach while sick / puking
    woozy: [11, -3],    // hanging weakly low while trudging off
    fly: [14, -17],     // flung up in panic while punted through the air
  },
];
// Snug 4-pea handful resting directly on top of each cupped palm (bottom of pile first).
const HAND_SLOTS = [
  [-2.4, -3.2], [2.4, -3.4], [-1.8, -7.8], [2.0, -8.0],
];

// ---------------------------------------------------------------------------

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

async function fetchCalendar() {
  if (!login) throw new Error("Pass a GitHub username (or set GITHUB_USER), or use --demo.");
  if (!token) throw new Error("Set GITHUB_TOKEN, or use --demo.");
  const query = `query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { contributionCount contributionLevel weekday date } }
        }
      }
    }
  }`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "pea-fork" },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub API error: ${JSON.stringify(json.errors || json)}`);
  const cal = json.data.user.contributionsCollection.contributionCalendar;
  return {
    total: cal.totalContributions,
    weeks: cal.weeks.map((w) =>
      w.contributionDays.map((d) => ({
        count: d.contributionCount,
        level: LEVELS[d.contributionLevel] ?? 0,
        weekday: d.weekday,
      }))
    ),
  };
}

function demoCalendar() {
  let total = 0;
  const weeks = Array.from({ length: 53 }, () =>
    Array.from({ length: 7 }, (_, weekday) => {
      const level = Math.random() < 0.45 ? 0 : 1 + Math.floor(Math.random() ** 1.6 * 4);
      const count = level ? level * 2 + Math.floor(Math.random() * 3) : 0;
      total += count;
      return { count, level, weekday };
    })
  );
  return { total, weeks };
}

// Seeded random, so the light and dark images match and the batches change once a day.
function seededRandom(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const THEMES = {
  light: {
    empty: "#ebedf0",
    peas: ["", "#9be9a8", "#40c463", "#30a14e", "#216e39"],
    peaRim: "rgba(18,54,28,0.28)",
    shine: "rgba(255,255,255,0.75)",
    text: "#57606a",
    muted: "#8c959f",
    shadow: "rgba(0,0,0,0.16)",
  },
  dark: {
    empty: "#161b22",
    peas: ["", "#0e4429", "#006d32", "#26a641", "#39d353"],
    peaRim: "rgba(0,0,0,0.5)",
    shine: "rgba(255,255,255,0.5)",
    text: "#8b949e",
    muted: "#6e7681",
    shadow: "rgba(0,0,0,0.45)",
  },
};

const CELL = 11;
const STEP = 15;
const PAD_LEFT = 30;
const PAD_RIGHT = 82; // extra room on the right for the longer woozy trudge and giant bare foot kick
const PAD_TOP = 56; // room for character, shoulder parrot, and kick-arc headroom
const SPEED = 110; // px per second while walking
const BITE = 0.3; // seconds per alternating hand-to-mouth bite
const f = (n) => Math.round(n * 1000) / 1000;
const kf = (n) => Math.round(n * 100000) / 100000;

// Accurate arc length of a quadratic Bezier curve (used for kick-flight keyPoints).
function quadLength(x0, y0, cx, cy, x1, y1, steps = 64) {
  let len = 0;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const m = 1 - u;
    const x = m * m * x0 + 2 * m * u * cx + u * u * x1;
    const y = m * m * y0 + 2 * m * u * cy + u * u * y1;
    len += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return len;
}

// Merge same-colour horizontal pixel runs into a single <path> per colour (no subpixel seams, smaller SVG).
function spritePaths(rows, colors = SPRITE_COLORS, x0 = 0, y0 = 0) {
  const byColor = new Map();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      if (c === ".") { x++; continue; }
      let end = x;
      while (end < row.length && row[end] === c) end++;
      const w = (end - x) * PX;
      const seg = `M${x0 + x * PX} ${y0 + y * PX}h${w}v${PX}h-${w}z`;
      byColor.set(c, (byColor.get(c) || "") + seg);
      x = end;
    }
  });
  let out = "";
  for (const [c, d] of byColor) out += `<path fill="${colors[c]}" d="${d}"/>`;
  return out;
}

// Opacity that is 1 only while `on(t)` holds, switching at the given boundary times.
function discreteOpacity(boundaries, on, T) {
  const times = [0, ...boundaries.filter((b) => b > 0 && b < T)].sort((a, b) => a - b);
  const keyTimes = [];
  const values = [];
  for (let i = 0; i < times.length; i++) {
    const mid = (times[i] + (times[i + 1] ?? T)) / 2;
    const v = on(mid) ? 1 : 0;
    if (values.length && values[values.length - 1] === v) continue;
    keyTimes.push(kf(times[i] / T));
    values.push(v);
  }
  if (values.length === 1) {
    return values[0] ? "" : `<animate attributeName="opacity" calcMode="discrete" values="0;0" keyTimes="0;1" dur="${f(T)}s" repeatCount="indefinite"/>`;
  }
  return `<animate attributeName="opacity" calcMode="discrete" values="${values.join(";")}" keyTimes="${keyTimes.join(";")}" dur="${f(T)}s" repeatCount="indefinite"/>`;
}

// Smooth spline keyframe animation over [0, T]. Each entry is [timeSec, value, splineOut?].
const EASE_IN_OUT = "0.42 0 0.58 1";
const EASE_OUT = "0.22 1 0.36 1";
const EASE_IN = "0.55 0 1 0.45";
const LINEAR = "0 0 1 1";

function splineAnim(attr, entries, T, extra = "") {
  if (entries.length < 2) return "";
  const kts = [];
  const vals = [];
  const splines = [];
  for (let i = 0; i < entries.length; i++) {
    const [sec, val] = entries[i];
    let kt = kf(Math.min(Math.max(sec / T, 0), 1));
    if (kts.length && kt < kts[kts.length - 1]) kt = kts[kts.length - 1];
    if (kts.length && kt === kts[kts.length - 1] && vals[vals.length - 1] === val) continue;
    if (kts.length) splines.push(entries[i - 1][2] ?? LINEAR);
    kts.push(kt);
    vals.push(val);
  }
  if (kts.length < 2 || vals.every((v) => v === vals[0])) return "";
  if (kts[0] > 0) { kts.unshift(0); vals.unshift(vals[0]); splines.unshift(LINEAR); }
  if (kts[kts.length - 1] < 1) { kts.push(1); vals.push(vals[vals.length - 1]); splines.push(LINEAR); }
  const tag = extra ? "animateTransform" : "animate";
  return `<${tag} attributeName="${attr}" ${extra}calcMode="spline" values="${vals.join(";")}" keyTimes="${kts.join(";")}" keySplines="${splines.join(";")}" dur="${f(T)}s" repeatCount="indefinite"/>`;
}

function render({ total, weeks }, theme, seed) {
  const t = THEMES[theme];
  const rand = seededRandom(seed);
  const width = PAD_LEFT + weeks.length * STEP - (STEP - CELL) + PAD_RIGHT;
  const gridBottom = PAD_TOP + 7 * STEP - (STEP - CELL);
  const height = gridBottom + 30;
  const pos = (w, weekday) => [PAD_LEFT + w * STEP + CELL / 2, PAD_TOP + weekday * STEP + CELL / 2];

  // Peas in the order they get collected: down one column, up the next.
  const peas = [];
  weeks.forEach((days, w) => {
    const ordered = [...days].sort((a, b) => a.weekday - b.weekday);
    if (w % 2) ordered.reverse();
    for (const d of ordered) if (d.level > 0) peas.push({ ...d, xy: pos(w, d.weekday) });
  });
  const n = peas.length;

  // Split into batches of a random size; the character eats at the end of each one.
  const batches = [];
  for (let i = 0; i < n; ) {
    const size = MIN_BATCH + Math.floor(rand() * (MAX_BATCH - MIN_BATCH + 1));
    batches.push(peas.slice(i, i + size));
    i += size;
  }

  // Timeline: when the character reaches each pea, and each alternating-hand bite during meals.
  const START = 0.55;
  let time = START;
  const meals = []; // { start, end, batch, xy, bites }
  const cum = [0];
  peas.forEach((p, i) => {
    if (i > 0) {
      const d = Math.hypot(p.xy[0] - peas[i - 1].xy[0], p.xy[1] - peas[i - 1].xy[1]);
      cum.push(cum[i - 1] + d);
      time += d / SPEED;
    }
    p.at = time;
  });

  // Insert the meal pauses and build alternating left/right hand bites (one pea at a time).
  let shift = 0;
  const allBites = [];
  for (const batch of batches) {
    for (const p of batch) p.at += shift;
    const last = batch[batch.length - 1];
    const count = batch.length;
    const mealStart = last.at;
    const mealDur = count * BITE + 0.24;
    const bites = [];
    for (let stepIdx = 0; stepIdx < count; stepIdx++) {
      const j = count - 1 - stepIdx;
      const side = j % 2; // 0 = left hand, 1 = right hand
      const slotIdx = Math.floor(j / 2); // 0..3 within that hand
      const bStart = mealStart + 0.1 + stepIdx * BITE;
      const bPeak = bStart + BITE * 0.44;
      const bEnd = bStart + BITE * 0.96;
      const openFrom = bStart + BITE * 0.14;
      const openTo = bPeak + 0.04;
      const nomFrom = bPeak - 0.02;
      const nomTo = bPeak + 0.22;
      const bite = {
        p: batch[j], j, stepIdx, side, slotIdx, xy: last.xy,
        start: bStart, peak: bPeak, end: bEnd, openFrom, openTo, nomFrom, nomTo,
      };
      bites.push(bite);
      allBites.push(bite);
    }
    meals.push({ start: mealStart, end: mealStart + mealDur, batch, xy: last.xy, bites });
    shift += mealDur;
  }
  const finish = n ? meals[meals.length - 1].end : START + 2;

  // The finale: turn green, puke all peas back, slowly trudge off feeling woozy,
  // then get punted by a giant bare foot back to peas[0] for a seamless loop!
  const SICK = 1.05;
  const pukeStart = finish + SICK;
  const PUKE = Math.min(Math.max(n * 0.015, 1.2), 3);
  const firstXY = n ? peas[0].xy : pos(Math.floor(weeks.length / 2), 3);
  const lastXY = n ? peas[n - 1].xy : firstXY;
  const trudgeXY = [Math.min(lastXY[0] + 50, width - 36), lastXY[1]];
  // Mouth position accounts for the forward hunch (+7 deg around feet) during puking.
  const mouth = [lastXY[0] + MOUTH[0] + 2.5, lastXY[1] + MOUTH[1] + 0.5];
  const order = peas.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.forEach((pi, r) => {
    const p = peas[pi];
    p.launch = pukeStart + (r / Math.max(n, 1)) * PUKE;
    p.land = p.launch + 0.45 + Math.hypot(p.xy[0] - mouth[0], p.xy[1] - mouth[1]) / 900;
    p.arcJitter = (rand() - 0.5) * 24;
  });
  const pukeEnd = n ? Math.max(...peas.map((p) => p.land)) : pukeStart;
  const trudgeStart = pukeEnd;
  const TRUDGE = 3.0; // longer slow sluggish shuffle away feeling woozy
  const kickAt = trudgeStart + TRUDGE;
  const FLY = 1.15; // high spinning flight back to the start
  const landAt = kickAt + FLY;
  const LAND = 0.35; // bouncy landing squish before seamless restart
  const T = n > 0 ? landAt + LAND : pukeEnd + 1;
  const k = (s) => kf(Math.min(Math.max(s / T, 0), 1));
  const L_walk = cum[n - 1] || 0;

  // Empty squares.
  const empties = [];
  weeks.forEach((days, w) =>
    days.forEach((d) => {
      const [cx, cy] = pos(w, d.weekday);
      empties.push(`<rect x="${f(cx - CELL / 2)}" y="${f(cy - CELL / 2)}" width="${CELL}" height="${CELL}" rx="2.5"/>`);
    })
  );

  const peaShape = (r, fill) =>
    `<circle r="${f(r)}" fill="${fill}" stroke="${t.peaRim}" stroke-width="0.7"/>` +
    `<circle cx="${f(-r * 0.34)}" cy="${f(-r * 0.34)}" r="${f(r * 0.28)}" fill="${t.shine}"/>`;

  // Peas on the grid: pop off when picked up, fly out of the mouth on varied arcs, bounce on landing.
  const peaEls = peas.map((p) => {
    const [cx, cy] = p.xy;
    const scaleKF = [
      [0, "1", LINEAR],
      [p.at - 0.01, "1", EASE_OUT],
      [p.at + 0.03, "1.18", EASE_IN],
      [p.at + 0.11, "0", LINEAR],
      [p.launch, "0", EASE_OUT],
      [p.launch + 0.06, "1", LINEAR],
      [p.land - 0.01, "1", EASE_OUT],
      [p.land + 0.05, "1.22", EASE_IN_OUT],
      [p.land + 0.12, "0.94", EASE_OUT],
      [p.land + 0.18, "1", LINEAR],
      [T, "1", LINEAR],
    ];
    const sx = mouth[0] - cx;
    const sy = mouth[1] - cy;
    const basePeak = Math.min(sy, 0) - 24 - Math.hypot(sx, sy) * 0.24 + p.arcJitter;
    const peak = Math.max(basePeak, 8 - 2 * cy - 0.5 * sy);
    const arc = `M${f(sx)} ${f(sy)} Q${f(sx / 2)} ${f(peak)} 0 0`;
    const mt = [0, k(p.at + 0.12), k(p.launch), k(p.land), 1];
    for (let j = 1; j < mt.length; j++) mt[j] = Math.max(mt[j], mt[j - 1]);
    return `<g transform="translate(${f(cx)} ${f(cy)})"><g>` +
      `<animateMotion path="${arc}" keyPoints="1;1;0;1;1" keyTimes="${mt.join(";")}" calcMode="spline" keySplines="${LINEAR};${LINEAR};0.2 0.7 0.45 1;${LINEAR}" dur="${f(T)}s" repeatCount="indefinite"/>` +
      `<g>${splineAnim("transform", scaleKF, T, 'type="scale" ')}` +
      peaShape(3.3 + p.level * 0.52, t.peas[p.level]) +
      `</g></g></g>`;
  });

  // Character movement: walk at constant speed, pause to eat, slowly trudge right,
  // then fly in a high parabolic arc back to peas[0] when punted by the giant bare foot!
  let motion;
  if (n === 0) {
    const [cx, cy] = pos(Math.floor(weeks.length / 2), 3);
    motion = `<animateMotion path="M${cx} ${cy} l0.01 0" dur="${f(T)}s" repeatCount="indefinite"/>`;
  } else {
    const dTrudge = Math.hypot(trudgeXY[0] - lastXY[0], trudgeXY[1] - lastXY[1]);
    const arcCX = (trudgeXY[0] + firstXY[0]) / 2;
    const arcTop = 46; // high soaring arc keeping both tumbling body and "WHOA!" inside frame
    const arcCY = 2 * arcTop - (trudgeXY[1] + firstXY[1]) / 2;
    const dFly = quadLength(trudgeXY[0], trudgeXY[1], arcCX, arcCY, firstXY[0], firstXY[1]);
    const L_total = L_walk + dTrudge + dFly;
    const fracWalkEnd = L_total ? L_walk / L_total : 0;
    const fracTrudgeEnd = L_total ? (L_walk + dTrudge) / L_total : 0;

    // Each entry: [timeSec, keyPointFrac, splineOut]
    const pts = [[0, 0, LINEAR]];
    const mealEnds = new Map(meals.map((m) => [m.batch[m.batch.length - 1], m.end]));
    peas.forEach((p, i) => {
      const frac = L_total ? cum[i] / L_total : 0;
      pts.push([p.at, frac, LINEAR]);
      if (mealEnds.has(p)) pts.push([mealEnds.get(p), frac, LINEAR]);
    });
    // Hold at lastXY through sick, puke, and recover; then sluggish trudge to trudgeXY;
    // brief 30ms impact beat on contact, then fast parabolic launch back to firstXY!
    pts.push(
      [trudgeStart, fracWalkEnd, EASE_IN_OUT],
      [kickAt, fracTrudgeEnd, LINEAR],
      [kickAt + 0.03, fracTrudgeEnd, "0.22 0.55 0.4 1"],
      [landAt, 1, LINEAR],
      [T, 1, LINEAR]
    );

    const kts = [];
    const kps = [];
    const ksp = [];
    for (let i = 0; i < pts.length; i++) {
      const [sec, kp] = pts[i];
      let kt = k(sec);
      if (kts.length && kt < kts[kts.length - 1]) kt = kts[kts.length - 1];
      if (kts.length && kt === kts[kts.length - 1] && kps[kps.length - 1] === kf(kp)) continue;
      if (kts.length) ksp.push(pts[i - 1][2] ?? LINEAR);
      kts.push(kt);
      kps.push(kf(kp));
    }
    const d = "M" + peas.map((p) => `${f(p.xy[0])} ${f(p.xy[1])}`).join(" L") +
      ` L${f(trudgeXY[0])} ${f(trudgeXY[1])}` +
      ` Q${f(arcCX)} ${f(arcCY)} ${f(firstXY[0])} ${f(firstXY[1])}`;
    motion = `<animateMotion path="${d}" keyPoints="${kps.join(";")}" keyTimes="${kts.join(";")}" calcMode="spline" keySplines="${ksp.join(";")}" dur="${f(T)}s" repeatCount="indefinite"/>`;
  }

  const RIGHT_EDGE = width - PAD_RIGHT - 36;
  const isEating = (s) => meals.some((m) => s >= m.start && s < m.end);
  const isEatingOpen = (s) => allBites.some((b) => s >= b.openFrom && s < b.openTo);
  const isEatingClosed = (s) => isEating(s) && !isEatingOpen(s);
  const isWalking = (s) => n > 0 && s >= START && s < finish && !isEating(s);
  const isSick = (s) => n > 0 && s >= finish && s < pukeStart;
  const isPuking = (s) => n > 0 && s >= pukeStart && s < pukeEnd;
  const isTrudging = (s) => n > 0 && s >= trudgeStart && s < kickAt;
  const isFlying = (s) => n > 0 && s >= kickAt && s < landAt;
  const isIdle = (s) => !isWalking(s) && !isEating(s) && !isSick(s) && !isPuking(s) && !isTrudging(s) && !isFlying(s);
  const boundaries = [START, finish, pukeStart, pukeEnd, kickAt, landAt, ...meals.flatMap((m) => [m.start, m.end])];
  const mouthBoundaries = [...boundaries, ...allBites.flatMap((b) => [b.openFrom, b.openTo])];
  const nomBoundaries = [...boundaries, ...allBites.flatMap((b) => [b.nomFrom, b.nomTo])];

  // Unified body + hands + parrot motion:
  // - shiver while sick
  // - hunch + retch heave while puking
  // - gentle woozy hunch (+5 deg) while trudging off
  // - two full backward somersaults (-720 deg) around body center while punted through the air
  // - bouncy squash-and-stretch on landing back at the start!
  const bodyTx = [[0, "0 0", LINEAR]];
  const bodyRot = [[0, "0 0 4", LINEAR]];
  const flySpin = [[0, "0 0 -14", LINEAR]];
  const landScale = [[0, "1 1", LINEAR]];
  if (n > 0) {
    bodyTx.push([finish, "0 0", LINEAR]);
    for (let st = finish + 0.08, dir = -1; st < pukeStart - 0.04; st += 0.09, dir *= -1) {
      bodyTx.push([st, `${f(dir * 1.3)} 0`, EASE_IN_OUT]);
    }
    bodyTx.push([pukeStart, "0 0", EASE_OUT]);
    bodyRot.push([pukeStart - 0.12, "0 0 4", EASE_OUT], [pukeStart + 0.1, "7 0 4", LINEAR]);
    for (let pt = pukeStart + 0.12, up = true; pt < pukeEnd - 0.06; pt += 0.14, up = !up) {
      bodyTx.push([pt, up ? "1.3 -1.2" : "0 0.4", EASE_IN_OUT]);
    }
    bodyTx.push([pukeEnd, "0 0", EASE_OUT], [T, "0 0", LINEAR]);
    // Ease straight from puke hunch (+7 deg) into woozy trudge slouch (+5 deg),
    // then snap upright on kick launch.
    bodyRot.push(
      [pukeEnd - 0.05, "7 0 4", EASE_IN_OUT],
      [pukeEnd + 0.25, "5 0 4", LINEAR],
      [kickAt - 0.02, "5 0 4", EASE_OUT],
      [kickAt + 0.04, "0 0 4", LINEAR],
      [T, "0 0 4", LINEAR]
    );
    // Double backward tumble in mid-air from the giant bare foot kick!
    flySpin.push(
      [kickAt, "0 0 -14", "0.2 0.5 0.4 1"],
      [landAt, "-720 0 -14", LINEAR],
      [T, "-720 0 -14", LINEAR]
    );
    // Landing squash-and-stretch right back onto peas[0]!
    landScale.push(
      [landAt - 0.02, "1 1", EASE_OUT],
      [landAt + 0.06, "1.24 0.78", EASE_IN_OUT],
      [landAt + 0.16, "0.94 1.06", EASE_OUT],
      [landAt + 0.26, "1 1", LINEAR],
      [T, "1 1", LINEAR]
    );
  }

  // Build both animated hands (0 = left, 1 = right):
  // - gently bob in alternating phase while walking
  // - alternate lifting straight to the mouth to shove one pea at a time during meals
  // - clutch stomach during sick / puke (left keeps clutching during woozy trudge while right hangs low)
  // - fling up in panic while spinning through the air!
  const handGroups = HANDS.map((cfg, side) => {
    const moveKF = [[0, "0 0", LINEAR]];
    const eatDx = f(cfg.eat[0] - cfg.rest[0]);
    const eatDy = f(cfg.eat[1] - cfg.rest[1]);
    const clutchDx = f(cfg.clutch[0] - cfg.rest[0]);
    const clutchDy = f(cfg.clutch[1] - cfg.rest[1]);
    const woozyPos = cfg.woozy || cfg.clutch;
    const woozyDx = f(woozyPos[0] - cfg.rest[0]);
    const woozyDy = f(woozyPos[1] - cfg.rest[1]);
    const flyDx = f(cfg.fly[0] - cfg.rest[0]);
    const flyDy = f(cfg.fly[1] - cfg.rest[1]);

    const addWalkBob = (segStart, segEnd) => {
      if (segEnd - segStart < 0.22) return;
      moveKF.push([segStart, "0 0", EASE_IN_OUT]);
      let step = side;
      for (let wt = segStart + 0.16; wt < segEnd - 0.12; wt += 0.24, step++) {
        const dy = step % 2 === 0 ? -1.5 : 0.4;
        const dx = step % 2 === 0 ? (side === 0 ? 0.6 : -0.6) : 0;
        moveKF.push([wt, `${dx} ${dy}`, EASE_IN_OUT]);
      }
      moveKF.push([segEnd, "0 0", LINEAR]);
    };

    if (n > 0) {
      let walkStart = START;
      for (const m of meals) {
        addWalkBob(walkStart, m.start);
        for (const b of m.bites) {
          if (b.side !== side) continue;
          moveKF.push(
            [b.start, "0 0", EASE_OUT],
            [b.peak, `${eatDx} ${eatDy}`, LINEAR],
            [b.peak + 0.03, `${eatDx} ${eatDy}`, EASE_IN_OUT],
            [b.end, "0 0", LINEAR]
          );
        }
        walkStart = m.end;
      }
      // Sick & puke -> straight into woozy trudge -> panic arms up in flight -> back to rest on land!
      moveKF.push(
        [finish + 0.04, "0 0", EASE_OUT],
        [finish + 0.3, `${clutchDx} ${clutchDy}`, LINEAR],
        [pukeEnd, `${clutchDx} ${clutchDy}`, EASE_IN_OUT],
        [pukeEnd + 0.28, `${woozyDx} ${woozyDy}`, LINEAR],
        [kickAt - 0.02, `${woozyDx} ${woozyDy}`, EASE_OUT],
        [kickAt + 0.08, `${flyDx} ${flyDy}`, LINEAR],
        [landAt - 0.06, `${flyDx} ${flyDy}`, EASE_OUT],
        [landAt + 0.12, "0 0", LINEAR],
        [T, "0 0", LINEAR]
      );
    }

    // Peas cupped in this hand (up to 4 slots).
    const mouthInHand = [MOUTH[0] - cfg.eat[0], MOUTH[1] - cfg.eat[1]];
    const slots = [];
    HAND_SLOTS.forEach(([sx, sy], slotIdx) => {
      const op = [[0, 0]];
      const col = [];
      const rads = [];
      const mv = [[0, "0 0", LINEAR]];
      const sc = [[0, "0", LINEAR]];
      const shoveDx = f(mouthInHand[0] - sx);
      const shoveDy = f(mouthInHand[1] - sy);
      for (const m of meals) {
        const b = m.bites.find((x) => x.side === side && x.slotIdx === slotIdx);
        if (!b) continue;
        const p = b.p;
        op.push([p.at, 1], [b.peak + 0.02, 0]);
        col.push([p.at, t.peas[p.level]]);
        rads.push([p.at, f(2.7 + p.level * 0.2)]);
        sc.push(
          [Math.max(p.at - 0.005, 0), "0", EASE_OUT],
          [p.at + 0.06, "1.22", EASE_IN_OUT],
          [p.at + 0.12, "1", LINEAR],
          [b.peak - 0.05, "1", EASE_IN],
          [b.peak + 0.02, "0.35", LINEAR],
          [b.peak + 0.04, "0", LINEAR]
        );
        mv.push(
          [b.start + 0.04, "0 0", EASE_IN],
          [b.peak + 0.02, `${shoveDx} ${shoveDy}`, LINEAR],
          [b.peak + 0.04, "0 0", LINEAR]
        );
      }
      if (col.length === 0) return;
      mv.push([T, "0 0", LINEAR]);
      sc.push([T, "0", LINEAR]);
      const disc = (attr, list) =>
        `<animate attributeName="${attr}" calcMode="discrete" values="${list.map((x) => x[1]).join(";")}" keyTimes="${list.map((x) => k(x[0])).join(";")}" dur="${f(T)}s" repeatCount="indefinite"/>`;
      slots.push(
        `<g transform="translate(${sx} ${sy})">` +
        `<g>${splineAnim("transform", mv, T, 'type="translate" ')}` +
        `<g opacity="0">${disc("opacity", op)}` +
        `<g>${splineAnim("transform", sc, T, 'type="scale" ')}` +
        `<circle r="${rads[0][1]}" fill="${col[0][1]}" stroke="${t.peaRim}" stroke-width="0.65">` +
        `${disc("fill", col.length > 1 ? [[0, col[0][1]], ...col] : [[0, col[0][1]]])}` +
        `${disc("r", rads.length > 1 ? [[0, rads[0][1]], ...rads] : [[0, rads[0][1]]])}` +
        `</circle>` +
        `<circle cx="-1.0" cy="-1.0" r="0.9" fill="${t.shine}"/>` +
        `</g></g></g></g>`
      );
    });

    return `
      <g transform="translate(${f(cfg.rest[0])} ${f(cfg.rest[1])})">
        <g>${splineAnim("transform", moveKF, T, 'type="translate" ')}
          ${slots.join("")}
          <g shape-rendering="crispEdges">${spritePaths(HAND, SPRITE_COLORS, -2 * PX, -2 * PX)}</g>
        </g>
      </g>`;
  });

  // Giant bare foot that swings in from the right to punt him back to peas[0]!
  let kicker = "";
  if (n > 0) {
    const footPivotX = f(trudgeXY[0] + 34);
    const footPivotY = f(trudgeXY[1] - 32);
    const footOp = [
      [0, "0", LINEAR],
      [kickAt - 0.36, "0", EASE_OUT],
      [kickAt - 0.24, "1", LINEAR],
      [kickAt + 0.28, "1", EASE_IN],
      [kickAt + 0.44, "0", LINEAR],
      [T, "0", LINEAR],
    ];
    const footSlide = [
      [0, "72 0", LINEAR],
      [kickAt - 0.36, "72 0", EASE_OUT],
      [kickAt - 0.16, "0 0", LINEAR],
      [kickAt + 0.24, "0 0", EASE_IN],
      [kickAt + 0.46, "72 0", LINEAR],
      [T, "72 0", LINEAR],
    ];
    const footSwing = [
      [0, "-30", LINEAR],
      [kickAt - 0.14, "-30", EASE_IN],
      [kickAt, "3", EASE_OUT],
      [kickAt + 0.1, "22", LINEAR],
      [kickAt + 0.24, "22", EASE_IN_OUT],
      [kickAt + 0.44, "-14", LINEAR],
      [T, "-30", LINEAR],
    ];
    const powScale = [
      [0, "0", LINEAR],
      [kickAt - 0.01, "0", EASE_OUT],
      [kickAt + 0.05, "1.35", EASE_IN_OUT],
      [kickAt + 0.14, "1.0", EASE_IN],
      [kickAt + 0.24, "0", LINEAR],
      [T, "0", LINEAR],
    ];
    kicker = `
  <g transform="translate(${footPivotX} ${footPivotY})" opacity="0">
    ${splineAnim("opacity", footOp, T)}
    <g>${splineAnim("transform", footSlide, T, 'type="translate" ')}
      <g>${splineAnim("transform", footSwing, T, 'type="rotate" ')}
        <g shape-rendering="crispEdges">${spritePaths(FOOT, FOOT_COLORS, FOOT_OFFSET[0], FOOT_OFFSET[1])}</g>
      </g>
    </g>
  </g>
  <g transform="translate(${f(trudgeXY[0] + 4)} ${f(trudgeXY[1] - 12)})">
    <g>${splineAnim("transform", powScale, T, 'type="scale" ')}
      <g shape-rendering="crispEdges">${spritePaths(POW, SPRITE_COLORS, -4.5 * PX, -4.5 * PX)}</g>
    </g>
  </g>`;
  }

  const ox = SPRITE_OX;
  const oy = SPRITE_OY;
  const flipFinale = lastXY[0] > RIGHT_EDGE;
  const say = (txt) => flipFinale
    ? `<text x="0" y="${oy - 5}" text-anchor="middle">${txt}</text>`
    : `<text x="${SPRITE_W / 2 + 3}" y="${oy + 9}">${txt}</text>`;

  // Two alternating "nom" positions synced 1-to-1 with every single pea eaten (never 3 in a row).
  const nomSpot = (x, y, anchor, filterFn) => {
    const active = allBites.filter(filterFn);
    if (active.length === 0) return "";
    return `<text x="${x}" y="${y}"${anchor} opacity="0">nom${discreteOpacity(
      nomBoundaries,
      (s) => active.some((b) => s >= b.nomFrom && s < b.nomTo),
      T
    )}</text>`;
  };
  const nomEls = [
    nomSpot(SPRITE_W / 2 + 3, oy + 12, "", (b) => b.xy[0] <= RIGHT_EDGE && b.stepIdx % 2 === 0),
    nomSpot(SPRITE_W / 2 + 7, oy + 4, "", (b) => b.xy[0] <= RIGHT_EDGE && b.stepIdx % 2 === 1),
    nomSpot(2, oy - 3, ' text-anchor="middle"', (b) => b.xy[0] > RIGHT_EDGE && b.stepIdx % 2 === 0),
    nomSpot(-3, oy - 10, ' text-anchor="middle"', (b) => b.xy[0] > RIGHT_EDGE && b.stepIdx % 2 === 1),
  ].join("");

  // 4-frame bouncy walk cycle (0.48s = 0.12s per frame; passing frames bob up 2px).
  const walkFrames = [
    [FRAMES.walk0, 0, "1;0;0;0"],
    [FRAMES.walk1, -2, "0;1;0;0"],
    [FRAMES.walk2, 0, "0;0;1;0"],
    [FRAMES.walk1, -2, "0;0;0;1"],
  ].map(([rows, dy, vals], idx) =>
    `<g${dy ? ` transform="translate(0 ${dy})"` : ""}${idx ? ' opacity="0"' : ""}>${spritePaths(rows)}<animate attributeName="opacity" calcMode="discrete" values="${vals}" dur="0.48s" repeatCount="indefinite"/></g>`
  ).join("");

  // Slow sluggish woozy trudge cycle (0.84s = 0.21s per frame; slight 1px shuffle).
  const woozyFrames = [
    [FRAMES.woozy0, 0, "1;0;0;0"],
    [FRAMES.woozy1, -1, "0;1;0;0"],
    [FRAMES.woozy2, 0, "0;0;1;0"],
    [FRAMES.woozy1, -1, "0;0;0;1"],
  ].map(([rows, dy, vals], idx) =>
    `<g${dy ? ` transform="translate(0 ${dy})"` : ""}${idx ? ' opacity="0"' : ""}>${spritePaths(rows)}<animate attributeName="opacity" calcMode="discrete" values="${vals}" dur="0.84s" repeatCount="indefinite"/></g>`
  ).join("");

  const shadowY = oy + SPRITE_H - 1;
  const character = `
  <g>
    ${motion}
    <g>
      <g>${discreteOpacity(boundaries, isWalking, T)}
        <ellipse cx="0" cy="${shadowY}" rx="9.5" ry="2.3" fill="${t.shadow}">
          <animate attributeName="rx" values="9.5;8;9.5;8;9.5" dur="0.48s" repeatCount="indefinite"/>
        </ellipse>
      </g>
      <g>${discreteOpacity(boundaries, (s) => !isWalking(s) && !isFlying(s), T)}
        <ellipse cx="0" cy="${shadowY}" rx="9.5" ry="2.3" fill="${t.shadow}"/>
      </g>
    </g>
    <g transform="translate(0 ${shadowY})">
      <g>${splineAnim("transform", landScale, T, 'type="scale" ')}
        <g transform="translate(0 ${-shadowY})">
          <g>${splineAnim("transform", flySpin, T, 'type="rotate" ')}
            <g>${splineAnim("transform", bodyRot, T, 'type="rotate" ')}
              <g>${splineAnim("transform", bodyTx, T, 'type="translate" ')}
                <g transform="translate(${ox} ${oy})" shape-rendering="crispEdges">
                  <g>${discreteOpacity(boundaries, isWalking, T)}${walkFrames}</g>
                  <g>${discreteOpacity(mouthBoundaries, isEatingOpen, T)}${spritePaths(FRAMES.eatOpen)}</g>
                  <g>${discreteOpacity(mouthBoundaries, isEatingClosed, T)}${spritePaths(FRAMES.chewClosed)}</g>
                  <g>${discreteOpacity(boundaries, isSick, T)}${spritePaths(FRAMES.sick)}</g>
                  <g>${discreteOpacity(boundaries, isPuking, T)}${spritePaths(FRAMES.puke)}</g>
                  <g>${discreteOpacity(boundaries, isTrudging, T)}${woozyFrames}</g>
                  <g>${discreteOpacity(boundaries, isFlying, T)}${spritePaths(FRAMES.fly)}</g>
                  <g>${discreteOpacity(boundaries, isIdle, T)}${spritePaths(FRAMES.stand)}</g>
                </g>
                <g shape-rendering="crispEdges">
                  <g>${discreteOpacity(boundaries, isWalking, T)}
                    <g>${spritePaths(PARROT, SPRITE_COLORS, PARROT_OFFSET[0], PARROT_OFFSET[1])}<animateTransform attributeName="transform" type="translate" calcMode="discrete" values="0 0;0 -2;0 0;0 -2" dur="0.48s" repeatCount="indefinite"/></g>
                  </g>
                  <g>${discreteOpacity(boundaries, isTrudging, T)}
                    <g>${spritePaths(PARROT, SPRITE_COLORS, PARROT_OFFSET[0], PARROT_OFFSET[1])}<animateTransform attributeName="transform" type="translate" calcMode="discrete" values="0 0;0 -1;0 0;0 -1" dur="0.84s" repeatCount="indefinite"/></g>
                  </g>
                  <g>${discreteOpacity(boundaries, (s) => !isWalking(s) && !isTrudging(s), T)}${spritePaths(PARROT, SPRITE_COLORS, PARROT_OFFSET[0], PARROT_OFFSET[1])}</g>
                </g>
                ${handGroups.join("")}
              </g>
            </g>
          </g>
        </g>
      </g>
    </g>
    <g font-family="monospace" font-size="9" font-weight="bold" fill="${t.text}">
      ${nomEls}
      <g opacity="0">${discreteOpacity(boundaries, isSick, T)}${say("urp…")}</g>
      <g opacity="0">${discreteOpacity(boundaries, isPuking, T)}${say("BLEGH!")}</g>
      <g opacity="0">${discreteOpacity(boundaries, isTrudging, T)}${say("ugh…")}</g>
      <g opacity="0">${discreteOpacity(boundaries, isFlying, T)}<text x="18" y="-14">WHOA!</text></g>
    </g>
  </g>`;

  const font = `-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${total} contributions in the last year, collected and eaten like peas">
  <title>${total} contributions in the last year</title>
  <g fill="${t.empty}">${empties.join("")}</g>
  <g>${peaEls.join("")}</g>
  ${character}
  ${kicker}
  <text x="${PAD_LEFT}" y="${gridBottom + 21}" font-family="${font}" font-size="12" fill="${t.text}">${total.toLocaleString("en-US")} contributions in the last year · ${n} peas · ${batches.length} meals</text>
  <text x="${width - PAD_RIGHT}" y="${gridBottom + 21}" text-anchor="end" font-family="${font}" font-size="12" font-style="italic" fill="${t.muted}">om nom nom</text>
</svg>
`;
}

const data = demo ? demoCalendar() : await fetchCalendar();
const seed = `${login || "demo"}-${new Date().toISOString().slice(0, 10)}`;
await mkdir(outDir, { recursive: true });
await writeFile(`${outDir}/pea-fork.svg`, render(data, "light", seed));
await writeFile(`${outDir}/pea-fork-dark.svg`, render(data, "dark", seed));
console.log(`Wrote ${outDir}/pea-fork.svg and ${outDir}/pea-fork-dark.svg (${data.total} contributions)`);
