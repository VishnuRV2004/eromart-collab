# Food workflow validation

## Automated checks

All 93 Node tests pass. The suite includes the previous billing, GST, staff permissions, owner sync, payroll, cake orders and daily closing regressions, plus bakery/commerce cases:

- Recipe costs/version history, original recipe and instruction snapshots surviving later changes, and exact cost scaling.
- FEFO lot selection, expired lot exclusion, shortage rejection before any mutation, repeat-safe batch completion and backup restoration.
- Finished-stock sales and partial returns without consuming raw ingredients again; balanced accounting journals.
- Sub-recipe allergens reaching finished labels, later positive ingredient corrections, and blocking incomplete allergen declarations.
- Cake and online delivery scheduling without a new charge; final billing required before delivery completion; billed online orders retained on the calendar.
- Customer order placement/recovery across server restart, identical retry handling, changed retry rejection, POS import once, completion and refund acknowledgements.
- Concurrent stock reservations, shared ingredient availability, branch separation, wrong-terminal rejection and owner/register access separation.
- Delivery PIN/minimum/fee checks, coupon caps and usage limits, expected-total review, and excluding delivery charges from kitchen tickets.
- Actual table capacity, overlapping bookings, repeat-safe requests, confirmation and durable seating acknowledgement.
- Private tracking, review eligibility and moderation, public data filtering, signed marketplace intake, prepaid amount validation and marketplace clearing without another collection.
- Exact publication revision retries, stale/conflicting publications, invalid item trend payloads and malformed request rejection.

## Browser checks

Headless Edge used separate synthetic owner, cashier and customer browser contexts and a temporary API server. The user's register and existing server ledger were untouched.

1. Create a branch, add a delivery zone and coupon, and copy the displayed branch pairing ID.
2. Save a recipe cost version, plan a batch, print its make sheet, complete it and verify both raw and finished quantities. Print a food label with Tamil text and configured FSSAI details.
3. Connect the register, publish its menu, place a customer delivery order, review delivery/coupon/tax totals and obtain private tracking.
4. Accept the request into one POS bill, send its KOT, prepare it, disconnect the register and settle by UPI. Check one finished-unit deduction and unchanged raw ingredients after baking.
5. Reconnect while deliberately dropping the first publication response after the server commits it. Retry the retained revision and verify one receipt/stock deduction and a completed customer status.
6. Submit a verified review and publish it through owner moderation. Request a table, confirm it and seat guests into one local dine-in bill with durable acknowledgement.
7. Track a completed order by manually entering its ID/private code. Import a signed synthetic prepaid marketplace order and record marketplace settlement without a second customer collection.
8. Partially return the delivered product through the actual return screen. Restore only the finished unit, keep raw ingredient balances unchanged, and retain the original receipt.
9. Disconnect and reload the cached register, open Bakery planning and print its make sheet. Check 390px customer/register layouts for horizontal overflow. No page errors or native dialogs occurred.

Printing calls were intercepted; no physical printer was used. UPI/card entries and signed marketplace payloads were synthetic; no live external payment, marketplace connection or customer message was sent. Production menus, allergen statements, nutrition and licence details need the owner's actual verified data.
