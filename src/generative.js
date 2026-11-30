import { EXPERIMENT_START } from "./config.js";
import { addDays, dayIndex, pad3 } from "./lib.js";

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(rand) {
  const p = new Uint8Array(512);
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) base[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const swap = base[i];
    base[i] = base[j];
    base[j] = swap;
  }
  for (let i = 0; i < 512; i += 1) p[i] = base[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (hash, x, y) => {
    switch (hash & 3) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      default: return -x - y;
    }
  };
  return (x, y) => {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = p[p[xi] + yi];
    const ab = p[p[xi] + yi + 1];
    const ba = p[p[xi + 1] + yi];
    const bb = p[p[xi + 1] + yi + 1];
    const x1 = grad(aa, xf, yf) * (1 - u) + grad(ba, xf - 1, yf) * u;
    const x2 = grad(ab, xf, yf - 1) * (1 - u) + grad(bb, xf - 1, yf - 1) * u;
    return (x1 * (1 - v) + x2 * v) * 0.5;
  };
}

function fbm(noise, x, y) {
  return noise(x, y) * 0.65 + noise(x * 2.1 + 4, y * 2.1) * 0.35;
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

export function portraitParams(input) {
  const hrv = Number(input.hrv ?? 90);
  const rhr = Number(input.rhr ?? 40);
  const tsb = Number(input.tsb ?? 0);
  const status = input.status || "OK";
  const hrvN = clamp((hrv - 72) / 36, 0, 1);
  const tension = status === "ALLERTA" ? 0.9 : status === "ATTENZIONE" ? 0.55 : 0.18;
  const turbulence = clamp(0.85 - hrvN * 0.62 + tension * 0.35 - clamp(tsb, -15, 20) / 80, 0.18, 1);
  const warmth = clamp(0.28 + (1 - hrvN) * 0.35 + tension * 0.4, 0.15, 1);
  return {
    seed: hashSeed(`${input.seed}|${hrv}|${rhr}|${tsb}|${status}`),
    turbulence,
    warmth,
    rhr,
    filaments: Math.round(120 + (1 - turbulence) * 60),
  };
}

let grainTile = null;
function grainPattern() {
  if (grainTile) return grainTile;
  const c = document.createElement("canvas");
  c.width = 140;
  c.height = 140;
  const g = c.getContext("2d");
  const img = g.createImageData(140, 140);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 80;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

function paintGround(ctx, w, h, warmth, rand) {
  const gx = w * (0.38 + rand() * 0.24);
  const gy = h * (0.32 + rand() * 0.22);
  const ground = ctx.createLinearGradient(0, 0, w, h);
  const cool = warmth < 0.45;
  ground.addColorStop(0, cool ? "#243038" : "#2a2428");
  ground.addColorStop(1, cool ? "#12181c" : "#1a1416");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(gx, gy, 8, gx, gy, w * 0.62);
  glow.addColorStop(0, `rgba(255, 206, 186, ${0.72 + warmth * 0.22})`);
  glow.addColorStop(0.22, `rgba(232, 150, 140, ${0.42 + warmth * 0.28})`);
  glow.addColorStop(0.48, `rgba(186, 164, 206, ${0.34})`);
  glow.addColorStop(1, "rgba(20, 24, 28, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const lilac = ctx.createRadialGradient(w * 0.78, h * 0.7, 10, w * 0.72, h * 0.68, w * 0.5);
  lilac.addColorStop(0, "rgba(206, 198, 220, 0.35)");
  lilac.addColorStop(1, "rgba(206, 198, 220, 0)");
  ctx.fillStyle = lilac;
  ctx.fillRect(0, 0, w, h);
}

function paintBlobs(ctx, w, h, rand, warmth) {
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const o = off.getContext("2d");
  o.filter = "blur(26px)";
  const palette = warmth > 0.6
    ? ["rgba(232, 150, 132, 0.55)", "rgba(214, 176, 196, 0.4)", "rgba(244, 220, 206, 0.5)"]
    : ["rgba(236, 214, 204, 0.5)", "rgba(190, 186, 210, 0.42)", "rgba(214, 220, 226, 0.4)"];
  for (let i = 0; i < 7; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const rx = w * (0.12 + rand() * 0.22);
    const ry = rx * (0.65 + rand() * 0.7);
    o.fillStyle = palette[i % palette.length];
    o.beginPath();
    o.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    o.fill();
  }
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(off, 0, 0);
  ctx.restore();
}

function paintFilaments(ctx, w, h, noise, rand, params) {
  const layer = document.createElement("canvas");
  layer.width = w;
  layer.height = h;
  const g = layer.getContext("2d");
  g.lineCap = "round";
  g.lineJoin = "round";
  const cells = Math.round(46 + (1 - params.turbulence) * 34);
  for (let i = 0; i < cells; i += 1) {
    const cx = rand() * w;
    const cy = rand() * h;
    const radius = (18 + rand() * 78) * (1.05 - params.turbulence * 0.28);
    g.beginPath();
    const segs = 32;
    for (let s = 0; s <= segs; s += 1) {
      const angle = (s / segs) * Math.PI * 2;
      const n = fbm(noise, Math.cos(angle) * 1.7 + i * 0.17, Math.sin(angle) * 1.7);
      const rr = radius * (0.78 + n * 0.28 * (0.6 + params.turbulence));
      const x = cx + Math.cos(angle) * rr;
      const y = cy + Math.sin(angle) * rr * (0.78 + rand() * 0.3);
      if (s === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    const tone = params.warmth > 0.55 ? "255, 206, 190" : "232, 224, 220";
    g.strokeStyle = `rgba(${tone}, ${0.28 + rand() * 0.4})`;
    g.lineWidth = 0.7 + rand() * 1.1;
    g.stroke();
  }
  const count = params.filaments + 80;
  for (let i = 0; i < count; i += 1) {
    let x = rand() * w;
    let y = rand() * h;
    g.beginPath();
    g.moveTo(x, y);
    const steps = 22 + Math.floor(rand() * 20);
    for (let s = 0; s < steps; s += 1) {
      const n = fbm(noise, x * 0.004, y * 0.004);
      const angle = n * Math.PI * (3 + params.turbulence * 2.2);
      const speed = 3.5 + rand() * (5 + params.turbulence * 4);
      x += Math.cos(angle) * speed;
      y += Math.sin(angle) * speed;
      g.lineTo(x, y);
    }
    const light = params.warmth > 0.55 ? "255, 220, 206" : "244, 236, 230";
    g.strokeStyle = `rgba(${light}, ${0.18 + rand() * 0.38})`;
    g.lineWidth = 0.35 + rand() * 0.9;
    g.stroke();
  }
  ctx.save();
  ctx.filter = "blur(0.8px)";
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

function paintGrain(ctx, w, h) {
  const tile = grainPattern();
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.globalCompositeOperation = "overlay";
  for (let y = 0; y < h; y += tile.height) {
    for (let x = 0; x < w; x += tile.width) ctx.drawImage(tile, x, y);
  }
  ctx.restore();
  const shade = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.2, w * 0.5, h * 0.5, w * 0.72);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}

export function drawPortrait(canvas, params) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const rand = mulberry32(params.seed);
  const noise = makeNoise(rand);
  paintGround(ctx, w, h, params.warmth, rand);
  paintBlobs(ctx, w, h, rand, params.warmth);
  paintFilaments(ctx, w, h, noise, rand, params);
  paintGrain(ctx, w, h);
}

function dayInputs(ctx) {
  const rows = [];
  for (let date = EXPERIMENT_START; date <= ctx.chartTo; date = addDays(date, 1)) {
    const daily = ctx.byDate.get(date);
    if (!daily) continue;
    const note = ctx.journal.find((entry) => entry.date === date);
    rows.push({
      date,
      n: dayIndex(date, EXPERIMENT_START),
      hrv: daily.hrv_ms,
      rhr: daily.resting_hr,
      tsb: daily.tsb,
      status: note?.status || daily.anomaly_status || "OK",
    });
  }
  return rows;
}

const cache = new Map();

export function renderSpecimens(ctx) {
  const out = new Map();
  for (const row of dayInputs(ctx)) {
    const key = `${row.date}|${row.hrv}|${row.rhr}|${row.tsb}|${row.status}`;
    if (!cache.has(key)) {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 800;
      drawPortrait(canvas, portraitParams({ ...row, seed: key }));
      cache.set(key, canvas.toDataURL("image/jpeg", 0.9));
    }
    out.set(row.date, { url: cache.get(key), n: row.n });
  }
  return out;
}

export function mountHero(host, ctx, outcome) {
  if (!host) return;
  const latest = ctx.byDate.get(ctx.chartTo);
  const note = ctx.journal.find((entry) => entry.date === ctx.chartTo);
  const params = portraitParams({
    seed: `hero|${ctx.chartTo}|${outcome?.lnDelta ?? 0}`,
    hrv: latest?.hrv_ms,
    rhr: latest?.resting_hr,
    tsb: latest?.tsb,
    status: note?.status || latest?.anomaly_status || "OK",
  });
  if (outcome?.lnDelta != null) {
    params.turbulence = clamp(params.turbulence - outcome.lnDelta * 1.4, 0.16, 1);
    params.warmth = clamp(params.warmth - outcome.lnDelta * 0.8, 0.12, 1);
  }
  const canvas = document.createElement("canvas");
  host.replaceChildren(canvas);
  const still = document.createElement("canvas");
  const fit = () => {
    const rect = host.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(320, Math.round(rect.width * ratio));
    const h = Math.max(240, Math.round(rect.height * ratio));
    if (still.width === w && still.height === h) return false;
    still.width = w;
    still.height = h;
    canvas.width = w;
    canvas.height = h;
    drawPortrait(still, params);
    return true;
  };
  fit();
  const view = canvas.getContext("2d");
  const rhr = params.rhr || 40;
  const period = 60000 / rhr;
  let frame = 0;
  const draw = (time) => {
    view.drawImage(still, 0, 0);
    const beat = (Math.sin((time / period) * Math.PI * 2) + 1) / 2;
    const w = canvas.width;
    const h = canvas.height;
    const glow = view.createRadialGradient(w * 0.48, h * 0.4, 10, w * 0.5, h * 0.42, w * 0.48);
    glow.addColorStop(0, `rgba(255, 220, 204, ${0.04 + beat * 0.14})`);
    glow.addColorStop(0.45, `rgba(214, 186, 206, ${beat * 0.05})`);
    glow.addColorStop(1, "rgba(255, 220, 204, 0)");
    view.fillStyle = glow;
    view.fillRect(0, 0, w, h);
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  draw(0);
  if (reduced) return;
  let visible = true;
  const io = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
  });
  io.observe(host);
  const loop = (time) => {
    frame = requestAnimationFrame(loop);
    if (visible) draw(time);
  };
  frame = requestAnimationFrame(loop);
  const onResize = () => {
    if (fit()) draw(performance.now());
  };
  window.addEventListener("resize", onResize);
}
