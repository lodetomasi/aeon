import { addDays, diffDays } from "./lib.js";

const NS = "http://www.w3.org/2000/svg";
const jobs = [];

function el(name, attrs) {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    n.setAttribute(k, String(v));
  }
  return n;
}

function paint(value, fallback) {
  if (value == null || value === "") return fallback;
  const match = String(value).match(/^var\((--[a-z0-9-]+)\)$/i);
  if (match) return cssVar(match[1]) || fallback;
  return value;
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function theme() {
  return {
    ink: cssVar("--ink"),
    ink2: cssVar("--ink-2"),
    line: cssVar("--line"),
    paper: cssVar("--paper"),
    coral: cssVar("--coral"),
    mute: cssVar("--mute"),
    wash: cssVar("--wash"),
    band: cssVar("--band"),
    mono: cssVar("--mono"),
  };
}

function niceStep(rough) {
  if (!Number.isFinite(rough) || rough <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(rough));
  const e = rough / p;
  const f = e <= 1 ? 1 : e <= 2 ? 2 : e <= 2.5 ? 2.5 : e <= 5 ? 5 : 10;
  return f * p;
}

function niceTicks(min, max, count = 4) {
  const step = niceStep((max - min) / Math.max(1, count - 1));
  const start = Math.ceil((min - step * 1e-6) / step) * step;
  const ticks = [];
  for (let v = start; v <= max + step * 0.01 && ticks.length < 8; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
  }
  return ticks;
}

function svgRoot(host, width, height, label) {
  host.replaceChildren();
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, role: "img" });
  svg.setAttribute("aria-label", label || "");
  host.append(svg);
  return svg;
}

function text(x, y, value, fill, extra = {}) {
  const t = el("text", {
    x,
    y,
    fill,
    "font-family": cssVar("--mono"),
    "font-size": 10,
    ...extra,
  });
  t.textContent = value;
  return t;
}

export function resetCharts() {
  jobs.length = 0;
}

export function schedule(id, draw) {
  jobs.push({ id, draw });
}

export function redrawCharts() {
  for (const job of jobs) {
    const node = document.getElementById(job.id);
    if (node && node.clientWidth > 40) job.draw(node);
  }
}

export function bindCharts() {
  for (const job of jobs) {
    const node = document.getElementById(job.id);
    if (!node || node.dataset.chartBound) continue;
    node.dataset.chartBound = "1";
    let last = -1;
    const ro = new ResizeObserver(() => {
      const w = node.clientWidth;
      if (Math.abs(w - last) < 1) return;
      last = w;
      job.draw(node);
    });
    ro.observe(node);
  }
  redrawCharts();
  document.fonts?.ready.then(redrawCharts);
}

function xLabels(from, to, extra, width) {
  const set = new Set([from, to, ...(extra || [])]);
  if (width >= 700) set.add(addDays(from, Math.round(diffDays(from, to) / 2)));
  return [...set].filter((d) => d >= from && d <= to).sort();
}

export function lineChart(host, opts) {
  const t = theme();
  const width = host.clientWidth;
  const height = host.clientHeight || 240;
  const pad = { l: 52, r: opts.rules?.some((r) => r.label) ? 8 : 12, t: 18, b: 28 };
  const innerW = Math.max(10, width - pad.l - pad.r);
  const innerH = Math.max(10, height - pad.t - pad.b);
  const span = Math.max(1, diffDays(opts.from, opts.to));
  const xOf = (date) => pad.l + (diffDays(opts.from, date) / span) * innerW;

  const ys = [];
  const take = (date, y) => {
    if (date >= opts.from && date <= opts.to && y != null && Number.isFinite(y)) ys.push(y);
  };
  for (const s of opts.series) for (const p of s.points) take(p.date, p.y);
  if (opts.band) for (const b of opts.band) {
    take(b.date, b.low);
    take(b.date, b.high);
  }
  for (const r of opts.rules || []) ys.push(r.y);
  if (opts.yBand) ys.push(opts.yBand.low, opts.yBand.high);
  for (const d of opts.dots || []) take(d.date, d.y);

  let yMin = opts.yMin;
  let yMax = opts.yMax;
  const dataMin = ys.length ? Math.min(...ys) : 0;
  const dataMax = ys.length ? Math.max(...ys) : 1;
  const slack = (dataMax - dataMin) * 0.14 || 1;
  if (yMin == null) yMin = dataMin - slack;
  if (yMax == null) yMax = dataMax + slack;
  if (opts.includeZero) {
    yMin = Math.min(yMin, 0);
    yMax = Math.max(yMax, 0);
  }
  if (!(yMax > yMin)) {
    yMin -= 1;
    yMax += 1;
  }
  const yOf = (v) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * innerH;
  const svg = svgRoot(host, width, height, opts.aria);

  if (opts.baselineUntil && opts.baselineUntil > opts.from) {
    const end = opts.baselineUntil < opts.to ? opts.baselineUntil : opts.to;
    svg.append(el("rect", {
      x: pad.l,
      y: pad.t,
      width: Math.max(0, xOf(end) - pad.l),
      height: innerH,
      fill: t.wash,
    }));
  }
  if (opts.yBand) {
    const y1 = yOf(opts.yBand.high);
    const y2 = yOf(opts.yBand.low);
    svg.append(el("rect", {
      x: pad.l,
      y: Math.min(y1, y2),
      width: innerW,
      height: Math.abs(y2 - y1),
      fill: t.band,
    }));
  }
  if (opts.band?.length) {
    const pts = opts.band.filter((b) => b.date >= opts.from && b.date <= opts.to && b.low != null && b.high != null);
    if (pts.length > 1) {
      const up = pts.map((b) => `${xOf(b.date).toFixed(1)},${yOf(b.high).toFixed(1)}`);
      const dn = [...pts].reverse().map((b) => `${xOf(b.date).toFixed(1)},${yOf(b.low).toFixed(1)}`);
      svg.append(el("polygon", { points: [...up, ...dn].join(" "), fill: t.band }));
    }
  }

  const ticks = (opts.yTicks || niceTicks(yMin, yMax, 4)).filter((v) => v >= yMin - 1e-6 && v <= yMax + 1e-6);
  for (const tick of ticks) {
    const y = yOf(tick);
    svg.append(el("line", { x1: pad.l, x2: pad.l + innerW, y1: y, y2: y, stroke: t.line, "stroke-width": 1 }));
    svg.append(text(pad.l - 8, y + 3, opts.yFormat(tick), t.ink2, { "text-anchor": "end" }));
  }

  for (const rule of opts.rules || []) {
    const y = yOf(rule.y);
    svg.append(el("line", {
      x1: pad.l,
      x2: pad.l + innerW,
      y1: y,
      y2: y,
      stroke: rule.coral ? t.coral : t.ink,
      "stroke-width": 1,
      "stroke-dasharray": rule.solid ? null : "2 3",
    }));
    if (rule.label) {
      svg.append(text(pad.l + innerW, y - 5, rule.label, rule.coral ? t.coral : t.ink2, { "text-anchor": "end" }));
    }
  }

  for (const s of opts.series) {
    const pts = s.points.filter((p) => p.date >= opts.from && p.date <= opts.to);
    let current = null;
    const flush = (series) => {
      if (!current) return;
      if (current.pts.length >= 2) {
        svg.append(el("path", {
          d: current.pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(""),
          fill: "none",
          stroke: current.color,
          "stroke-width": series.width || 1.4,
          "stroke-linejoin": "round",
          "stroke-linecap": "round",
          "stroke-dasharray": series.dash || null,
        }));
      }
      current = null;
    };
    for (const p of pts) {
      if (p.y == null || !Number.isFinite(p.y)) {
        flush(s);
        continue;
      }
      let color = paint(s.color, t.ink);
      if (s.inkFrom && p.date < s.inkFrom) color = paint(s.mute, t.mute);
      if (s.alert?.(p.y, p.date)) color = t.coral;
      const xy = [xOf(p.date), yOf(p.y)];
      if (!current || current.color !== color) {
        const prev = current?.pts.at(-1);
        flush(s);
        current = { color, pts: prev ? [prev, xy] : [xy] };
      } else current.pts.push(xy);
    }
    flush(s);
    if (s.markers) {
      for (const p of pts) {
        if (p.y == null) continue;
        let color = paint(s.color, t.ink);
        if (s.inkFrom && p.date < s.inkFrom) color = paint(s.mute, t.mute);
        if (s.alert?.(p.y, p.date)) color = t.coral;
        svg.append(el("circle", { cx: xOf(p.date), cy: yOf(p.y), r: 2.2, fill: color }));
      }
    }
  }

  for (const d of opts.dots || []) {
    if (d.date < opts.from || d.date > opts.to || d.y == null) continue;
    svg.append(el("circle", {
      cx: xOf(d.date),
      cy: yOf(d.y),
      r: d.r || 3.3,
      fill: paint(d.fill, t.paper),
      stroke: paint(d.stroke, t.coral),
      "stroke-width": 1.35,
    }));
  }

  for (const v of opts.vMarks || []) {
    if (v.date < opts.from || v.date > opts.to) continue;
    const x = xOf(v.date);
    svg.append(el("line", { x1: x, x2: x, y1: pad.t, y2: pad.t + innerH, stroke: t.ink, "stroke-width": 1 }));
    svg.append(text(x + 5, pad.t + 11, v.label, t.ink));
  }

  const ranked = xLabels(opts.from, opts.to, opts.xExtra, width).map((date) => {
    const anchor = date === opts.from ? "start" : date === opts.to ? "end" : "middle";
    const x = date === opts.from ? pad.l : date === opts.to ? pad.l + innerW : xOf(date);
    const priority = date === opts.from || date === opts.to ? 3 : (opts.xExtra || []).includes(date) ? 2 : 1;
    return { date, x, anchor, priority };
  });
  ranked.sort((a, b) => b.priority - a.priority || a.x - b.x);
  const kept = [];
  for (const item of ranked) {
    if (kept.every((other) => Math.abs(other.x - item.x) >= 56)) kept.push(item);
  }
  kept.sort((a, b) => a.x - b.x);
  for (const item of kept) {
    svg.append(text(item.x, height - 8, opts.xFormat(item.date), t.ink2, { "text-anchor": item.anchor }));
  }

  const primary = (opts.series || []).find((series) => series.points?.some((point) => point.y != null));
  const last = primary?.points?.slice().reverse().find((point) => point.y != null && point.date >= opts.from && point.date <= opts.to);
  if (last) {
    const x = xOf(last.date);
    const y = yOf(last.y);
    for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [2.1, 2.1], [-2.1, -2.1]]) {
      svg.append(el("circle", { cx: x + dx, cy: y + dy, r: 1.05, fill: "#c4523a" }));
    }
  }
}

export function barChart(host, opts) {
  const t = theme();
  const width = host.clientWidth;
  const height = host.clientHeight || 240;
  const pad = { l: 44, r: 8, t: 18, b: 32 };
  const innerW = Math.max(10, width - pad.l - pad.r);
  const innerH = Math.max(10, height - pad.t - pad.b);
  const values = opts.bars.map((b) => b.value);
  const guides = (opts.lines || []).map((l) => l.y);
  const yMax = opts.yMax ?? Math.max(1, ...values, ...guides, 1) * 1.12;
  const yOf = (v) => pad.t + (1 - v / yMax) * innerH;
  const base = yOf(0);
  const svg = svgRoot(host, width, height, opts.aria);
  for (const tick of niceTicks(0, yMax, 4).filter((v) => v >= 0 && v <= yMax)) {
    const y = yOf(tick);
    svg.append(el("line", { x1: pad.l, x2: pad.l + innerW, y1: y, y2: y, stroke: t.line, "stroke-width": 1 }));
    svg.append(text(pad.l - 8, y + 3, opts.yFormat(tick), t.ink2, { "text-anchor": "end" }));
  }
  svg.append(el("line", { x1: pad.l, x2: pad.l + innerW, y1: base, y2: base, stroke: t.ink, "stroke-width": 1 }));
  for (const line of opts.lines || []) {
    const y = yOf(line.y);
    svg.append(el("line", {
      x1: pad.l,
      x2: pad.l + innerW,
      y1: y,
      y2: y,
      stroke: line.coral ? t.coral : t.ink,
      "stroke-width": 1,
      "stroke-dasharray": "2 3",
    }));
    svg.append(text(pad.l + innerW, y - 5, line.label, line.coral ? t.coral : t.ink2, { "text-anchor": "end" }));
  }
  const slot = innerW / Math.max(1, opts.bars.length);
  const bw = Math.min(36, slot * 0.46);
  opts.bars.forEach((b, i) => {
    const cx = pad.l + slot * i + slot / 2;
    const y = yOf(Math.max(0, b.value));
    const fill = b.alert ? t.coral : b.muted ? t.mute : t.ink;
    if (b.value > 0) {
      svg.append(el("rect", { x: cx - bw / 2, y, width: bw, height: Math.max(1, base - y), fill }));
    }
    svg.append(text(cx, Math.max(12, y - 6), b.valueLabel, b.alert ? t.coral : t.ink, { "text-anchor": "middle" }));
    svg.append(text(cx, height - 10, b.label, t.ink2, { "text-anchor": "middle" }));
  });
}

export function stackChart(host, opts) {
  const t = theme();
  const width = host.clientWidth;
  const height = host.clientHeight || 240;
  const pad = { l: 44, r: 8, t: 16, b: 44 };
  const innerW = Math.max(10, width - pad.l - pad.r);
  const innerH = Math.max(10, height - pad.t - pad.b);
  const yOf = (v) => pad.t + (1 - v / 100) * innerH;
  const svg = svgRoot(host, width, height, opts.aria);
  for (const tick of [0, 50, 100]) {
    const y = yOf(tick);
    svg.append(el("line", { x1: pad.l, x2: pad.l + innerW, y1: y, y2: y, stroke: tick === 0 ? t.ink : t.line, "stroke-width": 1 }));
    svg.append(text(pad.l - 8, y + 3, String(tick), t.ink2, { "text-anchor": "end" }));
  }
  const y80 = yOf(80);
  svg.append(el("line", {
    x1: pad.l, x2: pad.l + innerW, y1: y80, y2: y80,
    stroke: t.coral, "stroke-width": 1, "stroke-dasharray": "2 3",
  }));
  svg.append(text(pad.l + innerW, y80 - 5, "80", t.coral, { "text-anchor": "end" }));
  const slot = innerW / Math.max(1, opts.bars.length);
  const bw = Math.min(42, slot * 0.5);
  opts.bars.forEach((b, i) => {
    const cx = pad.l + slot * i + slot / 2;
    const total = b.segments.reduce((a, s) => a + s.value, 0);
    if (total > 0) {
      let acc = 0;
      for (const seg of b.segments) {
        const hPct = (seg.value / total) * 100;
        const y = yOf(acc + hPct);
        const h = yOf(acc) - y;
        svg.append(el("rect", { x: cx - bw / 2, y, width: bw, height: Math.max(0, h), fill: seg.color }));
        acc += hPct;
      }
    }
    svg.append(text(cx, height - 24, b.label, t.ink2, { "text-anchor": "middle" }));
    svg.append(text(cx, height - 10, b.sub, b.subAlert ? t.coral : t.ink, { "text-anchor": "middle" }));
  });
}
