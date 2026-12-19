---
"@elvis8899/kit-angular": minor
"@elvis8899/kit-angular-testing": minor
---

Charts, in an entry of their own, `@elvis8899/kit-angular/charts` (the README's "Charts"): `app-chart`, `ChartData`, `chartSheet`, `loadCharts`, and `CHART_PALETTE` for an app's own colours. ECharts is an optional peer (`echarts`, `^6.1.0`) that an app that imports the entry installs, and it loads with the first chart shown. A screen reader gets the figures as a table, which is also what's shown when ECharts can't load. Printed, a chart is drawn anew in the light colours, its series named.

- `KitTexts.chart` (`pickOne`, `category`, `notes`) is optional: an app with no charts changes nothing;
- `BrowserLogin.accountId` is a signal of the login's account, which the series chosen are remembered by;
- kit-angular-testing: `chartTesting`, in an entry of its own, `@elvis8899/kit-angular-testing/charts`.
