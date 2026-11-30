import {
  ATHLETE_CITY,
  ATHLETE_NAME,
  CHART_FROM,
  EXPERIMENT_START,
  SITE_NAME,
  RESEARCH_QUESTION,
} from "./config.js";
import { barChart, lineChart, redrawCharts, resetCharts, schedule, stackChart, cssVar } from "./charts.js";
import {
  EVENT_NAME,
  afterView,
  addDays,
  clock,
  dayFacts,
  buildOutcome,
  adherenceReport,
  classifyExecution,
  classifyPrescription,
  dayIndex,
  diffDays,
  easyPct,
  esc,
  fixedMean,
  hours,
  hrvPlace,
  km,
  longDate,
  num,
  pace,
  paceFromSpeed,
  pad3,
  parseFormula,
  plannedKm,
  prescriptionLabel,
  sessionLabel,
  shortDate,
  studyFindings,
  signed,
  sourceSpans,
  spanText,
  sumZones,
  weekdayShort,
} from "./lib.js";

function statusClass(status) {
  return status === "OK" || status === "ATTENZIONE" || status === "ALLERTA" ? `s-${status}` : "";
}

function factClass(f) {
  if (f.alert) return "alert";
  if (f.watch) return "watch";
  return "";
}

function segsHtml(segs) {
  return segs.map((s) => (s.alert ? `<span class="alert">${esc(s.text)}</span>` : esc(s.text))).join("");
}

function points(rows, key) {
  return rows.map((row) => ({ date: row.date, y: row[key] }));
}

function windowRows(rows, from, to) {
  return rows.filter((row) => row.date >= from && row.date <= to);
}

let figN = 2;

export function render(root, ctx) {
  figN = 2;
  resetCharts();
  const from = CHART_FROM;
  const to = ctx.chartTo;
  const start = EXPERIMENT_START;
  const latest = ctx.byDate.get(ctx.meta.data_as_of) ?? ctx.daily.at(-1);
  const dayNumber = dayIndex(ctx.today, start);
  const giorno = dayNumber >= 1 ? `Giorno ${pad3(dayNumber)}` : "Non iniziato";
  const entry = ctx.journal.at(-1) ?? null;
  const entryDay = entry ? dayIndex(entry.date, start) : null;
  const lag = diffDays(ctx.meta.data_as_of, ctx.today);
  const plan = ctx.milestones.current_plan;
  const pr10 = ctx.milestones.personal_records.find((r) => r.event === "10k");
  const days = windowRows(ctx.daily, from, to);
  const runs = windowRows(ctx.runs, from, to);
  const expRuns = runs.filter((r) => r.date >= start);
  const weeks = ctx.weekly.filter((w) => w.week_start >= from && w.week_start <= to);
  const coef = parseFormula(ctx.milestones.hr_pace_baseline.formula);
  const formula = coef
    ? `FC = ${num(coef.intercept, 1)} + ${num(coef.slope, 1)} × v (m/s)`
    : ctx.milestones.hr_pace_baseline.formula;
  const speeds = ctx.milestones.hr_pace_baseline.speed_range_ms;
  const cap = plan.weekly_km_cap;
  const planKm = plannedKm(ctx.journal);
  const zones = ctx.milestones.thresholds.zones_bpm;
  const zoneLegend = ["z1", "z2", "z3", "z4", "z5"]
    .map((k) => `${k.toUpperCase()} ${String(zones[k]).replace("-", "–").replace(">=", "≥")}`)
    .join(" · ");
  const novZones = sumZones(runs);
  const expZones = sumZones(expRuns);
  const sleepBase = fixedMean(ctx.daily, start, "sleep_score");
  const hrvSpans = spanText(sourceSpans(ctx.daily, from, to, "hrv_ms"));

  document.title = dayNumber >= 1 ? `${SITE_NAME} · ${giorno}` : SITE_NAME;
  const outcome = buildOutcome(ctx, start);
  const esito = dayNumber >= 1 ? `Esito al Giorno ${pad3(dayNumber)}` : "Esito";
  const consiglio = latestConsiglio(ctx);
  const adherence = adherenceReport(ctx);
  const findings = studyFindings(ctx, start, outcome, adherence);
  const elapsed = diffDays(start, ctx.meta.data_as_of);
  const updated = ctx.meta.data_as_of.split("-").reverse().join(".");

  root.innerHTML = `
    <header class="topline">
      <a class="brand" href="#top">${esc(SITE_NAME)}</a>
      <nav aria-label="Sezioni">
        <a href="#diario">Diario</a>
        <a href="#ciclo">Ciclo</a>
        <a href="#regole">Regole</a>
        <a href="#appendice">Appendice</a>
      </nav>
      <span class="now"><i class="dot"></i> aggiornato ${esc(updated)}</span>
    </header>
    <div class="shell" id="top">
      <div class="maincol">
      ${protocol(ctx, outcome, giorno, elapsed, plan)}
      ${findingsBlock(findings)}
      ${loopBlock()}
      <main id="diario">
        <h2>Diario delle <em>decisioni</em></h2>
        <p class="dek">Una scheda uguale per ogni giorno, dalla più recente.</p>
        ${logbook(ctx)}
        ${prescriptionFigure(ctx)}
        ${rulesBlock(consiglio)}
        <details class="appendix" id="appendice">
          <summary>Appendice strumenti</summary>
          <p class="dek">Grafici. Si aprono solo qui.</p>
          ${recupero(ctx, days, from, to, start, latest, hrvSpans, sleepBase)}
          ${allenamento(ctx, days, weeks, from, to, start, latest, cap, planKm, novZones, expZones, zoneLegend)}
          ${efficienza(ctx, runs, expRuns, from, to, start, formula, speeds)}
          ${obiettivo(ctx, pr10, plan)}
          ${metodo(ctx, formula, speeds, zoneLegend)}
        </details>
      </main>
      ${footer()}
      </div>
    </div>
  `;
  wireLog(root);
}

function wireLog(root) {
  const appendix = root.querySelector("#appendice");
  appendix?.addEventListener("toggle", () => {
    if (appendix.open) redrawCharts();
  });
  root.querySelectorAll('a[href="#appendice"]').forEach((link) => {
    link.addEventListener("click", () => {
      if (appendix) appendix.open = true;
    });
  });
  const openEntry = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  root.querySelectorAll("a[data-giorno]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const id = link.dataset.giorno;
      history.pushState(null, "", `/giorno/${id.replace("giorno-", "")}`);
      openEntry(id);
    });
  });
  const fromPath = location.pathname.match(/\/giorno\/(\d+)/);
  const fromHash = location.hash.match(/^#giorno-(\d+)$/);
  const raw = fromPath?.[1] || fromHash?.[1];
  if (raw) openEntry(`giorno-${pad3(Number(raw))}`);
}

function protocol(ctx, outcome, giorno, elapsed, plan) {
  const paceArrow = outcome.pace == null ? "" : outcome.pace > 1 ? "↑" : outcome.pace < -1 ? "↓" : "→";
  const lnArrow = outcome.lnDelta == null ? "" : outcome.lnDelta > 0.05 ? "↑" : outcome.lnDelta < -0.05 ? "↓" : "→";
  const adherence = adherenceReport(ctx);
  const adherenceValue = adherence.scored.length ? `${adherence.hits}/${adherence.scored.length}` : "n.d.";
  return `
    <section class="doc protocol">
      <header class="sheet-top">
        <span>Protocollo</span>
        <span>${esc(ATHLETE_NAME)}, ${esc(ATHLETE_CITY)}</span>
        <span class="sq" aria-hidden="true"></span>
      </header>
      <figure class="hero-photo">
        <picture>
          <source srcset="/img/hero-futurista.webp" type="image/webp" />
          <img src="/img/hero-futurista.jpg" width="1280" height="720" alt="Polso con orologio sportivo: il punto corallo è dove il sensore misura il battito" />
        </picture>
        <div class="hero-copy">
          <h1>Allenato da un’<em>intelligenza</em>.</h1>
          <p class="lede">${esc(RESEARCH_QUESTION)}</p>
        </div>
        <figcaption>Fig. 0 — immagine illustrativa</figcaption>
      </figure>
      <div class="indicators" aria-label="Indicatori">
        <div class="readout">
          <p class="label">Efficienza, dal giorno 1</p>
          <p class="ind-value">${paceArrow} <span data-count="${outcome.pace ?? ""}" data-digits="1" data-signed="1">${outcome.pace == null ? "n.d." : esc(signed(outcome.pace, 1))}</span></p>
          <p class="meta">${esc(outcome.paceWord)}. In raccolta.</p>
        </div>
        <div class="readout">
          <p class="label">lnRMSSD, 7 giorni</p>
          <p class="ind-value">${lnArrow} <span data-count="${outcome.lnDelta ?? ""}" data-digits="2" data-signed="1">${outcome.lnDelta == null ? "n.d." : esc(signed(outcome.lnDelta, 2))}</span></p>
          <p class="meta">${outcome.ln7 == null ? "" : `Valore ${esc(num(outcome.ln7, 2))}. `}${esc(outcome.lnWord)}. In raccolta.</p>
        </div>
        <div class="readout">
          <p class="label">Aderenza</p>
          <p class="ind-value">${esc(adherenceValue)}</p>
          <p class="meta">Prescrizioni verificabili. In raccolta.</p>
        </div>
      </div>
      <p class="goal">10 km in 37′</p>
      <p class="meta">${elapsed} giorni dall’inizio, ${esc(giorno)}. Obiettivo ${esc(plan.goal.target_time)}.</p>
      <dl class="abstract">
        <div>
          <dt>Ipotesi</dt>
          <dd>Un coach AI che usa i dati di Garmin e Oura migliora la capacità aerobica e il recupero rispetto alla baseline.</dd>
        </div>
        <div>
          <dt>Disegno</dt>
          <dd>N = 1. Baseline: 1–26 novembre 2026. Intervento: dal 27 novembre 2026. Dispositivi: Garmin e Oura.</dd>
        </div>
        <div>
          <dt>Esiti primari</dt>
          <dd>FC al passo rispetto all’atteso. lnRMSSD a 7 giorni rispetto alla baseline dei 60 giorni precedenti.</dd>
        </div>
        <div>
          <dt>Esito al ${esc(giorno)}</dt>
          <dd>${esc(outcome.sentence)} In raccolta.</dd>
        </div>
      </dl>
      <p class="limit">Le misure da polso e da anello non sono cliniche. HRV e FC a riposo cambiano con il dispositivo.</p>
    </section>
  `;
}

function findingsBlock(findings) {
  return `
    <section class="doc">
      <h2>Cosa ha <em>imparato</em> l’AI</h2>
      <p class="dek">Solo ciò che i giorni già nel dataset permettono di dire.</p>
      <ol class="findings">
        ${findings.map((item, index) => `<li><span>${index + 1}</span><p>${esc(item.text)}</p><em>${esc(item.confidence)}</em></li>`).join("")}
      </ol>
    </section>
  `;
}

function loopBlock() {
  const steps = [
    ["Dati", "Garmin, Oura"],
    ["Analisi", "CTL, ATL, TSB, HRV e SWC, FC al passo"],
    ["Decisione", "Prescrizione per il giorno dopo"],
    ["Eseguito", "Quello che risulta nel dataset"],
    ["Esito", "Misure del giorno successivo"],
  ];
  return `
    <section class="doc" id="ciclo">
      <figure class="section-slot" id="img-allena" aria-label="Immagine, come l’AI allena"></figure>
      <h2>Come l’AI <em>allena</em></h2>
      <p class="dek">Il ciclo torna ai dati del mattino dopo.</p>
      <ol class="loop">
        ${steps.map(([name, detail]) => `<li><strong>${name}</strong><span>${detail}</span></li>`).join("")}
      </ol>
    </section>
  `;
}

function rulesBlock(consiglio) {
  const poi = Array.isArray(consiglio?.poi) ? consiglio.poi : [];
  return `
    <section class="doc" id="regole">
      <h2>Regole <em>decisionali</em></h2>
      <p class="dek">Prescrizioni già scritte. Non sono risultati.</p>
      ${consiglio?.cosa ? `<p><strong>${esc(consiglio.cosa)}</strong> ${esc(consiglio.target || "")}</p>` : `<p>In raccolta.</p>`}
      ${poi.length ? `<ul class="poi">${poi.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : `<p class="why">Venerdì 4 dicembre: 5×3 min se lnRMSSD a 7 giorni ≥ 4,51 e TSB ≥ 0. Altrimenti 40 min facili con allunghi.</p>`}
    </section>
  `;
}

function tavole(portraits) {
  const items = [...portraits.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (!items.length) return "";
  return `
    <section class="doc" aria-label="Tavole">
      <header class="sheet-top"><span>Tavole</span><span class="sq" aria-hidden="true"></span></header>
      <div class="tavole">
        ${items.map(([date, plate]) => `
          <a href="#giorno-${pad3(plate.n)}" data-giorno="giorno-${pad3(plate.n)}">
            <img src="${plate.url}" alt="Tavola ${pad3(plate.n)}" />
            <span>Tav. ${esc(pad3(plate.n))}</span>
          </a>
        `).join("")}
      </div>
    </section>
  `;
}

function logbook(ctx) {
  const pages = [];
  for (let date = EXPERIMENT_START; date <= ctx.chartTo; date = addDays(date, 1)) {
    const daily = ctx.byDate.get(date);
    if (!daily) continue;
    pages.push({
      date,
      n: dayIndex(date, EXPERIMENT_START),
      daily,
      note: ctx.journal.find((entry) => entry.date === date) || null,
      runs: ctx.runs.filter((run) => run.date === date),
    });
  }
  pages.reverse();
  return `<div class="days">${pages.map((page, index, all) => logPage(ctx, page, page.date === ctx.chartTo, all[index + 1]?.note || null)).join("")}</div>`;
}

function executionLine(ctx, date) {
  const incoming = ctx.journal.find((entry) => entry.consiglio?.per === date);
  const daily = ctx.byDate.get(date);
  const runs = ctx.runs.filter((run) => run.date === date);
  if (!incoming) return { text: "Nessuna prescrizione precedente.", badge: "n.d." };
  const prescribed = classifyPrescription(incoming.consiglio);
  const executed = daily ? classifyExecution(daily, runs) : "non verificabile";
  let badge = "non verificabile";
  if (prescribed === "forza") badge = "non verificabile";
  else if (prescribed && executed && executed !== "non verificabile" && prescribed === executed) badge = "aderente";
  else if (prescribed && executed && executed !== "non verificabile") badge = "non aderente";
  const runNote = runs[0]
    ? `${sessionLabel(runs[0].session_type)}, ${km(runs[0].distance_km)} km, FC ${num(runs[0].avg_hr, 0)} bpm`
    : "nessuna corsa nel dataset";
  return {
    text: `Prescritto: ${prescriptionLabel(prescribed)}. Eseguito: ${prescriptionLabel(executed)}. ${runNote}.`,
    badge,
  };
}

function logPage(ctx, page, latest, previousNote) {
  const { date, n, daily, note, runs } = page;
  const id = `giorno-${pad3(n)}`;
  const status = note?.status || daily.anomaly_status || "—";
  const [year, month, day] = date.split("-");
  const stamp = `DAY ${pad3(n)} / ${day}.${month}.${year}`;
  const band = ctx.hrvBand.get(date);
  const hrvDelta = band && daily.ln_rmssd != null ? daily.ln_rmssd - band.mean : null;
  const paceValue = runs.find((run) => run.hr_vs_expected_bpm != null)?.hr_vs_expected_bpm ?? null;
  const done = executionLine(ctx, date);
  const result = note?.esito || (latest ? "In raccolta." : "Non ancora scritto.");
  const yesterday = previousNote?.esito || "Nessun esito del giorno precedente.";
  return `
    <article class="day" id="${id}">
      <header class="day-stamp">
        <a href="#${id}" data-giorno="${id}">${esc(stamp)}</a>
        <span class="pill ${statusClass(status)}">${esc(status)}</span>
      </header>
      <div class="metrics" aria-label="Cosa ha visto l’AI">
        <div>
          <p class="label">HRV vs baseline</p>
          <strong>${hrvDelta == null ? "n.d." : esc(signed(hrvDelta, 2))}</strong>
          <span>${daily.ln_rmssd == null ? "" : `ln ${esc(num(daily.ln_rmssd, 2))}`}</span>
        </div>
        <div>
          <p class="label">FC a riposo</p>
          <strong>${daily.resting_hr == null ? "n.d." : esc(num(daily.resting_hr, 0))}</strong>
          <span>bpm</span>
        </div>
        <div>
          <p class="label">FC al passo</p>
          <strong>${paceValue == null ? "n.d." : esc(signed(paceValue, 1))}</strong>
          <span>${paceValue == null ? "nessuna corsa utile" : "bpm"}</span>
        </div>
        <div>
          <p class="label">Carico</p>
          <strong>${esc(num(daily.training_load, 0))}</strong>
          <span>TSB ${esc(signed(daily.tsb, 1))}</span>
        </div>
      </div>
      <section class="decision-block">
        <p class="label">Cosa ha deciso, e perché</p>
        ${note?.consiglio ? adviceBody(note.consiglio) : `<p>In raccolta.</p>`}
      </section>
      <section>
        <p class="label">Cosa ho fatto <span class="badge">${esc(done.badge)}</span></p>
        <p>${esc(done.text)}</p>
      </section>
      <section>
        <p class="label">Risultato</p>
        <p>${esc(result)}</p>
        <p class="why">Esito del giorno precedente: ${esc(yesterday)}</p>
      </section>
    </article>
  `;
}

function prescriptionFigure(ctx) {
  const rows = [];
  for (let date = EXPERIMENT_START; date <= ctx.chartTo; date = addDays(date, 1)) {
    const daily = ctx.byDate.get(date);
    if (!daily) continue;
    const incoming = ctx.journal.find((entry) => entry.consiglio?.per === date);
    const runs = ctx.runs.filter((run) => run.date === date);
    rows.push({
      date,
      label: `${date.slice(8)}.${date.slice(5, 7)}`,
      prescribed: incoming ? classifyPrescription(incoming.consiglio) : null,
      readiness: daily.oura_readiness,
      pace: runs.find((run) => run.hr_vs_expected_bpm != null)?.hr_vs_expected_bpm ?? null,
    });
  }
  const w = 720;
  const h = 200;
  const pad = { l: 28, r: 16, t: 18, b: 32 };
  const n = Math.max(1, rows.length - 1);
  const xOf = (index) => pad.l + (index / n) * (w - pad.l - pad.r);
  const yPace = (value) => pad.t + (1 - (value + 16) / 32) * (h - pad.t - pad.b);
  const yReady = (value) => pad.t + (1 - (value - 60) / 40) * (h - pad.t - pad.b);
  const readyPts = rows.map((row, index) => row.readiness == null ? null : `${index === 0 ? "M" : "L"}${xOf(index).toFixed(1)} ${yReady(row.readiness).toFixed(1)}`);
  const pacePts = rows.map((row, index) => (row.pace == null ? null : [index, row.pace]));
  const lastPace = [...pacePts].reverse().find(Boolean);
  const halftone = lastPace
    ? [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2]]
      .map(([dx, dy]) => `<circle cx="${(xOf(lastPace[0]) + dx).toFixed(1)}" cy="${(yPace(lastPace[1]) + dy).toFixed(1)}" r="1.1" fill="#ff6a4d"/>`)
      .join("")
    : "";
  return `
    <section class="doc" id="prescrizioni">
      <h2>Prescrizioni e <em>risultati</em></h2>
      <p class="dek">La prescrizione del giorno, la readiness e la FC al passo.</p>
      <figure class="fig">
        <figcaption><span class="kicker">Fig. 1</span></figcaption>
        <svg class="trace" viewBox="0 0 ${w} ${h}" role="img" aria-label="Prescrizioni, readiness e FC al passo">
          ${[0.25, 0.5, 0.75].map((t) => {
            const y = pad.t + t * (h - pad.t - pad.b);
            return `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${w - pad.r}" y2="${y.toFixed(1)}" stroke="rgba(242,239,233,0.12)" stroke-width="1"/>`;
          }).join("")}
          ${rows.map((_, index) => `<line x1="${xOf(index).toFixed(1)}" y1="${pad.t}" x2="${xOf(index).toFixed(1)}" y2="${h - pad.b}" stroke="rgba(242,239,233,0.08)" stroke-width="1"/>`).join("")}
          <line x1="${pad.l}" y1="${yPace(0).toFixed(1)}" x2="${w - pad.r}" y2="${yPace(0).toFixed(1)}" stroke="rgba(242,239,233,0.08)" stroke-width="10"/>
          <path d="${readyPts.filter(Boolean).join(" ")}" fill="none" stroke="#f2efe9" stroke-width="1"/>
          ${pacePts.filter(Boolean).map(([index, value]) => `<circle cx="${xOf(index).toFixed(1)}" cy="${yPace(value).toFixed(1)}" r="1.4" fill="#f2efe9"/>`).join("")}
          ${halftone}
          ${rows.map((row, index) => `<text x="${xOf(index)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#b7b1a8">${esc(row.label)} ${esc(prescriptionLabel(row.prescribed))}</text>`).join("")}
        </svg>
        <p class="fig-note">${rows.length < 7 ? "In raccolta. " : ""}${rows.length} giorni. Linea: readiness Oura. Punti: FC al passo, bpm rispetto all’atteso. Il punto misurato oggi è in corallo.</p>
      </figure>
    </section>
  `;
}

function sparkline(values, alert) {
  const present = values.filter((value) => value != null && Number.isFinite(Number(value)));
  if (present.length < 2) return "";
  const min = Math.min(...present);
  const max = Math.max(...present);
  const span = max - min || 1;
  const w = 120;
  const h = 28;
  const lastIndex = Math.max(1, values.length - 1);
  const coords = [];
  values.forEach((value, index) => {
    if (value == null || !Number.isFinite(Number(value))) return;
    const x = (index / lastIndex) * (w - 4) + 2;
    const y = h - 4 - ((Number(value) - min) / span) * (h - 8);
    coords.push([x, y]);
  });
  const d = coords.map((point, index) => `${index ? "L" : "M"}${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join(" ");
  const last = coords.at(-1);
  const dot = last
    ? `<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.1" fill="${alert ? "var(--coral)" : "currentColor"}"></circle>`
    : "";
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.15"></path>${dot}</svg>`;
}

function latestConsiglio(ctx) {
  for (let i = ctx.journal.length - 1; i >= 0; i -= 1) {
    const item = ctx.journal[i].consiglio;
    if (item?.cosa) return item;
  }
  return null;
}

function adviceBody(consiglio) {
  const poi = Array.isArray(consiglio.poi) ? consiglio.poi : [];
  return `
    <p class="cosa">${esc(consiglio.cosa || "Non ancora scritto.")}</p>
    ${consiglio.target ? `<p class="target">${esc(consiglio.target)}</p>` : ""}
    ${poi.length ? `<ul class="poi">${poi.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}
    ${consiglio.perche ? `<p class="why">${esc(consiglio.perche)}</p>` : ""}
  `;
}

function adviceBlock(consiglio) {
  if (!consiglio) {
    return `<div class="consiglio"><p class="label">Consiglio dell’AI</p><p class="cosa">Non ancora scritto.</p></div>`;
  }
  return `<div class="consiglio">${adviceBody(consiglio)}</div>`;
}

function outcomePanel(outcome, esito, variant, consiglio) {
  return `
    <div class="outcome" aria-label="Esito dell'esperimento">
      <header class="sheet-top">
        <span>${esc(esito)}</span>
        <span class="pill ${statusClass(outcome.status)}">${esc(outcome.status)}</span>
      </header>
      <p class="label">Efficienza</p>
      <p class="side-next">${outcome.pace == null ? "n.d." : `${esc(signed(outcome.pace, 1))} bpm`}</p>
      <p class="side-target">${esc(outcome.paceWord)}</p>
      ${sparkline(outcome.paceSeries, outcome.pace != null && outcome.pace >= 1)}
      <p class="label">Recupero</p>
      <p class="side-next">${outcome.lnDelta == null ? "n.d." : esc(signed(outcome.lnDelta, 2))}</p>
      <p class="side-target">lnRMSSD 7 giorni ${outcome.ln7 == null ? "" : esc(num(outcome.ln7, 2))}. ${esc(outcome.lnWord)}.</p>
      ${sparkline(outcome.lnSeries, outcome.lnDelta != null && outcome.lnDelta <= -0.05)}
      ${consiglio?.cosa ? `<p class="label">Intervento</p><p class="side-target">${esc(consiglio.cosa)}</p>` : ""}
    </div>
  `;
}

function hero(ctx, latest, giorno, pr10, plan, lag) {
  const acwrIn = latest.acwr != null && latest.acwr >= 0.8 && latest.acwr <= 1.3;
  const readings = [
    ["Rilevatore", latest.anomaly_status || "—", latest.anomaly_status === "ALLERTA", shortDate(latest.date)],
    ["FC a riposo", latest.resting_hr == null ? "—" : num(latest.resting_hr, 0), false, "bpm"],
    ["HRV", latest.hrv_ms == null ? "—" : num(latest.hrv_ms, 0), false, latest.ln_rmssd == null ? "ms" : `ln ${num(latest.ln_rmssd, 2)}`],
    ["Sonno", latest.sleep_score == null ? "—" : num(latest.sleep_score, 0), false, hours(latest.sleep_h)],
    ["Forma", signed(latest.tsb, 1), false, "TSB"],
    ["ACWR", latest.acwr == null ? "—" : num(latest.acwr, 2), latest.acwr != null && !acwrIn, acwrIn ? "in zona" : "fuori zona"],
  ];
  return `
    <section class="hero">
      <div class="hero-kicker">
        <p class="kicker">N = 1 · ${esc(ATHLETE_CITY)} · Quaderno di laboratorio</p>
        <svg class="regmark" viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="8" fill="none" stroke="currentColor" stroke-width="1"></circle>
          <path d="M14 0v5M14 23v5M0 14h5M23 14h5" stroke="currentColor" stroke-width="1"></path>
          <circle cx="14" cy="14" r="2.1" fill="var(--coral)" stroke="none"></circle>
        </svg>
      </div>
      <h1>${esc(SITE_NAME)}</h1>
      <p class="question">${esc(RESEARCH_QUESTION)}</p>
      <p class="identity">${esc(ATHLETE_NAME)}. Corsa. Primato sui 10 km ${esc(pr10?.time || "—")}, obiettivo ${esc(plan.goal.target_time)}.</p>
      <dl class="meta-row">
        <div><dt>Giorno</dt><dd>${esc(giorno.replace("Giorno ", ""))}</dd></div>
        <div><dt>Inizio</dt><dd>${esc(longDate(EXPERIMENT_START))}</dd></div>
        <div><dt>Dati al</dt><dd>${esc(longDate(ctx.meta.data_as_of))}</dd></div>
      </dl>
      ${lag > 0 ? `<p class="lag">I dati si fermano al ${esc(longDate(ctx.meta.data_as_of))}, ${lag === 1 ? "un giorno" : `${lag} giorni`} fa.</p>` : ""}
      <div class="readings" aria-label="Lettura del mattino">
        ${readings.map(([label, value, alert, sub]) => `
          <div class="reading">
            <p class="kicker">${esc(label)}</p>
            <p class="reading-value ${alert ? "alert" : ""} ${String(value).length > 6 ? "word" : ""}">${esc(value)}</p>
            <p class="reading-sub">${esc(sub || "")}</p>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function oggi(ctx, entry, entryDay, latest) {
  if (!entry) {
    return `<section class="section" id="oggi"><p class="sec-num">01 — Oggi</p><h2>Nessuna nota.</h2></section>`;
  }
  const detector = latest.anomaly_status;
  const sameDay = entry.date === latest.date;
  return `
    <section class="section" id="oggi">
      <p class="sec-num">01 — Oggi</p>
      <div class="oggi-grid">
        <div>
          <p class="day-xl">${esc(pad3(entryDay))}</p>
          <p class="oggi-meta">${esc(shortDate(entry.date))} ${esc(String(entry.date).slice(0, 4))}</p>
          <p class="oggi-status ${statusClass(entry.status)}">${esc(entry.status)}</p>
        </div>
        <div>
          <h2>${esc(entry.title)}</h2>
          <blockquote class="pull">«${esc(entry.note)}»</blockquote>
          <div class="decision">
            <p class="kicker">Decisione</p>
            <p>${esc(entry.decision)}</p>
          </div>
          ${sameDay && detector ? `<p class="detector">Rilevatore mattutino: <span class="${statusClass(detector)}">${esc(detector)}</span></p>` : ""}
          ${entry.date !== ctx.today ? `<p class="lag">Ultima nota del quaderno: ${esc(longDate(entry.date))}. Il calendario è al ${esc(dayIndex(ctx.today, EXPERIMENT_START) >= 1 ? `giorno ${pad3(dayIndex(ctx.today, EXPERIMENT_START))}` : "prima dell’inizio")}.</p>` : ""}
        </div>
      </div>
    </section>
  `;
}

function fig(id, kicker, title, note, klass = "") {
  const n = figN;
  figN += 1;
  return `
    <figure class="fig">
      <figcaption>
        <span class="kicker">Fig. ${n}. ${esc(kicker)}</span>
        <span class="fig-title">${esc(title)}</span>
      </figcaption>
      <div class="chart ${klass}" id="${id}"></div>
      ${note ? `<p class="fig-note">${esc(note)}</p>` : ""}
    </figure>
  `;
}

function recupero(ctx, days, from, to, start, latest, hrvSpans, sleepBase) {
  const band = [...ctx.hrvBand.entries()].filter(([date]) => date >= from && date <= to).map(([date, b]) => ({ date, low: b.low, high: b.high }));
  const mean7 = days.map((d) => ({ date: d.date, y: ctx.hrvMean7.get(d.date) ?? null }));
  const hrvDots = days.flatMap((d) => {
    const b = ctx.hrvBand.get(d.date);
    const place = hrvPlace(d.ln_rmssd, b);
    const flagged = Array.isArray(d.anomaly_flags) && d.anomaly_flags.includes("hrv");
    if (d.ln_rmssd == null || (!flagged && place !== "sotto la banda")) return [];
    return [{
      date: d.date,
      y: d.ln_rmssd,
      fill: place === "sotto la banda" ? "var(--coral)" : "var(--paper)",
      stroke: "var(--coral)",
    }];
  });
  const rhrMean = days.map((d) => ({ date: d.date, y: ctx.rhrBand.get(d.date)?.mean ?? null }));
  const rhrPlus = days.map((d) => {
    const b = ctx.rhrBand.get(d.date);
    return { date: d.date, y: b ? b.mean + 5 : null };
  });
  const rhrDots = days.flatMap((d) => {
    const b = ctx.rhrBand.get(d.date);
    if (d.resting_hr == null || !b || d.resting_hr < b.mean + 5) return [];
    return [{ date: d.date, y: d.resting_hr, fill: "var(--coral)", stroke: "var(--coral)" }];
  });
  const lastLn = [...days].reverse().find((d) => d.ln_rmssd != null);
  const lastBand = lastLn ? ctx.hrvBand.get(lastLn.date) : null;
  const hrvNote = lastLn
    ? `${shortDate(lastLn.date)}: lnRMSSD ${num(lastLn.ln_rmssd, 2)}, ${hrvPlace(lastLn.ln_rmssd, lastBand) || "senza banda"}. Media a 7 giorni ${num(ctx.hrvMean7.get(lastLn.date), 2)}. La fascia è ±1 DS sui 60 giorni precedenti${lastBand ? ` (${lastBand.basis}, ${lastBand.n} notti)` : ""}. Fonti: ${hrvSpans}.`
    : "Nessun dato di HRV in questa finestra.";
  const lastRhr = [...days].reverse().find((d) => d.resting_hr != null);
  const rhrNote = lastRhr
    ? `${shortDate(lastRhr.date)}: ${num(lastRhr.resting_hr, 0)} bpm. Tratteggio: media dei 60 giorni precedenti. La soglia di attenzione è quella media più 5 bpm.`
    : "";
  const lastSleep = [...days].reverse().find((d) => d.sleep_h != null);

  schedule("c-hrv", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "HRV notturna, logaritmo di RMSSD, contro la banda personale",
    yFormat: (v) => num(v, 2),
    band,
    vMarks: [{ date: start, label: "G1" }],
    series: [
      { points: points(days, "ln_rmssd"), inkFrom: start, mute: "var(--mute)", width: 1.25 },
      { points: mean7, color: "var(--coral)", mute: "var(--mute)", inkFrom: start, width: 1.7 },
    ],
    dots: hrvDots,
  }));
  schedule("c-rhr", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Frequenza cardiaca a riposo contro la baseline a 60 giorni",
    yFormat: (v) => num(v, 0),
    vMarks: [{ date: start, label: "G1" }],
    series: [
      { points: points(days, "resting_hr"), inkFrom: start, mute: "var(--mute)", width: 1.45 },
      { points: rhrMean, color: "var(--ink)", dash: "2 3", width: 1.1 },
      { points: rhrPlus, color: "var(--ink-2)", dash: "1 3", width: 1 },
    ],
    dots: rhrDots,
  }));
  schedule("c-temp", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Scarto di temperatura cutanea Oura",
    yFormat: (v) => signed(v, 1),
    yMin: -0.7, yMax: 0.7,
    rules: [
      { y: 0, label: "0" },
      { y: 0.5, label: "+0,5", coral: true },
    ],
    series: [{ points: points(days, "oura_temp_dev"), color: "var(--ink)", width: 1.4, markers: true }],
  }));
  schedule("c-sleep", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Durata del sonno, sonno profondo e REM",
    yFormat: (v) => num(v, 0),
    yMin: 0,
    series: [
      { points: points(days, "sleep_h"), inkFrom: start, mute: "var(--mute)", width: 1.5 },
      { points: points(days, "deep_h"), color: "var(--ink-2)", width: 1.1 },
      { points: points(days, "rem_h"), color: "var(--ink-2)", width: 1.1, dash: "3 2" },
    ],
  }));
  schedule("c-score", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Punteggio del sonno",
    yFormat: (v) => num(v, 0),
    yMin: 50, yMax: 100,
    rules: sleepBase == null ? [] : [{ y: sleepBase, label: "base" }],
    series: [{ points: points(days, "sleep_score"), inkFrom: start, mute: "var(--mute)", width: 1.4, markers: true }],
  }));

  return `
    <section class="section" id="recupero">
      <figure class="section-slot" id="img-sonno" aria-label="Immagine, sonno e HRV"></figure>
      <p class="sec-num">02 — Recupero</p>
      <h2>Recupero</h2>
      <p class="dek">HRV in lnRMSSD, banda sui 60 giorni precedenti. Dal 27 novembre la linea è chiara. Prima è la baseline, in grigio.</p>
      ${fig("c-hrv", "HRV notturna", "lnRMSSD e banda personale", hrvNote)}
      <div class="grid-2">
        ${fig("c-rhr", "FC a riposo", "Contro la baseline", rhrNote, "short")}
        ${fig("c-temp", "Temperatura", "Scarto Oura, °C", "Zero è la norma personale Oura. Attenzione da +0,5 °C, allerta da +1,0. L’anello entra in quaderno dal 25 novembre.", "short")}
      </div>
      <div class="grid-2">
        ${fig("c-sleep", "Sonno", "Ore, profondo, REM", lastSleep ? `${shortDate(lastSleep.date)}: ${hours(lastSleep.sleep_h)} totali, profondo ${hours(lastSleep.deep_h)}, REM ${hours(lastSleep.rem_h)}. Linea piena: totale. Sottile: profondo. Tratteggio: REM.` : "", "short")}
        ${fig("c-score", "Punteggio", "Sonno, 0–100", sleepBase == null ? "Mancano le notti per una baseline." : `Tratteggio: media dei 60 giorni prima del 27 novembre, ${num(sleepBase, 0)}. I buchi sono notti senza punteggio.`, "short")}
      </div>
    </section>
  `;
}

function allenamento(ctx, days, weeks, from, to, start, latest, cap, planKm, novZones, expZones, zoneLegend) {
  const lines = [{ y: cap, label: `tetto ${num(cap, 0)}` }];
  if (planKm) lines.push({ y: planKm.km, label: `piano ${km(planKm.km)}`, coral: true });
  const yMax = Math.max(50, cap, planKm?.km || 0, ...weeks.map((w) => w.km)) * 1.05;
  schedule("c-ctl", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Carico cronico e carico acuto",
    yFormat: (v) => num(v, 0),
    vMarks: [{ date: start, label: "G1" }],
    series: [
      { points: points(days, "ctl"), inkFrom: start, mute: "var(--mute)", width: 1.7 },
      { points: points(days, "atl"), color: "var(--ink-2)", dash: "3 2", width: 1.2 },
    ],
  }));
  schedule("c-tsb", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Training stress balance",
    yFormat: (v) => signed(v, 0),
    includeZero: true,
    rules: [{ y: 0, label: "0", solid: true }],
    series: [{ points: points(days, "tsb"), color: "var(--coral)", mute: "var(--mute)", inkFrom: start, width: 1.5 }],
  }));
  schedule("c-acwr", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Rapporto acuto su cronico",
    yFormat: (v) => num(v, 1),
    yMin: 0.4, yMax: 1.55,
    yBand: { low: 0.8, high: 1.3 },
    rules: [{ y: 0.8, label: "0,8" }, { y: 1.3, label: "1,3" }],
    series: [{
      points: points(days, "acwr"),
      inkFrom: start,
      mute: "var(--mute)",
      width: 1.5,
      alert: (y) => y < 0.8 || y > 1.3,
    }],
  }));
  schedule("c-km", (node) => barChart(node, {
    aria: "Chilometri per settimana e tetto",
    yFormat: (v) => num(v, 0),
    yMax,
    lines,
    bars: weeks.map((w) => ({
      label: shortDate(w.week_start),
      value: w.km,
      valueLabel: km(w.km),
      muted: w.week_end < start,
      alert: w.km > cap,
    })),
  }));
  schedule("c-zones", (node) => stackChart(node, {
    aria: "Distribuzione del tempo nelle zone cardiache",
    bars: weeks.map((w) => {
      const easy = easyPct(w.zones_s);
      return {
        label: shortDate(w.week_start),
        sub: easy == null ? "n.d." : `${num(easy, 0)}%`,
        subAlert: easy != null && easy < 80,
        segments: ["z1", "z2", "z3", "z4", "z5"].map((k, i) => ({
          value: w.zones_s?.[k] || 0,
          color: cssVar(`--z${i + 1}`) || "#1c1b19",
        })),
      };
    }),
  }));

  const zoneSentence = [
    novZones ? `Dal 1 novembre, Z1+Z2 è il ${num(novZones.easy, 0)}% di ${num(novZones.total / 3600, 1)} ore.` : "",
    expZones ? `Dal 27 novembre, ${num(expZones.easy, 0)}%.` : "",
    "Il riferimento 80/20 è la linea corallo.",
  ].filter(Boolean).join(" ");

  return `
    <section class="section" id="allenamento">
      <p class="sec-num">03 — Allenamento</p>
      <h2>Carico</h2>
      <p class="dek">CTL a 42 giorni, ATL a 7. TSB è il cronico meno l’acuto di ieri. Tetto ${esc(String(cap))} km a settimana.</p>
      <p class="lead">Al ${esc(longDate(latest.date))} il cronico è ${esc(num(latest.ctl, 1))}, l’acuto ${esc(num(latest.atl, 1))}, la forma ${esc(signed(latest.tsb, 1))}. L’ACWR è ${esc(num(latest.acwr, 2))}.</p>
      ${fig("c-ctl", "Banister", "CTL in linea piena, ATL tratteggiato", "Unità arbitrarie del training load. Il valore del 1 novembre contiene già lo storico: la curva non parte da zero.")}
      <div class="grid-2">
        ${fig("c-tsb", "Forma", "TSB", "Sopra zero si arriva più freschi di quanto si sia abituati. Sotto zero, il contrario.", "short")}
        ${fig("c-acwr", "ACWR", "Acuto su cronico", "Fascia sicura 0,8–1,3 (Williams 2017, EWMA 7/28). Fuori fascia la linea diventa corallo.", "short")}
      </div>
      ${fig("c-km", "Volume", "Km per settimana ISO", `Settimane che iniziano dal 1 novembre. Quella del 26 ottobre resta fuori, perché comincia prima della finestra.${planKm ? ` Piano dell’ultima decisione: circa ${km(planKm.km)} km.` : ""} Tetto ${num(cap, 0)} km.`)}
      ${fig("c-zones", "Zone", "Dal chiaro, Z1, allo scuro, Z5", `${zoneLegend}. ${zoneSentence}`)}
      <div class="table-block">
        <p class="kicker">Foster</p>
        <h3>Monotonia e strain</h3>
        <p class="fig-note">Monotonia = media / DS del carico dei sette giorni, riposi a zero. Strain = carico × monotonia. Sopra 2 la monotonia è un rischio. Facile = Z1+Z2.</p>
        <div class="sheet-wrap">
          <table class="sheet">
            <thead>
              <tr>
                <th>Settimana</th><th>Periodo</th><th class="num">Km</th><th class="num">Corse</th><th class="num">Carico</th><th class="num">Monotonia</th><th class="num">Strain</th><th class="num">Facile</th>
              </tr>
            </thead>
            <tbody>
              ${weeks.map((w) => {
                const easy = easyPct(w.zones_s);
                return `<tr>
                  <td>${esc(w.iso_week.slice(5))}${w.complete ? "" : " · in corso"}</td>
                  <td>${esc(shortDate(w.week_start))}–${esc(shortDate(w.week_end))}</td>
                  <td class="num ${w.km > cap ? "alert" : ""}">${esc(km(w.km))}</td>
                  <td class="num">${esc(String(w.runs))}</td>
                  <td class="num">${esc(num(w.load, 0))}</td>
                  <td class="num ${w.monotony != null && w.monotonia > 2 ? "alert" : ""}">${esc(w.monotony == null ? "—" : num(w.monotony, 2))}</td>
                  <td class="num">${esc(w.strain == null ? "—" : num(w.strain, 0))}</td>
                  <td class="num ${easy != null && easy < 80 ? "alert" : ""}">${esc(easy == null ? "—" : `${num(easy, 0)}%`)}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

function efficienza(ctx, runs, expRuns, from, to, start, formula, speeds) {
  const modeled = runs.filter((r) => r.hr_vs_expected_bpm != null);
  const easy = runs.filter((r) => r.decoupling_applies && r.decoupling_pct != null);
  const expModeled = expRuns.filter((r) => r.hr_vs_expected_bpm != null);
  const latest = expModeled.at(-1) || modeled.at(-1);
  const worst = expModeled.reduce((a, r) => (a == null || r.hr_vs_expected_bpm > a.hr_vs_expected_bpm ? r : a), null);
  const worstDec = expRuns.filter((r) => r.decoupling_applies && r.decoupling_pct != null)
    .reduce((a, r) => (a == null || r.decoupling_pct > a.decoupling_pct ? r : a), null);
  schedule("c-hr", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Scarto della frequenza cardiaca rispetto all’atteso, a parità di passo",
    yFormat: (v) => signed(v, 0),
    includeZero: true,
    rules: [
      { y: 0, label: "0", solid: true },
      { y: 5, label: "+5" },
      { y: 8, label: "+8", coral: true },
    ],
    vMarks: [{ date: start, label: "G1" }],
    series: [{ points: modeled.map((r) => ({ date: r.date, y: r.hr_vs_expected_bpm })), inkFrom: start, mute: "var(--mute)", width: 1.2 }],
    dots: modeled.map((r) => ({
      date: r.date,
      y: r.hr_vs_expected_bpm,
      fill: r.hr_vs_expected_bpm >= 8 ? "var(--coral)" : "var(--paper)",
      stroke: r.hr_vs_expected_bpm >= 5 ? "var(--coral)" : (r.date < start ? "var(--mute)" : "var(--ink)"),
    })),
  }));
  schedule("c-dec", (node) => lineChart(node, {
    from, to, baselineUntil: start, xExtra: [start], xFormat: shortDate,
    aria: "Disaccoppiamento cardiaco delle corse facili",
    yFormat: (v) => num(v, 0),
    rules: [
      { y: 5, label: "5%" },
      { y: 10, label: "10%", coral: true },
    ],
    series: [{ points: easy.map((r) => ({ date: r.date, y: r.decoupling_pct })), inkFrom: start, mute: "var(--mute)", width: 1.2 }],
    dots: easy.map((r) => ({
      date: r.date,
      y: r.decoupling_pct,
      fill: r.decoupling_pct >= 10 ? "var(--coral)" : "var(--paper)",
      stroke: r.decoupling_pct >= 5 ? "var(--coral)" : (r.date < start ? "var(--mute)" : "var(--ink)"),
    })),
  }));
  const paceLo = paceFromSpeed(speeds[1]);
  const paceHi = paceFromSpeed(speeds[0]);
  const sd = ctx.milestones.hr_pace_baseline.between_run_sd_bpm;
  let sentence = "Nessuna corsa con il modello valido, in questa finestra.";
  if (latest) {
    sentence = `Ultima corsa utile, ${shortDate(latest.date)}: scarto ${signed(latest.hr_vs_expected_bpm, 1)} bpm.`;
    if (worst && worst.run_id !== latest.run_id) {
      sentence += ` Nel quaderno il picco è ${signed(worst.hr_vs_expected_bpm, 1)} bpm, il ${shortDate(worst.date)}.`;
    }
    if (worstDec) sentence += ` Disaccoppiamento massimo ${num(worstDec.decoupling_pct, 1)}% il ${shortDate(worstDec.date)}.`;
  }
  return `
    <section class="section" id="efficienza">
      <figure class="section-slot" id="img-corsa" aria-label="Immagine, corsa"></figure>
      <p class="sec-num">04 — Efficienza aerobica</p>
      <h2>Efficienza</h2>
      <p class="dek">${esc(formula)}. Sopra zero il cuore costa di più del solito. Vale tra ${esc(num(speeds[0], 2))} e ${esc(num(speeds[1], 2))} m/s (${esc(paceHi)}–${esc(paceLo)}/km).</p>
      <p class="lead">${esc(sentence)}</p>
      ${fig("c-hr", "Scarto", "FC misurata meno FC attesa", `DS tra corse circa ${num(sd, 1)} bpm. +5 è attenzione, +8 è allerta. I pallini vuoti sono attenzione, quelli pieni allerta. Le sedute fuori finestra, come i 4×4′, non hanno uno scarto.`)}
      ${fig("c-dec", "Disaccoppiamento", "Solo le corse facili", "Calo del rapporto passo/FC tra la prima e la seconda metà, primi 5 minuti esclusi. Sotto il 5% il passo regge. Dal 10%, in una corsa facile, è allerta. Vale se la FC media sta sotto 145 e il passo è regolare.")}
      <div class="vo2">
        <p class="kicker">VO2max</p>
        <p class="vo2-title">Non misurato</p>
        <p>Il dataset pubblico non contiene il VO2max del dispositivo. Non lo stimiamo: un numero inventato sembrerebbe una misura. L’efficienza, qui, è lo scarto di FC a parità di passo.</p>
      </div>
    </section>
  `;
}

function obiettivo(ctx, pr10, plan) {
  const tests = plan.tests;
  const test5 = tests.find((t) => t.event === "5k");
  const test10 = tests.find((t) => t.event === "10k");
  const span = Math.max(1, diffDays(plan.start, plan.end));
  const at = (date) => Math.min(100, Math.max(0, (diffDays(plan.start, date) / span) * 100));
  const d5 = test5 ? diffDays(ctx.today, test5.date) : null;
  const d10 = test10 ? diffDays(ctx.today, test10.date) : null;
  const gap = pr10 ? pr10.time_s - plan.goal.target_s : null;
  const weekNo = diffDays(plan.start, ctx.today);
  const blockWeek = weekNo < 0 ? 0 : Math.min(plan.block_weeks, Math.floor(weekNo / 7) + 1);
  const target = String(plan.goal.target_time).replace(/^~/, "");
  const ticks = [
    { date: plan.start, cls: "start", label: "blocco" },
    { date: ctx.today, cls: "now", label: "oggi" },
    test5 ? { date: test5.date, cls: "", label: "5 km" } : null,
    test10 ? { date: test10.date, cls: "goal end", label: "10 km" } : null,
  ].filter(Boolean);
  return `
    <section class="section" id="obiettivo">
      <p class="sec-num">05 — Obiettivo</p>
      <h2>Obiettivo</h2>
      <p class="dek">Blocco di ${esc(String(plan.block_weeks))} settimane. Test 5 km e test 10 km.</p>
      <div class="goal-nums">
        <div>
          <p class="kicker">Primato 10 km</p>
          <p class="big">${esc(pr10?.time || "—")}</p>
          <p class="reading-sub">${pr10?.date ? esc(longDate(pr10.date)) : ""}</p>
        </div>
        <div>
          <p class="kicker">Da togliere</p>
          <p class="big">${gap == null ? "—" : esc(gap > 0 ? `−${clock(gap)}` : clock(gap))}</p>
          <p class="reading-sub">sul primato</p>
        </div>
        <div>
          <p class="kicker">Obiettivo, circa</p>
          <p class="big alert">${esc(target)}</p>
          <p class="reading-sub">${test10 ? esc(longDate(test10.date)) : ""}</p>
        </div>
      </div>
      <div class="track" role="img" aria-label="Linea del tempo dal ${esc(longDate(plan.start))} al ${esc(longDate(plan.end))}">
        <div class="track-line"></div>
        ${ticks.map((tick) => `<span class="tick ${tick.cls}" style="left:${at(tick.date)}%" title="${esc(tick.label)}"></span>`).join("")}
      </div>
      <div class="when">
        <div>
          <p class="kicker">Blocco</p>
          <p class="when-n">${esc(String(blockWeek))}<span>/${esc(String(plan.block_weeks))}</span></p>
          <p>settimana · tetto ${esc(num(plan.weekly_km_cap, 0))} km</p>
        </div>
        <div>
          <p class="kicker">Test 5 km</p>
          <p class="when-n">${d5 == null ? "—" : esc(String(Math.max(0, d5)))}</p>
          <p>${test5 ? esc(longDate(test5.date)) : ""}</p>
        </div>
        <div>
          <p class="kicker">Test 10 km</p>
          <p class="when-n">${d10 == null ? "—" : esc(String(Math.max(0, d10)))}</p>
          <p>${test10 ? esc(longDate(test10.date)) : ""}</p>
        </div>
      </div>
      <div class="table-block">
        <p class="kicker">Primati</p>
        <div class="sheet-wrap">
          <table class="sheet">
            <thead><tr><th>Distanza</th><th>Tempo</th><th>Data</th></tr></thead>
            <tbody>
              ${ctx.milestones.personal_records.map((r) => `<tr>
                <td>${esc(EVENT_NAME[r.event] || r.event)}</td>
                <td class="num">${esc(r.time)}</td>
                <td>${r.date ? esc(longDate(r.date)) : "—"}</td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

function registro(ctx) {
  const cards = ctx.journal.map((entry) => {
    const n = dayIndex(entry.date, EXPERIMENT_START);
    const facts = dayFacts(entry.date, ctx);
    const after = afterView(entry.date, ctx);
    return `
      <article class="entry">
        <header class="entry-head">
          <p class="entry-num">${esc(pad3(n))}</p>
          <h3>${esc(entry.title)}</h3>
          <p class="oggi-status ${statusClass(entry.status)}">${esc(entry.status)}</p>
        </header>
        <p class="entry-date">${esc(longDate(entry.date))}</p>
        <div class="entry-body">
          <p class="entry-note">${esc(entry.note)}</p>
          <div>
            <p class="kicker">Decisione</p>
            <p class="entry-decision">${esc(entry.decision)}</p>
          </div>
        </div>
        <p class="kicker measure">Misurato quel giorno</p>
        <dl class="facts">
          ${facts.map((f) => `<div class="${f.wide ? "wide" : ""}">
            <dt>${esc(f.label)}</dt>
            <dd class="${factClass(f)}">${esc(f.value)}</dd>
          </div>`).join("")}
        </dl>
        <div class="after">
          <p class="kicker">Osservato dopo</p>
          ${after.empty ? `<p class="quiet">Nessun giorno successivo nel dataset. L’effetto si legge al prossimo refresh.</p>` : `
            <p class="quiet">Quel giorno e i due successivi. È una sequenza, non una causa.</p>
            ${after.chains.map((c) => `<p class="chain"><span class="lbl">${esc(c.label)}</span>${segsHtml(c.segs)} <span class="unit">${esc(c.unit)}</span></p>`).join("")}
            <ul class="loglines">
              ${after.lines.map((line) => `<li><span>${esc(shortDate(line.date))}</span><span>${esc(line.text)}</span></li>`).join("")}
            </ul>
          `}
        </div>
      </article>
    `;
  }).join("");
  return `
    <section class="section" id="registro">
      <p class="sec-num">06 — Registro decisioni</p>
      <h2>Quello che si è deciso, e quello che è successo dopo.</h2>
      <p class="dek">Ogni nota resta. Accanto, i numeri del giorno e dei due giorni successivi. ${esc(String(ctx.journal.length))} ${ctx.journal.length === 1 ? "decisione" : "decisioni"}, in ordine.</p>
      ${cards}
    </section>
  `;
}

function metodo(ctx, formula, speeds, zoneLegend) {
  const th = ctx.milestones.thresholds;
  const paceHi = paceFromSpeed(speeds[0]);
  const paceLo = paceFromSpeed(speeds[1]);
  const models = [
    ["Banister", "Il carico cronico, CTL, è una media mobile esponenziale del training load Garmin a 42 giorni, α = 1/42. Il carico acuto, ATL, è a 7 giorni, α = 1/7. La forma, TSB, è il CTL meno l’ATL di ieri: la forma a inizio giornata."],
    ["ACWR", "Rapporto acuto/cronico con EWMA a 7 e 28 giorni, λ = 2/(N+1), come in Williams 2017. La zona che teniamo d’occhio è 0,8–1,3."],
    ["lnRMSSD", "Logaritmo naturale dell’HRV notturna, alla Plews e Buchheit. La banda è media ± 1 DS dei 60 giorni precedenti. La minima variazione utile è mezza DS. Se la fonte della notte ha almeno 14 notti nella finestra, la banda usa solo quella fonte. Altrimenti Garmin e Oura insieme."],
    ["Rilevatore del mattino", "FC a riposo in attenzione se sta almeno 5 bpm sopra la media. HRV in attenzione se lnRMSSD sta sotto la SWC per due giorni, o sotto una DS in un giorno. Temperatura Oura in attenzione da +0,5 °C, o da +0,3 °C per due giorni; allerta da +1,0 °C. Due segnali insieme fanno allerta. È un indicatore di recupero, non una diagnosi."],
    ["FC e passo", `${formula}. Adattamento sulle corse facili, 60 giorni fino al 29 novembre 2026, tra ${num(speeds[0], 2)} e ${num(speeds[1], 2)} m/s (${paceHi}–${paceLo}/km). DS tra corse circa ${num(ctx.milestones.hr_pace_baseline.between_run_sd_bpm, 1)} bpm. Soglie: +5 attenzione, +8 allerta. Servono tratti stabili di due minuti, dopo i primi cinque.`],
    ["Disaccoppiamento", "Pa:HR, primi cinque minuti esclusi. Le soglie 5% e 10% si leggono solo se la corsa è facile: FC media sotto 145 e passo regolare, CV entro il 15%."],
    ["Zone", `${zoneLegend}. Soglie usate per calibrarle: FC max ${th.hr_max}, VT1 ${th.vt1_hr}, LTHR ${th.lthr}. Il controllo 80/20 conta come facile il tempo in Z1+Z2.`],
    ["Foster", "Monotonia = media / DS campionaria del carico dei sette giorni, con i riposi a zero. Strain = carico settimanale × monotonia. Una monotonia sopra 2 è il segnale che teniamo d’occhio. Solo sulle settimane complete."],
    ["Registro", "Per ogni decisione si mostrano le misure di quel giorno e dei due giorni di calendario successivi, se il dataset li ha. È un’associazione nel tempo. Con N = 1 non è un effetto causale."],
  ];
  return `
    <section class="section" id="metodo">
      <p class="sec-num">07 — Metodo e limiti</p>
      <h2>Metodo</h2>
      <p class="dek">Un atleta. I buchi nei dati restano buchi.</p>
      <dl class="models">
        ${models.map(([name, body]) => `<div><dt>${esc(name)}</dt><dd>${esc(body)}</dd></div>`).join("")}
      </dl>
      <div class="limits">
        <p>L’inizio scritto in milestones.json è il ${esc(longDate(ctx.milestones.experiment.start_date))}. Questo quaderno parte il ${esc(longDate(EXPERIMENT_START))}, giorno della prima seduta. È una scelta di configurazione, non un dato del file.</p>
        <p>I grafici mostrano dal ${esc(longDate(CHART_FROM))}. Lo storico dal ${esc(longDate(ctx.meta.range.start))} serve a seminare CTL, ATL e le bande a 60 giorni, e non viene disegnato.</p>
        <p>Dispositivi: Garmin, orologio, da maggio 2025. Oura dal 25 novembre 2026. Cambiare strumento sposta un po’ HRV e FC a riposo: i livelli si confrontano dentro la stessa fonte. Dal 17 novembre 2026 l’orologio non è indossato di notte.</p>
        <p>La baseline Oura è provvisoria finché non ci sono circa 14 notti. Le notti del 26 e del 27 novembre 2026 sono quasi identiche e potrebbero essere un duplicato. Non c’è ECG, né intervalli RR: l’HRV è il riassunto notturno del dispositivo. Il peso è quasi assente. CTL e ATL possono differire di ±0,1 da una dashboard del produttore.</p>
        <p>Il pannello Esito ricalcola ogni caricamento: HRV e FC a riposo sono la media degli ultimi 7 giorni meno i 60 precedenti l’inizio; la FC al passo è lo scarto medio dal giorno 1 rispetto all’atteso; il CTL è il valore di oggi meno quello della vigilia. Il peggioramento è in corallo. Il VO2max del dispositivo non è nel dataset e resta non misurato.</p>
        <p>Nessuna coordinata, nessuna traccia, nessun luogo.</p>
      </div>
      <p class="quiet medical">Non è un consiglio medico.</p>
    </section>
  `;
}

function footer() {
  const files = ["daily.json", "runs.json", "weekly.json", "milestones.json", "meta.json", "journal.json", "README.md"];
  return `
    <footer class="footer">
      <p class="brand">${esc(SITE_NAME)}</p>
      <p>Diario di bordo. Un giorno nuovo in daily.json apre una pagina. La nota, la decisione e l’esito stanno in journal.json.</p>
      <p class="quiet">Non è un consiglio medico.</p>
      <p class="data-links">
        ${files.map((f) => `<a href="/data/${f}">${esc(f)}</a>`).join("")}
      </p>
    </footer>
  `;
}
