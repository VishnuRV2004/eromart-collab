# Cake orders and category validation

## Corrected behavior

- Collected and cancelled cake orders no longer report an unpaid pickup balance. Collected copies link the final bill; cancellation copies label the retained amount.
- Changes to cake name, weight, flavour, egg choice, message or notes reopen preparation on the same kitchen ticket. Previous details and timestamps are retained. Customer and price updates do not restart preparation.
- A cancelled kitchen ticket is identified as such. It requires a new send before collection and does not silently cancel the customer's booking or refund its advance.
- Advance amounts, pickup calendar dates and price limits are validated before creating a booking. Reused payment requests cannot record a different order, tender or amount. Restored gaps in numbering do not generate duplicate order/payment references.
- The final bill retains the cake order reference and design details. Staff kitchen views receive weight, flavour, message, instructions and pickup time.
- Finishing a design-photo upload does not reopen a form the cashier has already left.
- Menu has an explicit Create category action. Categories can exist without items, survive backup/restore, offer item-editor suggestions and appear in billing. Duplicate names, blank names and the reserved All filter are rejected. Case differences use the same category.

## Verification

All 53 Node tests pass, including 27 combinations of tax rate, advance tender and final tender. Cake cases cover full prepayment, insufficient cash, cash change, duplicate requests, cancellation/refund accounting, full returns, separate cash shifts, tax-rate snapshots, kitchen revisions, cancelled-ticket resend and restored numbering. Category tests cover old registers, canonical names and backup round trips. Application module syntax and whitespace checks pass.

Headless Edge checks used isolated browser profiles and synthetic records:

1. Reject an advance above the total without leaving an order or payment behind.
2. Book with cash, add a UPI advance, print the order, send its KOT and prepare it.
3. Change a ready cake's flavour, check that its ticket returns to New, prepare again and print the updated KOT.
4. Reject insufficient final cash, then bill with change. Verify one receipt, the remaining cash amount, original advances, a served ticket and a balanced journal.
5. Collect a card bill with no deposit, collect a fully prepaid UPI order without another payment, and cancel a separate order with a partial advance refund.
6. Create a category, reject a case-variant duplicate, assign an item and add it through that billing filter.
7. Disconnect, reload, book and prepare a cake, reload again, collect the UPI balance and print. Verify one receipt and one ticket for that order.
8. Check cake-page layouts at 320, 390, 768 and 1440 pixels.
9. On a temporary API server, sign in as assigned kitchen staff, verify cake details, queue preparation and ready actions, apply them to the register, sync and confirm that final collection removes the served ticket from the staff queue.

Printing calls were intercepted rather than sent to a physical printer. Cash, card and UPI were register entries; no live external payment was taken. The existing one-register-per-profile boundary still applies.
