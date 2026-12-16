# Customers module validation

Reference: `Eromart_Customers.html`, supplied 15 December 2026.

The directory and account dialogs use the reference styles inside the Customers
workspace's Shadow DOM. Sidebar markup and styles are unchanged. Reference demo
records are not imported into the register.

## Appearance and responsive checks

- Compared computed font family, size, weight, line height, color, padding, gaps,
  borders, radii, and shadows for the header, summary cards, filters, directory,
  and account dialog against the supplied HTML.
- Checked widths 320, 360, 375, 390, 414, 430, 480, 540, 600, 640, 650, 651,
  700, 720, 768, 800, 900, 901, 1024, 1050, 1150, 1280, 1366, 1440, 1536,
  and 1920. No page, filter toolbar, or summary-card overflow remained.
- The directory and account tables scroll inside their own containers when
  necessary. Long customer names wrap without changing typography.
- Checked account dialogs at 320×568, 360×640, 390×844, 430×932, 650×500,
  768×1024, 1024×600, 1280×720, and 1920×1080. Dialogs and their action footers
  stayed within the viewport. Forms and collection controls were also checked
  on narrow screens.

## Functional checks

Used nine synthetic accounts in the isolated localhost preview register.

- Add, edit, cancel, close, Escape, required fields, and duplicate normalized phones.
- Search by customer ID, group and credit filters, reset, all directory tabs,
  KPI shortcuts by keyboard, sorting, page navigation, and row count changes.
- Overview, purchase history, credit ledger, disabled collection actions, and
  over-limit accounts while preserving outstanding debt.
- Two actual local credit sales totalling ₹185. An overpayment was rejected.
  A ₹125 bank collection paid the oldest ₹120 bill and ₹5 of the second bill,
  leaving ₹60 outstanding in the directory, history, ledger, and reports.
- Customer CSV and sales CSV downloads, including bank collection amounts.
- Reload/navigation retained saved profiles, credit bills, and collections.
- Native Chrome statement print preview and cancellation; no physical print job
  was submitted.

## Automated checks

- `npm test`: 86 tests passed after integrating the latest `main`.
- Module syntax checks: passed for all application modules, the server, and the
  new customer tests.
- `git diff --check`: passed.

The new model tests cover preserved GST/receipt details, field validation,
oldest-bill allocation, idempotent retries, overpayment rejection, bank-tender
refunds, ledger reconciliation, and unique display IDs for restored records.
Bank collections and their refunds are also included in the daily-closing totals.
