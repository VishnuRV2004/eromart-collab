# Eromart validation

Validated on 13 December 2026 with Node.js 24 and headless Microsoft Edge. All browser scenarios used isolated profiles and synthetic records. The preview image contains sample sales, not a shop ledger.

## Automated checks

`npm test` passes 53 tests covering cake advances and billing, categories, backups, tables, incremental kitchen tickets, settled receipt snapshots, sold-out guards, stock movements, cash and split settlement, partial refunds, discounts, tax rounding, customer credit, purchase receiving, recipe consumption, production, FEFO transfers, count approval, sync replay protection, payment verification, kitchen permissions, payroll, receipt escaping and cached assets during stalled networks. All JavaScript modules pass `node --check`, and `git diff --check` passes.

## Browser checks

- Dashboard: cash and credit refunds, credit collections and split tenders reconcile to the displayed figures. Changing to an older date range updates the chart and totals together. All six quick actions work, including the supplier prerequisite for a first purchase order. Empty records show zero totals. Keyboard focus and layouts were checked at widths from 320 to 1440 pixels.
- Billing: all 26 starter photos load online and offline. Incremental KOT printing includes only new quantities. Cash, dine-in split settlement and offline UPI save once and deduct stock once. Receipt printing uses the saved bill.
- Receipts: check 58 mm, 80 mm and A4 preview and print layouts, 320–1000px windows, optional HSN, Tamil names, copy labels, stored totals, payment details and offline reprinting. Multi-line address and footer survive saving print settings. Long names and references wrap within the paper width. Print table headers remain monochrome.
- Customers and tables: create, select and remove a billing customer, preserve named paid receipt details, search by phone, preselect a credit customer, reject an occupied table and move open kitchen tickets when a bill changes tables. Check English, Tamil, Telugu, Malayalam and Hindi at desktop and mobile widths.
- Owner and staff: sync two kitchen orders, enforce staff kitchen scope, submit time, finalize and pay payroll, apply wages once, export a balanced journal and revoke sessions after reassignment. These browser checks ran against a temporary Eromart server.

Printer calls and payment provider responses were simulated. Physical printers and a merchant live payment were not exercised. The register supports one active window per browser profile. Owner sync is a mirror for one register, not a shared multi-register database. Back up both browser data and the owner server data directory before real use.

## Public repository contents

Local environment files and `.eromart-data/` are ignored. The working source and existing Git history were checked for common credential formats and literal secrets. Matches were test fixture credentials in `cloud.test.mjs`. Starter photo attribution is preserved in `app/images/credits.md`.
