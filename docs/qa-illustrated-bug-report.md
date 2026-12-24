# Quickbill 1.0.89 illustrated bug report corrections

Based on merged printer-integration main `b584054`. Scope is the six findings in the supplied illustrated report; existing navigation, module order, theme, workflows and printer integration are retained.

## Corrections

| Finding | Correction | Verification |
| --- | --- | --- |
| ER-01: cash before a shift disappears from Drawer | Reconcile cash without a shift when none exists; otherwise show it separately as **Cash outside shifts**. Include sales, credit collections, advances, refunds and payment corrections. Never rewrite historical shift attribution or closed snapshots. | New model regressions before/during/after a shift and for every cash source; live cash sale appears in Payments and Drawer. |
| ER-02: typing 100 appends the prefilled 65.00 | Keep a blank Cash row empty on focus. Digital payment defaults and direct multi-row splits remain available. | Mobile browser: click blank Cash, type 100 on a 65 bill, see 35 change, save once and return to a fresh bill. |
| ER-03: mobile Refund column is off-screen | Show the same calculated line refund beneath the item on narrow screens. Retain the original table and desktop columns. | Visually checked at 390 px and 320 px; selecting one item shows 65 beside the item and in the total. Recorded the test refund and verified its linked receipt. |
| ER-04: white Android status icons on a light background | Explicit light system-bar styling requests dark system icons while preserving edge-to-edge insets and the existing canvas. | Android compilation/lint in CI. Physical Samsung/Android runtime contrast still requires device confirmation. |
| ER-05: negative zero in reconciliation | Normalize signed zero in the report money formatter, including PDFs. Preserve genuine negative adjustments and paise precision. | Regression cases for 0, -0, -1 paise and real negative values; live Payments contains no negative-zero amounts. |
| ER-06: one item uses plural | Current order uses “1 item”; zero and multiple items retain plural wording. | Live one-item billing check. |

Opening cash / close-session prompts are **not** restored to Billing. The unassigned-cash warning follows the report's flagging alternative and preserves the finalized simple workflow. Its totals are independent of report date filters, just like the existing shift reconciliation.

## Three testing rounds

1. **Targeted regressions:** 44 tests across reports, Quick bill, Bluetooth printing and printer compatibility. Includes closed-shift immutability and unassigned digital-payment exclusion.
2. **Live browser workflow checks:** fresh localhost sample shop; Home and Billing navigation; add product to bill; one-item heading; blank Cash entry and change; save-to-new-bill; transaction detail; select/record refund; new customer with unset credit limit; stock receiving and count form; purchase and supplier entry forms; product creation and cleared search; receipt customization; Settings / backup download. Phone-width refund checks at 320 and 390 px. No browser warnings or errors captured. These checks use disposable sample data, not a production account.
3. **Final regression and output review:** all 273 repository tests pass, 108 JavaScript modules pass syntax checks, all seven report sections download valid PDFs and were rendered for visual review, and downloaded JSON contains the tested customer, product, receipt and refund. Printer preference data remains excluded from backups. Android debug/release lint, builds, bundled-asset verification and signing checks run in CI before publication.

The full suite covers functional calculations and guards for billing, credit limits/collections, partial and mixed payments, receipt corrections/deletion audit, returns, taxes, products/categories/combos, inventory, suppliers/purchases, settings, backups, translations, caching, authentication, account isolation and sync. A passing suite is not a claim that every physical device or external-service combination was exercised manually.

## Preservation and device limits

- Printer transport, byte format, pacing, native bridge, permissions and settings panel are unchanged. The device-local `eromart.bluetooth.printer` key and `{address,name,width,cut}` shape remain intact. Compatibility tests cover account changes, sync and restore.
- Application ID, WebView origin and release signing pipeline are unchanged. Release verification must confirm the permanent certificate, increasing version code and exact bundled commit.
- The only responsive styling addition is the return dialog's inline refund value. No global font, alignment, spacing, color or module changes are included.
- No real Android phone or Bluetooth printer was available for this run. Actual Bluetooth delivery, WhatsApp handoff, Android print-service output and system-bar rendering require device checks.
- **Known limitation retained:** an MPT-II 58 mm printer has been reported to lose the end of long receipts. This update does not change printer transport or claim to resolve that hardware issue. See [printer-updates.md](printer-updates.md).
