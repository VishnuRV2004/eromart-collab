# Daily closing and counter workflows

## Accounting boundaries

- Completed sales and sales tax use the receipt date. Sales returns use the refund date, including returns against an older bill.
- Cake deposits are cash flow and a customer advance, not sales. Final pickup records the full sale and collects only the balance. Deposit refunds reduce cash flow; retained cancellation advances are shown separately without receiving cash twice.
- Credit sales, collections and debt cancellations remain separate. Unpaid restaurant bills, customer credit and open cake balances span all dates.
- Expected cash uses the active shift's opening float, movements and associated payments/refunds. An overnight shift can differ from today's sales. Without an active shift, the drawer period starts at the latest closing today or midnight.
- Closing saves a snapshot and closes the current shift. Unpaid balances require explicit carryover acknowledgement; pending online payments block closing. Cash differences require a note. A changed financial review must be reviewed again. Retrying the same closing operation does not create another record. Transactions at the same millisecond as closing retain their own identity and are not lost or counted twice.
- Reopening/printing history never reposts money or changes original snapshots. Day figures are cumulative snapshots, not amounts to sum across multiple closings. Start a new shift with its actual opening float after counting/emptying the drawer.

## Verification

All 79 `npm test` cases pass, covering the existing billing, GST, recipes, purchases, staff access, online-payment retry and cake flows, plus new tests for closing, pickup planning, combos, owner approval policy and sharing. New scenarios include cross-day cake deposits, mixed payment methods, credit collections, cancelled deposits, cash/credit sales refunds, overnight shifts, cash movements, unpaid carryover, stale reviews, duplicate closing requests, exact-time boundaries and backup migration.

Combo tests check exact paise allocation, repeated products in the same meal, optional charges, paused/missing choices, stock shortage rejection before mutation, mixed GST rates, tax-off behavior, exact partial/full refund tax, shared recipe yields across normal and combo lines, staged preparation, checkout without duplicate ingredient issues, and prepared-food returns remaining waste.

Headless Edge used isolated profiles and synthetic records; the user's local register was not modified:

1. Display mixed sales/refunds, a prior-day credit bill and collection, old cake advances collected today, a future cake deposit, cancellation/refund and an unpaid restaurant bill. Verify all four closing cards against the independent ledger fixture.
2. Count and save cash, carry unpaid balances forward, verify the shift closes without deleting bills, and print the saved closing.
3. Create a meal, choose its products, bill it using UPI and verify the saved total, tax and component records.
4. Filter tomorrow's pickups, preview the customer confirmation and open an intercepted WhatsApp draft only after explicit submission. No message was sent.
5. Configure the existing manager/cashier login, verify restricted navigation, reject an incorrect manager PIN and approve a discount exactly once with the correct PIN. Save a normal cake instruction without approval; require approval for an existing price change. Cancelling approval preserves the edited form. Create a table through its shadow-DOM controls, approve it and verify it is saved once.
6. Reload the signed-in cashier session, disconnect the network, reload the cached app and save another closing. Check the 390px layout for horizontal overflow and absence of page errors or native dialogs.
7. Rerun the complete cake regression: invalid advance rejection; cash/UPI advances; KOT preparation; ready-order changes and re-preparation; insufficient final cash rejection; final change; card collection; full prepayment; cancellation/refund; closed prints; category creation; offline booking, preparation, pickup and printing; balanced accounting journal; 320–1440px layouts.

Printing was intercepted rather than sent to hardware. Cash/card/UPI were recorded test tenders, with no live external payment. WhatsApp opened a stubbed draft and did not contact a customer. Existing register PINs control the local UI; server staff authentication remains separate. Closing history and combo definitions are backed up locally; no new owner-app reporting endpoint is introduced. The latest GST and cashier-login commits were integrated before these checks; there is no duplicate PIN system.
