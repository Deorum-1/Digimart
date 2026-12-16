// Design audit: screenshots, horizontal-overflow check, axe scan.
// Usage: node scripts/design-audit.mjs <shots|overflow|axe> [baseUrl]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const axeSource = readFileSync("node_modules/axe-core/axe.min.js", "utf8");

const mode = process.argv[2] ?? "overflow";
const base = process.argv[3] ?? "http://127.0.0.1:3000";
const OUT = "design-review";
mkdirSync(OUT, { recursive: true });

const api = async (path) => {
  const res = await fetch(`${base.replace(/\/$/, "")}${path}`);
  const body = await res.json().catch(() => null);
  return body?.data ?? body;
};

const [products, categories, brands] = await Promise.all([
  api("/api/products/search?pageSize=12&sort=newest").catch(() => null),
  api("/api/categories").catch(() => null),
  api("/api/brands").catch(() => null),
]);
const productId = Array.isArray(products) ? products[0]?.id : products?.items?.[0]?.id ?? "";
const catSlug = (Array.isArray(categories) ? categories : categories?.items ?? [])
  .find((c) => !c.parentId)?.slug ?? "routers";
const brandSlug = (Array.isArray(brands) ? brands : brands?.items ?? [])[0]?.slug ?? "";

const routes = [
  ["/", "home"],
  ["/products", "products"],
  [`/categories/${catSlug}`, "category"],
  ["/brands", "brands"],
  [brandSlug ? `/brands/${brandSlug}` : "/brands", "brand"],
  [productId ? `/products/${productId}` : "/products", "product"],
  ["/search?q=cisco", "search"],
  ["/cart", "cart"],
  ["/login", "login"],
  ["/register", "register"],
  ["/track", "track"],
  ["/support", "support"],
  ["/faq", "faq"],
  ["/quote", "quote"],
  ["/contact", "contact"],
  ["/compare", "compare"],
  ["/no-such-page-404", "notfound"],
];

const WIDTHS = [320, 375, 768, 1024, 1440];
const OVERFLOW_WIDTHS = [320, 375, 768];
// Accessibility scans run at both a mobile and a desktop width.
const AXE_WIDTHS = [375, 1280];
const MODE_WIDTHS = mode === "shots" ? WIDTHS : mode === "axe" ? AXE_WIDTHS : OVERFLOW_WIDTHS;

const browser = await chromium.launch();

async function collect(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const vw = doc.clientWidth;
    const bad = [];
    document.querySelectorAll("*").forEach((el) => {
      const r = el.getBoundingClientRect();
      const self = getComputedStyle(el);
      if (self.position === "fixed" || self.position === "absolute") return;
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        // Skip anything clipped or positioned by an ancestor (drawers, sliders,
        // sticky bars): only content that genuinely widens the page matters.
        let p = el.parentElement;
        while (p && p !== document.body) {
          const s = getComputedStyle(p);
          if (s.position === "fixed" || s.position === "absolute" ||
              ["hidden", "auto", "scroll", "clip"].includes(s.overflowX)) return;
          p = p.parentElement;
        }
        bad.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).slice(0, 80),
          left: Math.round(r.left),
          right: Math.round(r.right),
          width: Math.round(r.width),
        });
      }
    });
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: vw,
      bodyScrollWidth: document.body.scrollWidth,
      overflows: doc.scrollWidth > doc.clientWidth + 1,
      elements: bad.slice(0, 12),
    };
  });
}

const results = [];

for (const [path, name] of routes) {
  const context = await browser.newContext();
  const page = await context.newPage();
  console.error(`-> ${name} (${path})`);
  for (const width of MODE_WIDTHS) {
    await page.setViewportSize({ width, height: 850 });
    try {
      await page.goto(base + path, { waitUntil: "load", timeout: 45000 });
    } catch (err) {
      console.error(`   goto ${name}@${width} failed: ${String(err).slice(0, 120)}`);
    }
    await page.waitForTimeout(2500);
    if (mode === "shots") {
      await page.screenshot({ path: `${OUT}/${name}-${width}.png`, fullPage: true });
      continue;
    }
    if (mode === "overflow") {
      const data = await collect(page);
      results.push({ page: name, path, width, ...data });
    }
    if (mode === "axe" && (width === 375 || width === 1280)) {
      await page.addScriptTag({ content: axeSource });
      const report = await page.evaluate(() => window.axe.run(document, { resultTypes: ["violations"] }));
      results.push({
        page: name, width,
        violations: report.violations.map((v) => ({
          id: v.id, impact: v.impact, nodes: v.nodes.length,
          help: v.help,
        })),
      });
    }
  }
  await context.close();
}

if (mode === "shots") {
  console.log("screenshots written to", OUT);
} else {
  writeFileSync(`${OUT}/${mode}-report.json`, JSON.stringify(results, null, 2));
  if (mode === "overflow") {
    const bad = results.filter((r) => r.overflows || (r.elements?.length ?? 0) > 0);
    console.log(`overflow: ${bad.length}/${results.length} page+width combos have overflow`);
    for (const r of bad) {
      console.log(`${r.page} @${r.width}: scrollWidth=${r.scrollWidth} clientWidth=${r.clientWidth}`);
      for (const el of r.elements) console.log(`   <${el.tag} class="${el.cls}"> L${el.left} R${el.right} W${el.width}`);
    }
  } else {
    for (const r of results) {
      console.log(`${r.page} @${r.width}: ${r.violations.length} violations`);
      r.violations.forEach((v) => console.log(`   [${v.impact}] ${v.id} x${v.nodes} - ${v.help}`));
    }
  }
}

await browser.close();
