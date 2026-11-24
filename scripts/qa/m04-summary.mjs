import fs from "node:fs";
import path from "node:path";

const out = path.resolve(import.meta.dirname, "../../output/playwright/m04");
const samples = JSON.parse(fs.readFileSync(path.join(out, "browser-raw.json"), "utf8"));
function distribution(values) {
  const sorted = values.filter(Number.isFinite).toSorted((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { n: sorted.length, median, min: sorted[0], max: sorted.at(-1) };
}
const results = {};
for (const track of ["flutter", "next"]) {
  results[track] = {};
  for (const screen of ["role", "dashboard", "role-to-login", "login-to-dashboard"]) {
    for (const cache of ["cold", "warm"]) {
      const cases = samples.filter((item) => item.track === track && item.screen === screen && item.cache === cache);
      if (!cases.length) continue;
      const metrics = Object.fromEntries(["usefulMs", "fcpMs", "transfer", "encoded", "js", "wasm", "jsHeapBytes", "api", "external"].map((key) => [key, distribution(cases.map((item) => item[key]))]));
      metrics.lcpMs = distribution(cases.map((item) => item.lcp?.ms));
      metrics.layoutShiftSum = distribution(cases.map((item) => item.cls));
      results[track][screen + "/" + cache] = metrics;
    }
  }
}
fs.writeFileSync(path.join(out, "browser-summary.json"), JSON.stringify(results, null, 2));
for (const [track, rows] of Object.entries(results)) {
  for (const [name, { usefulMs, transfer, js, wasm, jsHeapBytes, lcpMs, layoutShiftSum, external }] of Object.entries(rows)) {
    const fmt = (value, divisor = 1) => value ? `${(value.median / divisor).toFixed(1)} [${(value.min / divisor).toFixed(1)}–${(value.max / divisor).toFixed(1)}]` : "—";
    console.log(track, name, "n=" + usefulMs.n, "ms", fmt(usefulMs), "KiB", fmt(transfer, 1024), "JS", fmt(js, 1024), "WASM", fmt(wasm, 1024), "MiB heap", fmt(jsHeapBytes, 1048576), "LCP", fmt(lcpMs), "CLS suma", fmt(layoutShiftSum), "external", fmt(external));
  }
}
