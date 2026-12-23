// The three circuits of Dune Drift Grand Prix, and the geometry every other
// file shares: a closed Catmull-Rom centreline sampled into points with a
// tangent, a normal and a curvature at each one, plus the item crates, boost
// pads, the dirt shortcut and the seeded scenery that dress each track.

export const TRACK_WIDTH = 196;
export const SAMPLES = 720;

export const TRACKS = [
  {
    id: 'oasis',
    name: 'Palm Oasis Circuit',
    tagline: 'Fast sweepers, a lake hairpin, and a dirt cut through the palms.',
    laps: 3,
    palette: {
      ground: '#e8cf9a', groundAlt: '#dfc084', infield: '#7fb069', infieldAlt: '#74a55e',
      asphalt: '#4a4e5a', asphaltAlt: '#434753', curbA: '#f4f1e6', curbB: '#d64541',
      line: '#f7f3df', dirt: '#b98a56', water: '#3fa7c4', sky: '#bfe6f2',
      decor: 'palm', accent: '#ffb703',
    },
    // Control points of the centreline, clockwise from the start straight.
    points: [
      [700, 1180], [1150, 1210], [1600, 1160], [1960, 980], [2100, 700],
      [1960, 470], [1620, 420], [1380, 560], [1180, 430], [900, 330],
      [560, 380], [380, 620], [430, 900], [540, 1080],
    ],
    crates: [0.16, 0.40, 0.63, 0.86],
    pads: [0.30, 0.55, 0.78],
    // A dirt shortcut chord across the infield hairpin (fractions of the lap).
    startFrac: 0.06,
    shortcut: { from: 0.40, to: 0.60, bend: 130 },
  },
  {
    id: 'canyon',
    name: 'Canyon Switchbacks',
    tagline: 'Tight S-bends between red rocks. Drift early or visit the scenery.',
    laps: 3,
    palette: {
      ground: '#d99a63', groundAlt: '#cf8c55', infield: '#c47b4a', infieldAlt: '#b96f40',
      asphalt: '#514a4e', asphaltAlt: '#4a4347', curbA: '#f7ead9', curbB: '#b23a2e',
      line: '#ffe9c9', dirt: '#a9743f', water: '#7fb069', sky: '#f6c177',
      decor: 'rock', accent: '#ff7b54',
    },
    points: [
      [650, 1150], [1050, 1240], [1500, 1180], [1850, 1300], [2150, 1080],
      [2050, 760], [1700, 820], [1450, 640], [1650, 420], [1300, 300],
      [950, 430], [700, 300], [420, 480], [520, 800], [420, 1020],
    ],
    crates: [0.14, 0.38, 0.60, 0.84],
    pads: [0.26, 0.50, 0.74, 0.93],
    startFrac: 0.05,
    shortcut: { from: 0.47, to: 0.65, bend: -120 },
  },
  {
    id: 'harbor',
    name: 'Neon Harbor Nights',
    tagline: 'A floodlit dockside loop: cranes, containers and a glowing cut.',
    laps: 3,
    palette: {
      ground: '#232946', groundAlt: '#1f2440', infield: '#2c3358', infieldAlt: '#272e4f',
      asphalt: '#33384d', asphaltAlt: '#2e3347', curbA: '#eef2ff', curbB: '#19c2d8',
      line: '#cfe9ff', dirt: '#3d4468', water: '#123a5e', sky: '#0d1026',
      decor: 'lamp', accent: '#ff4ecd',
    },
    points: [
      [700, 1200], [1200, 1260], [1700, 1180], [2050, 950], [1980, 620],
      [1650, 500], [1350, 650], [1100, 470], [820, 330], [500, 430],
      [350, 720], [470, 1000],
    ],
    crates: [0.15, 0.39, 0.62, 0.85],
    pads: [0.28, 0.52, 0.76],
    startFrac: 0.06,
    shortcut: { from: 0.40, to: 0.60, bend: 110 },
  },
];

/** Deterministic little PRNG so scenery and shot scenes are stable per seed. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed centreline; each point gains tangent, normal, curvature. */
export function buildTrack(def) {
  // Control points are authored on a small sketch grid, then scaled up so a
  // lap takes a satisfying twenty-odd seconds at racing speed.
  const SCALE = 2.15;
  const pts = def.points.map(([x, y]) => [x * SCALE, y * SCALE]);
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const u = (i / SAMPLES) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const [x, y] = catmullRom(
      pts[(seg - 1 + n) % n], pts[seg], pts[(seg + 1) % n], pts[(seg + 2) % n], t,
    );
    raw.push({ x, y });
  }
  // Rotate the loop so index 0 sits on a straight: the grid forms up behind
  // the line without folding around a bend.
  const startAt = Math.round((def.startFrac || 0) * SAMPLES);
  const rotated = raw.slice(startAt).concat(raw.slice(0, startAt));
  raw.length = 0;
  raw.push(...rotated);
  let length = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % SAMPLES];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const points = raw.map((p, i) => {
    const prev = raw[(i - 1 + SAMPLES) % SAMPLES];
    const next = raw[(i + 1) % SAMPLES];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    return { x: p.x, y: p.y, tx, ty, nx: -ty, ny: tx, curve: 0 };
  });
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = points[(i - 14 + SAMPLES) % SAMPLES];
    const b = points[(i + 14) % SAMPLES];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    points[i].curve = Math.atan2(cross, dot); // signed heading change ahead
  }
  const at = (frac, lane = 0) => {
    const idx = ((Math.round(frac * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
    const p = points[idx];
    return { x: p.x + p.nx * lane, y: p.y + p.ny * lane, idx, angle: Math.atan2(p.ty, p.tx) };
  };
  const crates = [];
  for (const frac of def.crates) {
    for (const lane of [-56, 0, 56]) crates.push({ ...at(frac, lane), lane, taken: 0 });
  }
  const pads = def.pads.map((frac, i) => ({ ...at(frac, i % 2 ? 34 : -34), id: i }));
  // The shortcut: a quadratic chord between two centreline points.
  const s0 = at(def.shortcut.from);
  const s1 = at(def.shortcut.to);
  const mid = {
    x: (s0.x + s1.x) / 2 + (s1.y - s0.y) * 0.001 * def.shortcut.bend,
    y: (s0.y + s1.y) / 2 - (s1.x - s0.x) * 0.001 * def.shortcut.bend,
  };
  const shortcutPts = [];
  for (let i = 0; i <= 40; i += 1) {
    const t = i / 40;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    shortcutPts.push({ x: a * s0.x + b * mid.x + c * s1.x, y: a * s0.y + b * mid.y + c * s1.y });
  }
  // A boost pad halfway along the dirt cut rewards committing to it.
  const midPt = shortcutPts[20];
  const nextPt = shortcutPts[24];
  pads.push({ x: midPt.x, y: midPt.y, idx: s0.idx, angle: Math.atan2(nextPt.y - midPt.y, nextPt.x - midPt.x), id: pads.length });
  return {
    def, points, length, crates, pads, at,
    shortcut: { pts: shortcutPts, fromIdx: s0.idx, toIdx: s1.idx },
    decor: scatterDecor(def, points),
    bounds: boundsOf(points),
  };
}

function boundsOf(points) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  return { minX: minX - 420, minY: minY - 420, maxX: maxX + 420, maxY: maxY + 420 };
}

/** Distance from (x,y) to the nearest sampled centreline point in a window. */
export function nearestOnTrack(track, x, y, aroundIdx, back = 34, ahead = 96) {
  let best = null;
  let bestD = Infinity;
  for (let off = -back; off <= ahead; off += 1) {
    const idx = ((aroundIdx + off) % SAMPLES + SAMPLES) % SAMPLES;
    const p = track.points[idx];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = idx; }
  }
  const p = track.points[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { idx: best, dist: Math.sqrt(bestD), lateral, point: p };
}

/** Distance to the dirt shortcut polyline. */
export function distToShortcut(track, x, y) {
  let best = Infinity;
  for (const p of track.shortcut.pts) {
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** Seeded palms / rocks / lamps kept clear of the racing surface. */
function scatterDecor(def, points) {
  const rand = mulberry32(def.id.length * 7919 + def.points.length * 104729);
  const decor = [];
  let guard = 0;
  while (decor.length < 300 && guard < 9000) {
    guard += 1;
    const x = 60 + rand() * 5100;
    const y = 40 + rand() * 3250;
    let clear = true;
    for (let i = 0; i < SAMPLES; i += 6) {
      const p = points[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 190 ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    decor.push({
      x, y, kind: def.palette.decor, scale: 0.75 + rand() * 0.7,
      rot: rand() * Math.PI * 2, tone: rand(),
    });
  }
  // Tire stacks hug the outside of the sharpest bends.
  for (let i = 0; i < SAMPLES; i += 9) {
    const p = points[i];
    if (Math.abs(p.curve) > 0.62) {
      const side = p.curve > 0 ? -1 : 1;
      decor.push({
        x: p.x + p.nx * side * (TRACK_WIDTH / 2 + 34),
        y: p.y + p.ny * side * (TRACK_WIDTH / 2 + 34),
        kind: 'tires', scale: 1, rot: Math.atan2(p.ty, p.tx), tone: (i % 18) / 18,
      });
    }
  }
  return decor;
}
