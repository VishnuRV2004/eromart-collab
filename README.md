# Eromart Collab

Eromart POS is a local-first restaurant register for Windows desktops and laptops. This demo ships with a synthetic INR menu and an empty order ledger.

## Run on Windows

Install Node.js 20 or newer, open the repo folder, and double-click **Start Eromart.cmd** or run `npm start`. Open http://127.0.0.1:4173 in Edge or Chrome. Use the browser's install option to open Eromart in its own desktop window. After the app loads and caches its files, it can reopen in the same browser profile without the internet or the local server. All demo records are kept in that profile.

Open **Register** for a quick bill, pickup, or delivery. Open **Floor** for a table. Add items by name or menu code, save a kitchen ticket, and record payment. The receipt can be printed or reopened from **Receipts**. **Kitchen** tracks ticket status. **Reports** filters receipts and exports CSV.

`npm test` checks kitchen ticket deltas, cash validation, receipt snapshots, order settlement, and the local sales recap connection.

## Local AI

Reports can draft a sales recap using a model running on this computer. See [the Bonsai video analysis and local model setup](docs/local-ai.md).

## Prototype boundaries

One standalone register per browser profile. Keep one active tab or installed window per profile. Clearing browser storage clears local data. UPI and card selections record externally received payments. Printing uses the browser print dialog. The demo tax default is zero. Configure and validate rates, fiscal requirements, backups, and payment providers before production use.

See [workflow research and integration data model](docs/workflows.md).
