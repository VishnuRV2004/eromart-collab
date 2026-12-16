# Sales Reports workspace

The middle Reports workspace follows `Eromart_Sales_Reports_Final.html`. The theme is isolated in a shadow root; sidebar markup, handlers and styling are unchanged. Start with `npm start`, then open `http://127.0.0.1:4173/#reports`.

The six views cover Overview, Sales ledger, Product & category sales, Payments, Customer credit, and Cash drawer shifts. Filters, date presets, pagination, searches, grouping, sorting, receipt details, CSV exports and printing use the register's actual records. The existing GST report and GST CSV remain available under Payments. Staff totals and manager approvals appear under Sales ledger, with staff names in the ledger CSV. Report printing uses an isolated A4 document and preserves receipt-printer settings.

Amounts remain in integer paise until display. Returns are posted on their actual return date, including returns of older invoices. Credit issued and advances applied to bills are reconciled separately from new collections, so credit balances and cake deposits do not appear as newly collected money twice. Product names, prices, categories and HSNs come from the completed bill. CSV dates use the same local business date as the screen; text fields are protected against spreadsheet formulas.

Credit balances cover all dates and order types; their collection subtotal uses the selected period. Cash drawer figures cover the current shift independently of report filters. Cash in/out, opening and closing reuse the register's shift logic, with additional stale-shift and cash-out limits. Closing still requires open bills to be finished or cleared. Daily closing remains accessible from the drawer, and saved shifts retain opening/closing staff attribution. Combo lines group under their historical product codes and reconcile their allocated prices to gross sales.

Validation:

- 90 tests pass on Node.js 22, including eleven report integration tests for posting dates, tax, refunds, credit, cake advances, historical product snapshots, combo allocation, staff history, CSV selection, dates and cash reconciliation.
- All six views were checked at widths 1920, 1440, 1280, 1150, 1024, 900, 834, 768, 600, 430, 390, 360 and 320 pixels. No horizontal page overflow or overflowing report widgets was found. Wide tables and charts scroll within their own panels.
- Browser checks exercised every view and jump link, each date preset, custom and invalid ranges, order types, reset, ledger pagination, search/payment filters, receipt dialogs, grouping/sorting, report/GST exports, movement details, cash forms, overdraft validation, counted variance, closing/opening, modal cancellation and keyboard navigation.
- Print output for all six views contains the selected view and date context and hides controls. Print completion restores focus. Empty registers, negative/refund-only charts, persistence and offline reload pass.
- Computed desktop styles match the reference for body/heading typography, buttons, metrics, tabs, panel spacing/borders, tags and donut sizing. Browser checks reported no JavaScript errors. Module syntax checks and `git diff --check` pass.
- After rebasing onto the cashier-login and daily-closing updates, browser checks also exercised real cashier PIN sign-in, escaped staff/approval names, staff tables at five widths, saved cash movements, daily-closing navigation and closed-by attribution.

The screenshots use synthetic transactions for layout review. No synthetic transactions are inserted into the user's register.

[Desktop preview](sales-reports-preview.png) · [Mobile preview](sales-reports-mobile-preview.png)
