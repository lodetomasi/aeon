import puppeteer from "puppeteer-core";

const url = process.argv[2] || "http://127.0.0.1:5173/";
const tag = process.argv[3] || "";
const suffix = tag ? `-${tag}` : "";

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"],
});

const page = await browser.newPage();
page.on("pageerror", (err) => console.error("PAGEERROR", err.message));
page.on("console", (msg) => {
  if (msg.type() === "error") console.error("CONSOLE", msg.text());
});

async function shot(width, height, file) {
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle0", timeout: 60000 });
  await page.waitForSelector("html[data-ready='1']", { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 1200));
  const text = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log(`\n--- ${width}px ---\n${text}\n`);
  await page.screenshot({ path: file, fullPage: true });
  console.log("saved", file);
}

await shot(1440, 900, `/opt/cursor/artifacts/aeon-desktop-1440${suffix}.png`);
const hero = await page.$(".hero-photo");
if (hero) {
  await hero.screenshot({ path: "/opt/cursor/artifacts/aeon-hero-closeup.png" });
  console.log("saved hero");
}
await shot(390, 844, `/opt/cursor/artifacts/aeon-mobile-390${suffix}.png`);
await browser.close();
