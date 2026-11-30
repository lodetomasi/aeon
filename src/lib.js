const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const MESI_B = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];

const SESSION = {
  easy: "facile",
  long: "lungo",
  intervals: "intervalli",
  tempo: "tempo",
  progression: "progressione",
  race: "gara",
  unlabelled: "non etichettata",
};

export const SOURCE_NAME = { garmin: "Garmin", oura: "Oura" };

export const EVENT_NAME = {
  "5k": "5 km",
  "10k": "10 km",
  half_marathon: "Mezza maratona",
  marathon: "Maratona",
};

export function parseISO(d) {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function diffDays(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}

export function addDays(d, n) {
  const dt = new Date(parseISO(d) + n * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function longDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MESI[m - 1]} ${y}`;
}

export function shortDate(iso) {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MESI_B[m - 1]}`;
}

const WEEKDAY = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];

export function weekdayShort(iso) {
  return WEEKDAY[new Date(parseISO(iso)).getUTCDay()];
}

export function romeToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function num(n, digits = 0) {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  return Number(n).toLocaleString("it-IT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function signed(n, digits = 0) {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const body = num(Math.abs(n), digits);
  if (n > 0) return `+${body}`;
  if (n < 0) return `−${body}`;
  return body;
}

export function pad3(n) {
  return String(Math.max(0, Math.trunc(n))).padStart(3, "0");
}

export function km(n) {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const r2 = Math.round(n * 100) / 100;
  if (Math.abs(r2 - Math.round(r2)) < 1e-9) return num(r2, 0);
  if (Math.abs(r2 * 10 - Math.round(r2 * 10)) < 1e-9) return num(r2, 1);
  return num(r2, 2);
}

export function pace(sec) {
  if (sec == null || !Number.isFinite(Number(sec))) return "—";
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function paceFromSpeed(ms) {
  return pace(1000 / ms);
}

export function clock(sec) {
  if (sec == null || !Number.isFinite(Number(sec))) return "—";
  const s = Math.abs(Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const body = h
    ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`
    : `${m}:${String(r).padStart(2, "0")}`;
  return sec < 0 ? `−${body}` : body;
}

export function hours(h) {
  if (h == null || !Number.isFinite(Number(h))) return "—";
  const total = Math.round(h * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return mm === 0 ? `${hh} h` : `${hh} h ${String(mm).padStart(2, "0")}`;
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function sessionLabel(t) {
  return SESSION[t] || t || "corsa";
}

export function dayIndex(date, start) {
  return diffDays(start, date) + 1;
}

function sampleStats(vals) {
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const v = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1);
  return { mean, sd: Math.sqrt(v) };
}

function bandAt(daily, index, key, sourceKey) {
  const day = daily[index];
  const src = day.source?.[sourceKey] ?? null;
  const start = addDays(day.date, -60);
  const end = addDays(day.date, -1);
  const prior = [];
  for (let i = 0; i < index; i++) {
    const d = daily[i];
    if (d.date < start) continue;
    if (d.date > end) break;
    if (d[key] == null) continue;
    prior.push(d);
  }
  const same = src ? prior.filter((d) => d.source?.[sourceKey] === src) : [];
  let used;
  let basis;
  if (same.length >= 14) {
    used = same;
    basis = "stessa fonte";
  } else {
    const mix = prior.filter((d) => SOURCE_NAME[d.source?.[sourceKey]]);
    if (mix.length >= 14) {
      used = mix;
      basis = "Garmin + Oura";
    } else {
      used = prior;
      basis = "tutte le fonti";
    }
  }
  if (used.length < 14) return null;
  const { mean, sd } = sampleStats(used.map((d) => d[key]));
  return {
    mean,
    sd,
    low: mean - sd,
    high: mean + sd,
    swcLow: mean - 0.5 * sd,
    n: used.length,
    basis,
  };
}

function meanWindow(daily, index, key, days, minN) {
  const start = addDays(daily[index].date, -(days - 1));
  const vals = [];
  for (let i = index; i >= 0; i--) {
    const d = daily[i];
    if (d.date < start) break;
    if (d[key] != null) vals.push(d[key]);
  }
  if (vals.length < minN) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function dropWhoop(day) {
  const source = day.source;
  if (!source || !Object.values(source).includes("whoop")) return day;
  const next = { ...day, source: { ...source } };
  for (const [key, src] of Object.entries(source)) {
    if (src !== "whoop") continue;
    if (key in next) next[key] = null;
    next.source[key] = null;
  }
  return next;
}

export function buildCtx(raw, today) {
  const daily = [...raw.daily].map(dropWhoop).sort((a, b) => (a.date < b.date ? -1 : 1));
  const runs = [...raw.runs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.run_id < b.run_id ? -1 : 1));
  const weekly = [...raw.weekly].sort((a, b) => (a.week_start < b.week_start ? -1 : 1));
  const journal = [...raw.journal].sort((a, b) => (a.date < b.date ? -1 : 1));
  const byDate = new Map(daily.map((d) => [d.date, d]));
  const hrvBand = new Map();
  const rhrBand = new Map();
  const hrvMean7 = new Map();
  for (let i = 0; i < daily.length; i++) {
    const hb = bandAt(daily, i, "ln_rmssd", "hrv_ms");
    if (hb) hrvBand.set(daily[i].date, hb);
    const rb = bandAt(daily, i, "resting_hr", "resting_hr");
    if (rb) rhrBand.set(daily[i].date, rb);
    const m = meanWindow(daily, i, "ln_rmssd", 7, 4);
    if (m != null) hrvMean7.set(daily[i].date, m);
  }
  return {
    daily,
    runs,
    weekly,
    journal,
    milestones: raw.milestones,
    meta: raw.meta,
    today,
    byDate,
    hrvBand,
    rhrBand,
    hrvMean7,
    chartTo: raw.meta.data_as_of || daily[daily.length - 1].date,
  };
}

export function hrvPlace(ln, band) {
  if (ln == null || !band) return "";
  if (ln < band.low) return "sotto la banda";
  if (ln < band.swcLow) return "sotto la SWC";
  if (ln > band.high) return "sopra la banda";
  return "in banda";
}

export function sourceSpans(daily, from, to, metric) {
  const spans = [];
  for (const d of daily) {
    if (d.date < from || d.date > to) continue;
    const s = d.source?.[metric];
    if (!s || s === "whoop" || !SOURCE_NAME[s]) continue;
    const last = spans[spans.length - 1];
    if (last && last.source === s) last.to = d.date;
    else spans.push({ source: s, from: d.date, to: d.date });
  }
  return spans;
}

export function spanText(spans) {
  return spans
    .map((s) => {
      const name = SOURCE_NAME[s.source] || s.source;
      if (s.from === s.to) return `${name} ${shortDate(s.from)}`;
      return `${name} ${shortDate(s.from)}–${shortDate(s.to)}`;
    })
    .join(", ");
}

export function easyPct(z) {
  if (!z) return null;
  const t = ["z1", "z2", "z3", "z4", "z5"].reduce((a, k) => a + (z[k] || 0), 0);
  if (!t) return null;
  return (((z.z1 || 0) + (z.z2 || 0)) / t) * 100;
}

export function sumZones(runs) {
  const z = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };
  let n = 0;
  for (const r of runs) {
    if (!r.zones_s) continue;
    n += 1;
    for (const k of Object.keys(z)) z[k] += r.zones_s[k] || 0;
  }
  const total = z.z1 + z.z2 + z.z3 + z.z4 + z.z5;
  if (!total) return null;
  return { ...z, n, total, easy: ((z.z1 + z.z2) / total) * 100 };
}

export function plannedKm(journal) {
  for (let i = journal.length - 1; i >= 0; i--) {
    const m = String(journal[i].decision).match(/(\d+(?:[.,]\d+)?)\s*km/i);
    if (m) return { km: Number.parseFloat(m[1].replace(",", ".")), date: journal[i].date };
  }
  return null;
}

export function parseFormula(formula) {
  const m = String(formula).match(/(-?\d+(?:\.\d+)?)\s*\+\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  return { intercept: Number(m[1]), slope: Number(m[2]) };
}

export function fixedMean(daily, endExclusive, key, days = 60) {
  const start = addDays(endExclusive, -days);
  const vals = daily.filter((d) => d.date >= start && d.date < endExclusive && d[key] != null).map((d) => d[key]);
  if (vals.length < 14) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function dayFacts(date, ctx) {
  const d = ctx.byDate.get(date);
  if (!d) return [];
  const facts = [];
  const band = ctx.hrvBand.get(date);
  const rhr = ctx.rhrBand.get(date);
  if (d.anomaly_status) {
    facts.push({
      label: "Rilevatore",
      value: d.anomaly_status,
      alert: d.anomaly_status === "ALLERTA",
      watch: d.anomaly_status === "ATTENZIONE",
    });
  }
  if (d.resting_hr != null) {
    facts.push({
      label: "FC a riposo",
      value: `${num(d.resting_hr, 0)} bpm`,
      alert: !!(rhr && d.resting_hr >= rhr.mean + 5),
    });
  }
  if (d.hrv_ms != null) facts.push({ label: "HRV", value: `${num(d.hrv_ms, 0)} ms` });
  if (d.ln_rmssd != null) {
    const place = hrvPlace(d.ln_rmssd, band);
    facts.push({
      label: "lnRMSSD",
      value: place ? `${num(d.ln_rmssd, 2)} · ${place}` : num(d.ln_rmssd, 2),
      alert: place === "sotto la banda",
      watch: place === "sotto la SWC",
    });
  }
  if (d.sleep_h != null || d.sleep_score != null) {
    const bits = [];
    if (d.sleep_h != null) bits.push(hours(d.sleep_h));
    if (d.sleep_score != null) bits.push(`punteggio ${num(d.sleep_score, 0)}`);
    facts.push({ label: "Sonno", value: bits.join(" · ") });
  }
  if (d.deep_h != null) facts.push({ label: "Profondo", value: hours(d.deep_h) });
  if (d.rem_h != null) facts.push({ label: "REM", value: hours(d.rem_h) });
  if (d.oura_readiness != null) facts.push({ label: "Readiness", value: num(d.oura_readiness, 0) });
  if (d.oura_temp_dev != null) {
    facts.push({
      label: "Temperatura",
      value: `${signed(d.oura_temp_dev, 2)} °C`,
      alert: d.oura_temp_dev >= 1,
      watch: d.oura_temp_dev >= 0.5 && d.oura_temp_dev < 1,
    });
  }
  const runs = ctx.runs.filter((r) => r.date === date);
  runs.forEach((r, i) => {
    facts.push({
      label: runs.length > 1 ? `Corsa ${i + 1}` : "Corsa",
      value: `${sessionLabel(r.session_type)} · ${km(r.distance_km)} km · ${pace(r.pace_s_per_km)}/km · FC ${num(r.avg_hr, 0)}/${num(r.max_hr, 0)}`,
      wide: true,
    });
    if (r.hr_vs_expected_bpm != null) {
      facts.push({
        label: "Scarto FC",
        value: `${signed(r.hr_vs_expected_bpm, 1)} bpm`,
        alert: r.hr_vs_expected_bpm >= 8,
        watch: r.hr_vs_expected_bpm >= 5 && r.hr_vs_expected_bpm < 8,
      });
    }
    if (r.decoupling_applies && r.decoupling_pct != null) {
      facts.push({
        label: "Disaccoppiamento",
        value: `${num(r.decoupling_pct, 1)}%`,
        alert: r.decoupling_pct >= 10,
        watch: r.decoupling_pct >= 5 && r.decoupling_pct < 10,
      });
    }
  });
  return facts;
}

function meanBetween(rows, a, b, key) {
  const vals = [];
  for (const row of rows) {
    if (row.date < a || row.date > b) continue;
    const value = row[key];
    if (value == null || !Number.isFinite(Number(value))) continue;
    vals.push(Number(value));
  }
  if (!vals.length) return null;
  return vals.reduce((sum, value) => sum + value, 0) / vals.length;
}

function outcomeTone(delta, worseWhen, band) {
  if (delta == null || !Number.isFinite(delta)) return "na";
  if (Math.abs(delta) < band) return "flat";
  const worse = worseWhen === "up" ? delta > 0 : delta < 0;
  return worse ? "bad" : "good";
}

/** Two primary outcomes, recomputed from the JSON on every load. */
export function buildOutcome(ctx, start) {
  const end = ctx.chartTo;
  const baseEnd = addDays(start, -1);
  const baseStart = addDays(start, -60);
  const weekStart = addDays(end, -6);
  const note = ctx.journal.length ? ctx.journal[ctx.journal.length - 1] : null;
  const morning = ctx.byDate.get(end);
  const status = note && note.date === end
    ? note.status
    : (morning?.anomaly_status || note?.status || "—");
  const ln7 = meanBetween(ctx.daily, weekStart, end, "ln_rmssd");
  const lnBase = meanBetween(ctx.daily, baseStart, baseEnd, "ln_rmssd");
  const lnDelta = diffOrNull(ln7, lnBase);
  const pace = meanBetween(ctx.runs, start, end, "hr_vs_expected_bpm");
  const paceWord = pace == null ? "non misurato" : Math.abs(pace) < 1 ? "in linea con l’atteso" : pace > 0 ? "sopra l’atteso" : "sotto l’atteso";
  const lnWord = lnDelta == null ? "non misurato" : Math.abs(lnDelta) < 0.05 ? "vicino alla baseline" : lnDelta < 0 ? "sotto la baseline" : "sopra la baseline";
  const sentence = [
    pace == null ? "Efficienza non misurata." : `Efficienza: FC al passo ${signed(pace, 1)} bpm, ${paceWord}.`,
    lnDelta == null ? "Recupero non misurato." : `Recupero: lnRMSSD a 7 giorni ${num(ln7, 2)}, ${signed(lnDelta, 2)} rispetto alla baseline, ${lnWord}.`,
  ].join(" ");
  return {
    status,
    sentence,
    pace,
    paceWord,
    ln7,
    lnDelta,
    lnWord,
    lnSeries: ctx.daily.filter((row) => row.date >= "2026-11-01" && row.date <= end).map((row) => row.ln_rmssd),
    paceSeries: ctx.runs.filter((row) => row.date >= start && row.date <= end && row.hr_vs_expected_bpm != null).map((row) => row.hr_vs_expected_bpm),
  };
}

function diffOrNull(now, base) {
  if (now == null || base == null) return null;
  return now - base;
}

export function classifyPrescription(consiglio) {
  if (!consiglio) return null;
  const cosa = (consiglio.cosa || "").toLowerCase();
  if (cosa.includes("nessuna corsa") || cosa.includes("riposo")) return "riposo";
  if (cosa.includes("forza")) return "forza";
  if (cosa.includes("facile") || cosa.includes("intensit")) return "facile";
  if (cosa.includes("qualit") || cosa.includes("intervall")) return "qualita";
  const text = `${cosa} ${consiglio.target || ""}`.toLowerCase();
  if (text.includes("forza")) return "forza";
  if (text.includes("riposo") || text.includes("nessuna corsa")) return "riposo";
  if (text.includes("facile")) return "facile";
  return null;
}

export function classifyExecution(daily, runs) {
  if (!runs.length && (daily?.training_load == null || daily.training_load === 0)) return "riposo";
  if (!runs.length) return "non verificabile";
  const hard = runs.some((run) => {
    const zones = run.zones_s;
    const high = zones ? (zones.z4 || 0) + (zones.z5 || 0) : 0;
    return run.session_type === "intervals" || run.session_type === "tempo" || high > 60;
  });
  return hard ? "qualita" : "facile";
}

const PRESCRIPTION_LABEL = {
  riposo: "riposo",
  facile: "facile",
  qualita: "qualità",
  forza: "forza",
  "non verificabile": "non verificabile",
};

export function prescriptionLabel(key) {
  return PRESCRIPTION_LABEL[key] || "n.d.";
}

export function adherenceReport(ctx) {
  const checks = [];
  for (const entry of ctx.journal) {
    const consiglio = entry.consiglio;
    if (!consiglio?.per) continue;
    const day = ctx.byDate.get(consiglio.per);
    if (!day) continue;
    const runs = ctx.runs.filter((run) => run.date === consiglio.per);
    const prescribed = classifyPrescription(consiglio);
    const executed = classifyExecution(day, runs);
    let verdict = "non verificabile";
    if (prescribed === "forza") verdict = "non verificabile";
    else if (prescribed && executed && executed !== "non verificabile" && prescribed === executed) verdict = "aderente";
    else if (prescribed && executed && executed !== "non verificabile") verdict = "non aderente";
    checks.push({ date: consiglio.per, from: entry.date, prescribed, executed, verdict });
  }
  const scored = checks.filter((item) => item.verdict === "aderente" || item.verdict === "non aderente");
  return {
    checks,
    scored,
    hits: scored.filter((item) => item.verdict === "aderente").length,
  };
}

export function studyFindings(ctx, start, outcome, adherence) {
  const findings = [];
  const interval = ctx.runs.find((run) => run.date >= start && run.session_type === "intervals");
  if (interval) {
    const next = ctx.runs.find((run) => run.date > interval.date && run.hr_vs_expected_bpm != null);
    if (next) {
      const dec = next.decoupling_applies && next.decoupling_pct != null ? ` Disaccoppiamento ${num(next.decoupling_pct, 1)}%.` : "";
      findings.push({
        confidence: "bassa",
        text: `Dopo la seduta intervallata del ${shortDate(interval.date)}, la FC al passo del ${shortDate(next.date)} è ${signed(next.hr_vs_expected_bpm, 1)} bpm.${dec} n = 1.`,
      });
    }
  }
  const below = ctx.daily.filter((day) => {
    if (day.date < start || day.date > ctx.chartTo || day.ln_rmssd == null) return false;
    const band = ctx.hrvBand.get(day.date);
    return band && day.ln_rmssd < band.low;
  });
  if (below.length) {
    const first = below[0];
    const back = ctx.daily.find((day) => {
      if (day.date <= first.date || day.ln_rmssd == null) return false;
      const band = ctx.hrvBand.get(day.date);
      return band && day.ln_rmssd >= band.low && day.ln_rmssd <= band.high;
    });
    findings.push({
      confidence: "bassa",
      text: back
        ? `Il ${shortDate(first.date)} lnRMSSD è ${num(first.ln_rmssd, 2)}, sotto la banda a 60 giorni. Il ${shortDate(back.date)} è ${num(back.ln_rmssd, 2)}, dentro la banda. n = 1.`
        : `Il ${shortDate(first.date)} lnRMSSD è ${num(first.ln_rmssd, 2)}, sotto la banda a 60 giorni. Nessun rientro successivo nel dataset. n = 1.`,
    });
  }
  if (adherence.scored.length) {
    findings.push({
      confidence: "bassa",
      text: `Prescrizioni con un giorno successivo nel dataset e un’esecuzione verificabile: ${adherence.hits} su ${adherence.scored.length}. In raccolta.`,
    });
  } else {
    findings.push({
      confidence: "bassa",
      text: "Aderenza alle prescrizioni: in raccolta. Manca un giorno successivo verificabile.",
    });
  }
  if (outcome.lnDelta != null) {
    findings.push({
      confidence: "bassa",
      text: `lnRMSSD a 7 giorni è ${num(outcome.ln7, 2)}, ${signed(outcome.lnDelta, 2)} rispetto alla media dei 60 giorni prima del 27 novembre. ${outcome.lnWord}. La finestra di intervento è di ${diffDays(start, ctx.chartTo) + 1} giorni.`,
    });
  }
  return findings;
}

export function afterView(date, ctx) {
  const dates = [1, 2].map((n) => addDays(date, n)).filter((d) => ctx.byDate.has(d));
  if (!dates.length) return { empty: true, chains: [], lines: [] };
  const seq = [date, ...dates];
  const hrvSegs = [];
  const rhrSegs = [];
  seq.forEach((d, i) => {
    const day = ctx.byDate.get(d);
    if (i) {
      hrvSegs.push({ text: " → " });
      rhrSegs.push({ text: " → " });
    }
    const place = hrvPlace(day.ln_rmssd, ctx.hrvBand.get(d));
    hrvSegs.push({ text: day.hrv_ms == null ? "—" : num(day.hrv_ms, 0), alert: place === "sotto la banda" });
    const rb = ctx.rhrBand.get(d);
    rhrSegs.push({
      text: day.resting_hr == null ? "—" : num(day.resting_hr, 0),
      alert: !!(rb && day.resting_hr != null && day.resting_hr >= rb.mean + 5),
    });
  });
  const lines = dates.map((d) => {
    const day = ctx.byDate.get(d);
    const runs = ctx.runs.filter((r) => r.date === d);
    const parts = [];
    if (!runs.length) parts.push("nessuna corsa");
    for (const r of runs) {
      const bits = [`${sessionLabel(r.session_type)} ${km(r.distance_km)} km`, `${pace(r.pace_s_per_km)}/km`];
      if (r.hr_vs_expected_bpm != null) bits.push(`scarto ${signed(r.hr_vs_expected_bpm, 1)} bpm`);
      if (r.decoupling_applies && r.decoupling_pct != null) bits.push(`disacc. ${num(r.decoupling_pct, 1)}%`);
      parts.push(bits.join(" · "));
    }
    if (day.oura_readiness != null) parts.push(`readiness ${num(day.oura_readiness, 0)}`);
    if (day.anomaly_status) parts.push(`mattina ${day.anomaly_status}`);
    const place = hrvPlace(day.ln_rmssd, ctx.hrvBand.get(d));
    if (place && place !== "in banda") parts.push(`HRV ${place}`);
    return { date: d, text: parts.join(" · ") };
  });
  return {
    empty: false,
    chains: [
      { label: "HRV", unit: "ms", segs: hrvSegs },
      { label: "FC a riposo", unit: "bpm", segs: rhrSegs },
    ],
    lines,
  };
}
