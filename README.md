# Eromart Collab

**Quick bill** is the new default entry point: a simplified device account, dashboard, direct billing/payment, separate receipt branding and history, reports, customers, stock, products and settings. **Plus** and **Mart** are listed as coming soon. Open the app and choose **Explore a sample shop**, or create your own device account. See [Quick bill](docs/quick-bill.md) for setup, account scope and validation. The original register and its existing data remain available at `/?workspace=classic`; the following sections describe that full register.

Quickbill's optional **SaaS admin** workspace is available at `/saas` when enabled on a hosted Node server. It manages tenant onboarding, plans/modules, subscription dates, manual renewals, holds, terminations, read-only tenant data access and the audit log. See [SaaS admin setup and deployment limits](docs/saas-admin.md) before configuring a host or Android build.

Eromart POS is a local-first bakery and restaurant register for Windows desktops and laptops. Fresh browser profiles start with a sample INR menu, stock counts for bakery items, and an empty order ledger.

![Eromart dashboard with synthetic sample sales](docs/dashboard-preview.png)

The compact dashboard shows sales, refunds, collections, credit, order channels, kitchen activity and stock alerts. Quick actions open billing, tables, the kitchen, supplier orders, customer creation and menu maintenance. Dates and register status share the page heading to leave more space for work. See the [validation notes](docs/validation.md) for coverage and current limits.

In **Menu → Create category**, save a category before adding any items. Existing menu categories are also offered when editing an item. Names are matched without case differences, and created categories appear in the billing filters and register backups.

## Run on Windows

Install Node.js 20 or newer, open the repo folder, and double-click **Start Eromart.cmd** or run `npm start`. Open http://127.0.0.1:4173 in Edge or Chrome. Use the browser's install option to open Eromart in its own desktop window. After the app loads and caches its files, it can reopen in the same browser profile without the internet or the local server. All demo records are kept in that profile.

Open **Billing** for a quick bill, pickup, or delivery. Numbered bills stay open as drafts when you switch between them or reopen the app. Scan a barcode or enter an item code and press Enter to add it. Search by name to browse. Open **Tables** for dine-in and **Kitchen** for ticket status. Use **Cancel sent item** to send a kitchen cancellation before payment. Apply a bill discount before payment, then record cash, card, UPI, or a split payment.

In **Customers**, add an account and set a credit limit. Select **Credit** at checkout to charge a full bill to that account. Use **Collect payment** on the bill to record a full or partial payment and print a collection receipt. Credit returns clear the unpaid balance first and show any remaining refund by the methods used to collect payment.

**Receipts** filters and reprints completed sales. Use **Return items** and enter the quantities to refund. The preview shows the amount to return to each original payment method. Select **Return items to stock** for sellable units. Each return is linked to the original receipt, which keeps its original totals.

**Settings** controls the printed business header, multi-line address and footer, optional HSN details, and target paper width. The receipt preview shows the selected paper layout, aligned item amounts, quantity and unit rate, discounts, tax, total, tender breakdown, cash received and change. Kitchen tickets and credit-payment receipts share the same typography. Select the matching paper in the browser print dialog. See the [sample receipt](docs/receipt-preview.png). **Reports** shows bill, product, and category sales, prints the selected date range summary, and exports sales and refunds by tender. Use **Cash drawer shifts** to record opening float, cash in and out, and counted cash at close.

Open **Stock** to enter a count, receive items, issue stock, or record waste. Include a supplier or movement reference when needed. A finalized bill deducts tracked items and records the movement with the receipt number. Low stock shows when five units or fewer are on hand. Use the stock count action to start tracking existing menu items. Stock counts represent finished items in whole units.

In **Stock → Ingredients**, create ingredients in whole grams, millilitres, or pieces. You can save a purchase-unit conversion such as 1 kg = 1,000 g. Use **Set recipe** to enter the ingredient quantities and recipe yield. The default **On confirmed preparation** setting issues recipe ingredients when the kitchen marks a ticket ready or the cashier confirms manual preparation. Checkout issues any remaining ingredients or tracked finished items. The **At checkout** setting posts all bill usage at checkout.

A prepared cancellation or cooked return contributes to waste. It leaves raw stock unchanged. For a sale that issued ingredients at checkout without confirmed preparation, select **Restore unused recipe ingredients** if those ingredients physically return to stock. Eromart uses the original bill’s quantities and costs.

In **Stock → Suppliers**, add your supplier, then create and approve an order under **Purchase orders**. Post each delivery with its supplier reference and the quantities received. An approved order starts affecting stock with its first delivery. Optional batch and expiry details stay with that delivery. Cancelling the remaining order quantity preserves units already received.

## Run on Android

The `android/` folder builds Eromart POS for phones and tablets with Android 8 or newer. The app contains the register, so it opens and bills without a network or the Node server. Configured 58/80 mm Bluetooth ESC/POS printers receive receipts directly; A4 documents and receipts without a saved Bluetooth printer use Android's print dialog. Exports and backups go to **Downloads/Eromart**, and **Settings → Backup and restore** can write a daily backup to a folder you choose.

Bills stay in the app on that device. Uninstalling the app or clearing its storage deletes them, so turn on automatic backup. See [Android build and release](docs/android.md) and [preserving printer setup during app updates](docs/printer-updates.md). The imported printer implementation still needs physical verification of long receipts on the MPT-II 58 mm model; automated checks do not prove complete paper output.

## Restaurant, bakery and customer ordering

Eromart now connects the existing offline restaurant register to **Bakery planning**, **Customer orders**, the branded **/shop** customer site and **/online-admin** branch controls. Weekly batch plans preserve recipe versions and cost estimates; completion consumes ingredients by earliest usable expiry and produces finished stock. Make sheets and food labels print from the register. Customer orders, table requests, delivery zones, coupons and verified reviews use a server queue, then accepted orders follow normal POS/KOT/settlement and return handling.

Start with [the food-workflow setup guide](docs/food-workflows.md). It includes the feature map, branch pairing, deployment boundaries, FSSAI label fields, and signed Swiggy/Zomato bridge contract. [Validation notes](docs/food-workflow-validation.md) describe the automated and browser flows. Live marketplace activation requires approved provider access; the signed intake endpoint alone is not a live Swiggy/Zomato connection.

## GST and tax

Open **Settings → GST and tax**. **Charge tax on bills** switches tax on or off for new and open bills. Saved rates are kept while it is off. Finished bills, booked cakes and bills with a pending online payment do not change.

Set the shop rate, then set different rates for a whole menu category here or for one item under **Menu**. A blank item rate uses the shop rate. Prices are before tax. A change to a menu rate applies to items added to bills afterwards. Confirm your rates and HSN codes with your accountant.

With a GSTIN saved, bills print as a tax invoice or bill of supply, with CGST and SGST for each rate. Save a customer's GSTIN under **Customers** and select that customer on the bill to print it. **Reports → GST report** totals sales less returns by rate and by HSN, and **Export GST CSV** lists every invoice and credit note. Cake advances are reported at pickup, when the bill is made.

The composition scheme, IGST, e-invoicing and tax-inclusive prices are not supported.

## Cashier login

Open **Settings → Cashier login** and add the first manager to turn login on. Write down the recovery code: it lets a manager sign in if the PIN is forgotten, and it is shown only once. Then add each cashier with their own PIN.

Cashiers can bill, take payments and run the kitchen. These need a manager's PIN, entered on the cashier's screen: discounts, refunds, cancelling sent items, kitchen tickets or cake orders, and menu price changes. Cashiers cannot open **Menu** or **Settings**. Use **Lock** in the sidebar to switch user. When a manager is signed in, the register locks after 5 idle minutes. Five wrong PINs block that name for one minute.

Bills show the cashier's name. **Reports → Staff activity** lists sales, discounts and refunds by person, and every approval. Backups leave out PINs and the recovery code, so a new computer needs login set up again.

The PIN controls the counter screen. It does not protect data from someone who can open the browser's developer tools or the Windows account, so keep a separate Windows password. These PINs are separate from the **/staff** website accounts.

## Advance cake orders

Open **Cake orders** to book a cake with its pickup time, weight, flavour, message, design photo and an advance. **Send to kitchen** creates a kitchen ticket when baking should start. The order shows **Ready** when the kitchen marks that ticket ready. **Collect and bill** takes the balance and creates the receipt.

An advance counts in the cash drawer, payment totals and journal on the day it is taken. The sale and its tax count on the pickup day, when the bill shows the advance as already paid. Each booking has its own tax rate, and the tax switch does not change orders already booked. When an order is cancelled, enter the amount refunded. Any amount kept is posted to **Cancelled order income**.

Changing the cake or its instructions sends an existing preparation ticket back to **New** and keeps the previous details in its revision history. Customer and price edits keep its preparation status. A kitchen cancellation is shown separately from a customer cancellation: resend the ticket before collecting the cake. Closed order prints show either zero balance due and the final bill reference, or the amount retained after cancellation. Staff kitchen tickets include the cake weight, flavour, message and pickup time. See the [cake flow validation](docs/cake-flow-validation.md).

Custom cakes do not deduct ingredients. Record their ingredients under **Stock**. Credit accounts and online payment links are not available for cake orders.

## Daily closing and counter tools

Open **Daily closing** at the end of service: review the figures, choose **Count cash**, enter the physical cash count and save. A cash difference needs a note. Confirm any unpaid balances before carrying them forward. Pending online payments must be resolved first. Save first, then print whenever needed from closing history; **Show older closings** opens earlier records.

Today's sales and money received are separate. Credit bills count as sales; collecting an older debt counts as money received. Cake advances count when received, while the full cake sale counts at pickup and only the remaining payment enters the drawer again. Sales refunds and advance refunds have separate totals. Unpaid restaurant bills, credit and future cake balances remain open. Drawer cash includes the current shift's opening float and cash movements, even if that shift spans midnight. Without an open shift it shows cash since the last closing today, or since midnight. Closing records are local snapshots included in backups; they do not create another sale or delete bills. After closing, record the next opening float to start the next drawer period.

**Cake orders** has Today, Tomorrow and Overdue pickup filters. **Share confirmation** opens a recipient and message preview; **Continue to WhatsApp** opens a draft for the user to send. Nothing is sent automatically. Ten-digit Indian mobile numbers get the `91` country code; other numbers need their country code.

In **Menu → Meal combos**, create a meal price and one to five choices. Select the items in each choice, their quantity and any optional extra charge. Billing shows the available meals above the item grid. The meal price is allocated exactly across the chosen items before tax. Each chosen product retains its own stock, recipe and return history. Unsent meals can be removed together; already-sent components use the existing kitchen cancellation flow. Prepared food returns remain waste, not reusable ingredients.

The existing **Settings → Cashier login** controls these tools too. Cashiers can close the drawer, handle cake instructions and add configured combos. Existing cake price/weight changes, credit limits, meal definitions and table setup require a manager's approval, recorded in Staff activity. The closing records who counted the drawer. Use **Lock** to switch users; there is no separate owner-PIN setup for these tools.

See [counter workflow validation](docs/counter-workflow-validation.md) for the tested scenarios.

## Backup and restore

Open **Settings → Backup and restore**. **Download backup** saves one file with bills, customers, stock, menu, settings and product photos. In Edge or Chrome, **Choose automatic backup folder** writes a file per day to that folder, when the register opens and every hour while it stays open. Choose a folder that syncs to the cloud or a USB drive to keep a copy outside the computer. If the browser asks for folder access again after a restart, use **Resume automatic backup**.

To restore, choose a backup file, compare its record counts with the current register, and confirm. The current data is downloaded first, then replaced. Backups are not encrypted and contain customer names and phone numbers. The owner sync access key is left out, so enter it again when you restore on another computer. Sidebar layout and register language are not included.

The owner server keeps its synced sales history. If a restored backup is missing bills that were already synced, sync stops with an error because those bills are no longer on the register.

## Kitchen Inventory modes

Open **Settings → Kitchen Inventory**. **Basic** starts with Main kitchen. Use **Stock → Purchases → Add purchase** for direct receipts, and **Stock → Profit & reports** to see net sales, weighted-average stock consumption, waste, and entered expenses. Dish margins are estimates. Shared expenses are allocated by portions sold in the selected period.

**Advanced** adds locations, stock transfers, quality checks at receiving, supplier returns, reorder levels, recipe versions, and optional batches, production, margin targets, and count approvals. Transfers hold stock in transit until received. When batch tracking is on, normal issues use earliest-expiring usable stock first and block expired lots. Cost valuation remains weighted average.

For production, configure a sub-recipe on an ingredient such as dough, or mark a dish recipe to sell prepared stock. Post the actual ingredients and usable output in **Stock → Production**. The output carries the input cost. Later sales consume the prepared item, leaving its original raw inputs unchanged. An output of zero with a reason records kitchen consumption or waste. Variants and add-ons are linked menu items with their own recipes and prices.

An optional count threshold sends large adjustments to **Stock → Profit & reports → Count approvals**. Changes to the threshold and approval decisions require the configured owner key and a connection to the owner server. English and Tamil are available for Kitchen Inventory navigation.

`npm test` checks kitchen tickets, receipt snapshots, sold-out items, split settlement, partial refunds and cash reconciliation, purchase receiving, credit limits and collections, and ingredient movements.

## Owner sync and Razorpay

Run one Eromart server per register with a persistent data directory and separate random access keys for the register and owner. You can generate each access key with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Set these environment variables in the server process.

| Variable | Use |
| --- | --- |
| `EROMART_REGISTER_KEY` | Enter in **Settings → Owner sync** on the register. |
| `EROMART_OWNER_KEY` | Enter at **/owner** to open the read-only owner dashboard. |
| `EROMART_DATA_DIR` | Persistent directory for the owner snapshot and gateway attempts. Defaults to `.eromart-data`. |
| `EROMART_REGISTER_ORIGIN` | Exact register origin if it connects to a different HTTPS server, such as `http://127.0.0.1:4173`. |
| `EROMART_PAYMENT_MODE` | `test` by default. Set `live` only after testing a real merchant account in Test Mode. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Server-side merchant keys for the selected mode. |

On the same server, leave **Server address** blank. To keep using an existing local register with a cloud owner dashboard, enter the cloud HTTPS origin in Settings and configure the local register origin on the cloud server. The server listens on loopback. Use an HTTPS reverse proxy for remote access. Keep the server data directory outside the public web root.

Bills and stock changes are saved with a sync revision in the current browser profile. When the register is open and connected, it sends the latest saved revision. Reopening the register resumes any unacknowledged sync. The server accepts repeated revisions safely and stores the register’s stock balances directly. The owner dashboard is a read-only mirror for one register. Keep the register profile and server data directory backed up.

With Razorpay configured, choose **Online payment link** in the payment dialog, open the hosted payment page, and confirm status in Eromart. Until the server verifies capture, the bill stays open and its stock is reserved. If the connection drops, reopen that bill and choose **Resume payment**. The register also checks pending payments after reconnection. Payment links require a connection. Cash billing remains available offline. For an online refund, first issue it in Razorpay and then record the return in Eromart.

The automated integration tests use simulated Razorpay API responses. Run a merchant Test Mode payment to confirm your account configuration before enabling live keys.

## Accounting, payroll, and staff kitchens

1. Pair the register under **Settings → Owner sync**. Add kitchen locations in **Kitchen Inventory** and sync.
2. Open **Accounting and payroll** from the owner dashboard and sign in with the owner access key. Under **Staff**, create each employee account, choose one assigned kitchen and a role, and enter an hourly rate. Role or assignment changes invalidate the employee’s current sessions.
3. Staff sign in at **/staff** using their own credentials. Kitchen staff can advance assigned tickets, stock staff can submit physical counts, and kitchen managers can do both. Each account can enter its own worked minutes. Employee requests are posted when the paired register is connected. Use **Sync now** on the register or wait for its next sync, then refresh the staff workspace.
4. In **Payroll**, create a run for a kitchen and period, process submitted time, finalize the run, and record its payout reference after payment. Finalization posts wages into that kitchen’s actual expenses on the dates worked. Recording payout clears wages payable. Both steps are safe to replay on the register.
5. In **Accounting**, filter the journal by kitchen and date or export it as CSV. The journal includes sales, refunds, credit collections, inventory movements, expenses, wages, and payouts. Staff accounts have no access to the back-office APIs.

Eromart adapts Zenith ERP’s payroll status guards, server-side facility scoping and double-entry posting patterns for this local register. The payroll flow uses hourly pay entered by the owner. Bank payouts, statutory deductions and external accounting imports are separate from this workflow.

## Prototype boundaries

One standalone register per browser profile. Keep one active tab or installed window per profile. Clearing browser storage clears local data. UPI and card selections record externally received payments. Printing uses the browser print dialog. The demo tax default is zero. Configure and validate rates, fiscal requirements, backups, and payment providers before production use.

See [workflow research and integration data model](docs/workflows.md).
