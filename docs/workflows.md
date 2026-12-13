# Workflow research and data model

Reference inspection used the visible Windows Atlantic POS dashboard, order window, and reports, and the vendor’s public [product catalogue](https://www.tmbill.com/products/), [POS demo](https://www.tmbill.com/resources/free-pos-demo/), and [product family overview](https://www.tmbill.com/). The project uses original layouts and sample data.

[REA](https://github.com/morluto/rea) 7.0.0 inspected the Eromart application sources with `analyze-javascript-application app --json`. The static analysis complements browser tests of checkout, printing, CSV export, and offline operation.

| Workflow | Reference observations | Eromart v0.1 |
| --- | --- | --- |
| Dashboard | Date range, daily/monthly totals, sales trend, order channel and tax breakdowns | Date range, sales, tax, open orders, kitchen queue, trend, channels, recent payments |
| Floor | Table groups, available/running orders, table and item search | Main dining and patio, occupied state, resume active table |
| Order | Dine-in, pickup, delivery, quick bill, item lookup, quantity, KOT note | All four types, item search by name/code, quantity, kitchen note, active orders |
| Kitchen | Order and KOT actions, save/print, preparation flow in the public demo | Save and print ticket, incremental tickets, New → Preparing → Ready → Served |
| Payment | Billing panel, settlement, multiple payment options, reprinting | Cash/change, UPI, card, split payment, customer credit, partial returns and browser printing |
| Reports | Date ranges, sales/items/payment/tax/KOT/day close views, export | Sales ledger, tender totals, receipt CSV, cash shifts and kitchen profit |
| Other visible modules | Digital orders, outlet switching, operations, notifications, settings | Menu photos, regional languages, stock and recipes, purchasing, owner sync and staff workspace |

## Seed and record shapes

Money values are integer paise. Timestamps are ISO 8601. Tax is expressed in basis points.

- **Menu item**: `id, name, category, diet, price, active`. The synthetic menu is in `app/menu.json`.
- **Draft order**: `id, mode, table, createdAt, note, lines[]`. Each line snapshots `id, name, price, qty, sent`.
- **Kitchen ticket**: `id, orderId, mode, table, lines[], note, status, createdAt`. Lines contain names and quantities; a ticket only includes new quantities.
- **Receipt**: `id, orderId, mode, table, lines[], subtotal, tax, total, method, change, status, createdAt`. Settlement removes the open draft and preserves receipt line prices.
- **Register state**: `menu, orders, tickets, receipts, nextNumber, nextTicket, taxBasisPoints`.

The optional Eromart server mirrors one register, verifies hosted payments and enforces owner/staff permissions. Orders, stock and receipt numbering remain local to the register. Shared multi-register numbering, outlet switching, reservations, loyalty and aggregator integrations require further work. Back up the browser profile and server data independently.
