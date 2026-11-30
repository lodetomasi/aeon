import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";

import { SITE_NAME } from "./config.js";
import { bindCharts } from "./charts.js";
import { buildCtx, esc, romeToday } from "./lib.js";
import { render } from "./render.js";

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
    render(root, ctx);
    bindCharts();
    countUp(root);
  } catch (err) {
    root.innerHTML = `<p class="banner">Non riesco a leggere i dati.</p><p class="lead">${esc(err instanceof Error ? err.message : "errore")}. Servono i file in /data.</p>`;
  }
  document.documentElement.dataset.ready = "1";
}

function countUp(root) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  root.querySelectorAll("[data-count]").forEach((el) => {
    const raw = el.dataset.count;
    if (raw === "" || Number.isNaN(Number(raw))) return;
    const target = Number(raw);
    const digits = Number(el.dataset.digits || 0);
    const signed = el.dataset.signed === "1";
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 1000);
      const eased = 1 - (1 - t) ** 3;
      const value = target * eased;
      const body = Math.abs(value).toLocaleString("it-IT", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
      el.textContent = !signed ? body : value > 0 ? `+${body}` : value < 0 ? `−${body}` : body;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

document.title = SITE_NAME;
main();
