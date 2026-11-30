import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "./style.css";

import { SITE_NAME } from "./config.js";
import { bindCharts } from "./charts.js";
import { mountHero, renderSpecimens } from "./generative.js";
import { buildCtx, buildOutcome, esc, romeToday } from "./lib.js";
import { render } from "./render.js";
import { EXPERIMENT_START } from "./config.js";

const root = document.querySelector("#app");

async function loadJson(name) {
  const res = await fetch(`/data/${name}`, { cache: "no-cache" });
  if (!res.ok) throw new Error(name);
  return res.json();
}

async function main() {
  root.innerHTML = `<p class="banner">Caricamento del quaderno…</p>`;
  try {
    const [daily, runs, weekly, milestones, meta, journal] = await Promise.all([
      loadJson("daily.json"),
      loadJson("runs.json"),
      loadJson("weekly.json"),
      loadJson("milestones.json"),
      loadJson("meta.json"),
      loadJson("journal.json"),
    ]);
    if (!Array.isArray(daily) || !Array.isArray(runs) || !Array.isArray(weekly) || !Array.isArray(journal)) {
      throw new Error("forma dei file");
    }
    const ctx = buildCtx({ daily, runs, weekly, milestones, meta, journal }, romeToday());
    const portraits = renderSpecimens(ctx);
    render(root, ctx, portraits);
    mountHero(root.querySelector("#hero-visual"), ctx, buildOutcome(ctx, EXPERIMENT_START));
    bindCharts();
  } catch (err) {
    root.innerHTML = `<p class="banner">Non riesco a leggere i dati.</p><p class="lead">${esc(err instanceof Error ? err.message : "errore")}. Servono i file in /data.</p>`;
  }
  document.documentElement.dataset.ready = "1";
}

document.title = SITE_NAME;
main();
