// Writes an app's coverage badges, one shields.io endpoint file per metric
// (https://shields.io/badges/endpoint-badge), from its coverage summary; the
// badges job commits them to the badges branch, which the README reads:
// node .github/coverageBadges.js backend/coverage/coverage-summary.json badges/backend
const fs = require("node:fs");
const path = require("node:path");

const [summaryFile, outDir] = process.argv.slice(2);
const { total } = JSON.parse(fs.readFileSync(summaryFile, "utf8"));
const metrics = ["statements", "branches", "functions", "lines"];
const percentages = Object.fromEntries(metrics.map((m) => [m, total[m].pct]));
// The four's average, as coverage-badges-action's total was
const sum = metrics.reduce((a, m) => a + percentages[m], 0);
percentages.total = Math.round((sum / metrics.length) * 100) / 100;

const label = (metric) =>
  metric === "total" ? "Coverage" : metric[0].toUpperCase() + metric.slice(1);
const color = (pct) => (pct < 80 ? "red" : pct < 90 ? "yellow" : "brightgreen");

fs.mkdirSync(outDir, { recursive: true });
for (const [metric, pct] of Object.entries(percentages)) {
  const badge = {
    schemaVersion: 1,
    label: label(metric),
    message: `${pct}%`,
    color: color(pct),
  };
  fs.writeFileSync(
    path.join(outDir, `${metric}.json`),
    `${JSON.stringify(badge, null, 2)}\n`,
  );
}
