# Dashboard reference and responsive checks

Checked on 15 December 2026 against the supplied dashboard HTML and screenshots.

## Reference styling

The dashboard uses a dedicated, scoped stylesheet. The heading, filters, KPI cards,
operations, charts, payment breakdown, quick actions, item and stock panels, and
transaction table retain the reference font family, sizes, weights, colors, and
spacing. The old sales reconciliation strip is removed. Payment badges, receipt
eye buttons, the export icon, and quick action icons follow the reference.

Computed font, letter spacing, and color were compared before and after the
responsive fixes at 1440, 768, 390, and 320 pixels. No differences were found for
the sampled headings, KPI labels and values, operation labels, quick actions,
and populated table cells. The sidebar markup was identical before and after.

## Viewport checks

The isolated PR checkout was checked with an empty register and with seven
synthetic completed sales, including Cash and UPI. Both transaction pages were
opened. A fourteen-day range exercised fourteen chart columns.

Widths checked: 320, 360, 375, 390, 414, 430, 480, 520, 540, 600, 650, 700, 768,
820, 900, 912, 1024, 1100, 1152, 1280, 1366, 1440, 1600, and 1920 pixels.

All these widths had zero page overflow and no unintended horizontal overflow
inside dashboard widgets. KPI cards and operations reflow according to the
available content width. Narrow payment widgets stack their donut and legend.
Dense charts and transaction tables scroll within their own widget.

Collapsed navigation was checked at 1440, 1024, 768, 650, 390, and 320 pixels.
The original navigation preference was restored afterward. Landscape layout was
also checked at 844 × 390 pixels.

## Functional and automated checks

- New bill, cash and UPI settlement, and return to Home used the existing billing
  flow in an isolated register.
- Search, payment filtering, receipt preview, filtered CSV download, and date
  changes were checked during dashboard development.
- Previous and Next were checked with seven completed receipts across two pages.
- `npm test` passes the 25 tests on the PR's current main-branch base.
- All tracked JavaScript modules pass `node --check`; `git diff --check` passes.

Browser checks used Chromium. Native printing and external payment providers
were outside this dashboard change.
