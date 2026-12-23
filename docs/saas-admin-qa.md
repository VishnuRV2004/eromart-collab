# SaaS admin regression checks

Three QA rounds were performed on 23 December 2026 using a separate synthetic data directory and the localhost preview at `http://127.0.0.1:4250/saas`. No production tenant data was used.

## Bugs reproduced and corrected

| Area | Reproduced behavior | Correction |
| --- | --- | --- |
| Plan create/edit | The input named `id` shadows `form.id`. Save bypasses the submit handler and navigates with form values in the URL. | Identify the form through its selector; prevent default submission and use POST as the fallback method. Browser-tested actual create and edit saves. |
| Admin login | View plans → Choose Quick bill exposes tenant signup under the administrator heading. | Keep the admin route in sign-in mode and hide tenant plan/signup controls. Sign-out returns to `/saas`. |
| Renewal plan changes | Selecting another plan retains the previous price and period. | Refill suggestions from the selected plan, preserve a manual tender where appropriate, and keep received amounts editable. |
| New tenant dates | Selecting a plan with a different duration leaves the original end-date suggestion. | Recalculate inclusive UTC end-date suggestions when the plan/start changes; preserve a manually entered end date. |
| Existing archived plans | Date edit silently selects a different active plan; preserving the archived ID is rejected by the API. | Keep the currently assigned inactive option selected and allow retaining it for date edits. New archived-plan assignments remain rejected. |
| Custom module assignments | Date-only edits default to clearing a tenant module override. | Default to preserving the existing override; reset only when explicitly selected. |
| Plan ID validation | An invalid ID returns HTTP 500. | Return a useful HTTP 400 validation message without changing the plan list. |
| Login layout | The activation tab wraps onto a second row. | Use three equal columns, verified at narrow mobile widths. |

## Round 1: baseline and reproduction

- Invalid/valid administrator login, tenant search and navigation.
- Reproduced the administrator route's tenant-signup detour and the plan form's native GET navigation.
- Reproduced stale renewal suggestions by switching from Quick bill to Restaurant Plus.
- Added API regression tests and observed the old invalid-ID response (500) and archived-plan date-save rejection (400).
- Inspected narrow tenant creation and read-only data dialogs for overflow.

## Round 2: corrected workflows

- Created a 90-day, ₹2,499.99 synthetic plan through the browser and edited it successfully.
- Created a tenant plus an additional user; verified two activation codes.
- Verified new-tenant plan duration suggestions and preservation of manually entered dates.
- Switched renewal plans and verified 30/90-day periods and ₹999.00/₹2,499.99 suggestions. Recorded a ₹0 complimentary QA renewal with no real payment.
- Assigned a module override and verified a date-only edit retains it.
- Archived an assigned plan, retained that plan in the date form and saved successfully. Automated checks reject newly assigning archived plans.
- Put the synthetic tenant on hold and resumed it; checked payment history and audited read-only data access.
- Existing API regressions also cover tenant/admin role separation, activation, individual user recovery, password/session revocation, duplicate emails, stale updates, renewal retries and access expiry.

## Round 3: regression and layout

- Checked Overview at 320, 768, 1280 and 1920 pixels: no horizontal page overflow.
- Checked 320-pixel read-only data dialogs and 768-pixel tenant forms: dialogs fit, internal tables scroll, and footers remain reachable.
- Verified all three login tabs share a row, administrator signup controls are absent and sign-out retains the admin route.
- Tested keyboard sidebar collapse/expand, navigation while collapsed and preference persistence after reload.
- Seeded 17 synthetic tenants; checked both pagination pages, search resetting to page one, and search retention during Refresh.
- Downloaded tenant CSV, audit JSON and a tenant backup; read-only data showed 18 transactions, 26 products and 4 customers.
- No browser console errors were reported during the final pass.

## Automated checks and scope

Run `npm test` for the complete suite, including the added SaaS cases and existing printer-settings compatibility tests. Android CI builds/lints the APK and verifies packaged files. Printer transport, preferences, native bridge, app IDs and WebView origin are unchanged by this correction.

These checks establish the tested workflows and viewport behavior; they are not a guarantee against every possible future defect. Physical printer output and production hosting/load testing are outside this SaaS UI pass.
