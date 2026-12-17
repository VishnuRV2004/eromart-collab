# Billing workspace validation

Reference: `Eromart_Billing_Final_No_Confirmation_Checkbox.html`. The Billing middle workspace and its dialogs use the reference's compact Segoe UI typography, colors, spacing, product cards, bill tabs, order columns, totals and payment controls. Sidebar markup and styles are unchanged. Open `http://127.0.0.1:4190/#billing` for the running preview, or use `npm start` and `http://127.0.0.1:4173/#billing`.

The workspace uses existing register records and shared stock, KOT, recipe, combo, customer, GST and settlement functions. Dine-in can print an unpaid bill before taking payment; issuing/reprinting leaves receipts and stock unchanged. Amendment reopens the order. Payments retain exact paise, validate current totals, preserve cash/change and reference details, and mark paid tables for cleaning. Cash, UPI, card, split and customer-credit flows have no payment-confirmation checkbox.

Changes to bill tax apply to that bill and its later additions. Discounts, bill-tax changes and sent-item cancellations retain manager approval and staff attribution. Sent/prepared quantities and complete sent combo groups survive clearing unsent items; recipe preparation is not deducted twice at payment. Delivery requires a customer address. Completed bills preserve product, price, customer address and tax snapshots. Pending online payments and prepaid marketplace settlements use the existing settlement controls.

Dine-in provides separate Direct bill and Take order choices when seating. Direct billing can issue an unpaid bill without a KOT; take-order billing requires pending kitchen items to be sent before issue and settlement. Both use the same validated payment screen. The mode stays with the completed receipt.

The Take order dialog provides minus/input/plus quantity controls, search, a kitchen note, existing-order counts, a live estimate and Estimated bill, Save order, Send KOT, and Send & print KOT actions. Estimates and cancelled drafts do not change saved orders. Saving creates no ticket; sending combines saved unsent quantities with new additions once. KOT sending rechecks current stock. Drafts cannot be applied to a replaced table order or an issued/locked bill.

The active bill survives reload. Search covers product name, saved print name, code, barcode and translated names. Availability, categories, vegetarian filtering, list/photo views, kitchen location, order/item notes, KOT printing, table changes, linked module navigation and the existing combo picker work with live data. Keyboard support includes search with `/`, Enter to add a search result, arrow navigation, native modal focus containment and Escape.

Validation completed:

- 166 tests pass on Node.js 22, including 15 Billing and 13 take-order regressions covering input validation, filters, quantities, stock limits, notes, KOT snapshots, cancellations, discounts, tax approval, delivery, tender reconciliation, dine-in issue/amend/pay, credit, combo allocation, preparation and backups.
- Computed fonts, weights, line heights, colors, padding, borders, radii and gaps match the supplied reference for headings, primary buttons, modes, product names/prices/cards, order columns and totals.
- Browser checks exercise every Billing action, both menu layouts, all payment methods, insufficient/exact cash, split validation, delivery details, unpaid/paid printing, amendment, cash cancellation, KOT/cancellation history, combo selection/removal, preparation, kitchen selection, table transfer and linked modules. Real cashier PIN sign-in and manager approval replay pass for discounts, tax and cancellations, with the correct audit history.
- Catalogue and order views fit widths 1920, 1440, 1280, 1150, 1024, 900, 834, 768, 600, 430, 390, 360 and 320px without horizontal page/widget overflow. Long names, four-digit quantities and large INR totals also fit desktop/tablet/mobile layouts. Short landscape screens retain accessible controls through vertical scrolling. Wide receipts scroll within their panel.
- Empty products, no-result searches, modal cancellation, keyboard focus, selected-bill restoration and service-worker offline reload pass. Browser verification reports no JavaScript errors. Module syntax and whitespace checks pass.

The Take order dialog was also checked at all 13 widths, with short landscape scrolling, manual/fractional/maximum quantities, filtered quantity retention, Enter behavior, focus containment and Escape. Browser checks separately completed take-order/cash and direct-bill/split flows through estimate, unpaid bill, amendment, payment, stock movement, cleaning and reload.

Screenshots use isolated synthetic orders; verification does not add transactions to the user's register.

[Desktop](billing-preview.png) · [Mobile catalogue](billing-mobile-menu-preview.png) · [Mobile order](billing-mobile-preview.png)

[Take order](take-order-preview.png) · [Mobile take order](take-order-mobile-preview.png) · [Direct dine-in billing](dine-in-direct-preview.png)
