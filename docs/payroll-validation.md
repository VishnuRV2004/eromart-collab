# Payroll workspace

Reference: `Eromart_Payroll_Final.html`. The implementation changes only the central workspace. The existing sidebar is preserved; open `/#payroll` directly.

## Server workflow

Run the existing server with separate `EROMART_OWNER_KEY` and `EROMART_REGISTER_KEY` values. Connect Payroll using the back-office owner key. If the register already has a configured sync server, Payroll uses that server; otherwise it uses the current origin. The owner key stays in memory and is not saved in browser storage.

`GET /api/back-office/payroll-workspace` loads saved data. Authenticated `POST` requests to the same endpoint carry an action, the last loaded version, and a UUID operation key. Every write validates and calculates on the server, then commits payroll and accounting work together using the existing serialized, atomic file persistence. Retries reuse the operation key. Stale writes return 409 and cannot overwrite newer data. Production starts with categories and payroll defaults, with no sample employees.

Amounts are integer paise. Monthly wages and allowances are prorated by entered payable days; daily and hourly wages use their corresponding units. PF, ESI, professional tax, TDS, advances and other deductions are manual amounts. No statutory rates are assumed.

Calculate creates a draft. Approve saves an immutable salary snapshot and locks the month's attendance and inputs. Employee and category edits cannot rewrite approved snapshots. Payments update only unpaid approved rows; partial payments and bulk preferred-method payments are supported. A salary can be recorded paid only once. These actions record payments already made; they do not transfer money.

Approval queues gross payroll expense and deduction postings for the paired register. Payment queues the corresponding net payout, with Cash, Bank or UPI clearing accounts. Existing accounting and kitchen expense reports consume that work without posting retries twice. Physical cash taken from a register drawer should also follow its existing Cash out workflow. Payroll employee records are separate from staff login accounts; the existing hourly back-office API remains compatible.

## Controls, popups and keys

All payroll actions use `data-pp-action`; employee/category actions also carry their stable `data-id`. Payroll field IDs use the `pp-` prefix to avoid collisions with other modules.

| Section | Actions and behavior | Stable keys |
| --- | --- | --- |
| Header / tabs | Month selection, New employee popup, Run payroll; six workspace tabs | `pp-month`, `data-pp-tab` |
| Connection | Connect payroll opens the owner-key form; errors stay in its popup | `connect`, `pp-access` |
| Overview | Category chart tooltips, salary breakdown, Enter attendance, Review/View payroll | Month and category IDs |
| Employees | Search, category/status filters; create/edit employee with employment, pay and payment fields | `EMP…` or validated custom ID; employee ID is immutable |
| Attendance | Select date, Present/Absent, Mark all present, Save attendance; future/approved dates are protected | Date + employee ID |
| Monthly adjustments | Search/category filter; days, leave, hours, OT, bonus and each deduction; live net preview | Month + employee ID; tracked present days are read-only |
| Monthly payroll | Calculate, View details, Edit inputs, approval confirmation, Export CSV | `PR-YYYYMM` |
| Payments | Record pay or remaining salaries; method/date/reference popup; Pending → Part-paid → Paid | Run + employee ID; UUID request key |
| Payslips | View, Print, Print payslip from details, Export CSV | `PS-YYYYMM-EMP…` |
| Categories/settings | Create/edit category, View employees, Edit defaults | UUID category IDs; original default IDs stay stable |
| Dialogs | Cancel, close button, Escape and Enter; native dialog focus containment | `dialog-title`, `pp-mbody`, `pp-mfoot`, `pp-err` |

## Validation performed

- Real HTTP tests cover owner authentication, register-key rejection, durable restart recovery, concurrent writes, stale versions, repeat requests and accounting command delivery/acknowledgement.
- Model tests cover all pay bases, exact rounding, individual deductions, ID/category uniqueness, eligibility, daily attendance corrections, negative-pay rollback, locked snapshots, partial/bulk payments, payment-date validation and CSV formula escaping.
- Browser checks exercised all six sections, employee/category/default forms, filters, daily and monthly attendance, live calculations, approval/cancellation, individual/bulk payments, salary details, CSV downloads and both payslip print controls.
- Compared computed fonts, colors, backgrounds, borders, padding, margins, display and gaps with the supplied document across all six sections; no differences remained for the sampled components. Employee popup dimensions and form spacing also matched.
- Checked all sections at 320, 390, 768, 1024, 1440 and 1920 px. Tables scroll within their panels, compact metrics stack, and modals keep their footer reachable. The 320 px attendance clipping found during testing was corrected.
- Payslip print actions were checked with a print-request stub in an isolated local preview: the correct employee, period, pay components, payment details and payslip key were rendered and printing was requested. A physical printer and the system print dialog were not automated.
- The Payroll branch passed 147 tests and syntax checks for all 67 tracked JavaScript modules. Pairwise merge checks were clean against `main`, Receipts #13 (`ef67c87`) and Billing #14 (`0332d1e`). A temporary combined copy passed all 203 tests after resolving the pre-existing Receipts/Billing conflicts in that copy only; neither source branch was changed.

Local preview data lives outside the repository and contains only sample records. The print-request stub is part of the temporary preview harness, not production code.
