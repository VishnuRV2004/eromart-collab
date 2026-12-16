# Restaurant, bakery and online workflows

Eromart retains its own register, stock ledger and receipt engine. The reference projects inform workflows; their Frappe, Elixir and Laravel applications are not embedded or copied into this Node/browser app.

| Area | Eromart workflow |
| --- | --- |
| Restaurant | Existing shift opening/closing, tables, menu selection, order entry, incremental KOTs, kitchen status and settlement. Quick bill, dine-in, pickup/takeaway and delivery work on the cached register. |
| Multiple kitchens | Existing Kitchen Inventory locations and assigned staff workspaces remain in use. Customer orders are routed to the kitchen selected on their branch connection. Station filtering stays available on the live kitchen screen. |
| Owner reporting | Branch controls show dated net sales, consumption, waste, expenses and daily P&L, seven-day financial totals, and gross item-unit trends for today, yesterday and the week. Values are dated register publications, not fabricated live data. |
| Bakery | Recipe/cost versions, weekly production plans, printable make sheets, automatic FEFO batch consumption, finished-stock output, ingredient allergen propagation and packaged-label details. |
| Customer calendar | Cake pickup times, online preferred times and assigned deliveries appear in the weekly plan. Delivery assignments record a driver/person, address and scheduled time. Delivery completion requires the final bill. |
| Online | Branch-branded menu, pickup and PIN-code delivery, final quote review, coupon codes, private order tracking, table requests against capacity, and moderated reviews from completed paid orders. |
| India layer | Existing GST invoices, CGST/SGST, HSN reporting, cash/card/UPI and verified Razorpay register payments remain available. Food labels use the configured FSSAI number. Signed marketplace intake supports an approved bridge for Swiggy/Zomato. |

## Bakery setup

1. Under **Stock → Ingredients**, add ingredients and receive their quantities, costs and optional batch/expiry information. Record allergens on each ingredient. Explicitly enter `none` only when that is the verified declaration; a blank field remains unknown.
2. Save the finished item's recipe, yield and instructions. Under **Bakery planning → Recipes & costs**, use **Enable batch stock** if needed. A batch-produced item sells finished stock; it does not consume the raw recipe again at every sale.
3. **Costs & history** records labour and overhead per recipe yield. Saving creates a version. Previous recipe quantities, instructions and cost settings remain visible. New plans copy the current version; later recipe changes do not alter existing plans.
4. **Plan a batch** sets a date, kitchen, quantity and notes. Print its make sheet for the baker. **Complete batch** records actual usable output, a batch code and expiry. It enables production/batch tracking, rejects expired or insufficient ingredients before posting, consumes the earliest usable lots first, and stocks the finished units once. A zero-output batch records consumption/waste without producing saleable units.
5. **Schedule delivery** assigns an existing cake or online order to a date/time, address and driver. Final billing must be completed before marking the delivery done. Scheduling does not create sales, collect money or deduct stock.

Inventory remains valued at actual material cost. Labour and overhead are explicit recipe/batch estimates, separate from actual payroll and operating expenses. They are not automatically posted again as wages or capitalised into inventory, which avoids counting payroll twice in P&L. Missing purchase costs are identified in recipe estimates.

## Food labels

Under **Recipes & costs → Label details**, supply net quantity, MRP, the ingredient statement, nutrition statement, storage information, customer contact, veg/non-veg and other declarations, and optional cross-contact text. Manufacturer name/address come from receipt settings; the 14-digit FSSAI number comes from GST settings.

Completed batches print their batch number, packing date, use-by date, configured product information and recipe-derived allergens. Label printing identifies missing fields and unknown ingredient declarations. A plan keeps its original ingredient sources; later positive allergen corrections on those ingredients remain visible. Eromart does not invent nutrition values, determine shelf life or certify a label. Review the product's declarations and applicable requirements before using labels commercially. See [FSSAI labelling and display regulations](https://fssai.gov.in/docs/food-law/regulations/Comp_Labelling_Display_Version_IX_04_12_2026.pdf).

## Open customer ordering

1. Run the server with the existing separate `EROMART_REGISTER_KEY` and `EROMART_OWNER_KEY`. Use a persistent `EROMART_DATA_DIR`. Open **/online-admin**, sign in using the owner key, and create the branch. Copy its displayed Branch ID.
2. Add delivery zones using six-digit PIN codes, a minimum food subtotal and delivery charge. Zones may be edited; overlapping PIN codes are rejected. Configure coupons as a fixed rupee amount or percentage, with optional dates, minimum, cap and usage limit. A coupon applies before tax to food and delivery charges. Coupon dates use India time.
3. In the register, open **Customer orders → Branch connection**. Enter the Branch ID, register key and kitchen. A blank hub address uses the current server; a remote address must be an HTTPS origin, with local HTTP allowed for development.
4. **Publish & refresh** sends the menu, usable stock, recipe resource demand, tables and dated reports. While the app is open, updates poll in the background. Publications older than 15 minutes stop taking new customer orders/bookings until the register reconnects; the local register keeps working.
5. Customers open **/shop?branch=the-branch-slug**. They select items, enter contact and fulfilment details, review the server-calculated total and place the order. The site takes no payment. Requested times need store confirmation. Delivery must match a configured PIN zone. A private tracking code is retained in that browser; **Recover last submission** can recover a lost confirmation without placing another order.
6. Cashiers accept requests from **Customer orders**, send their normal KOT, prepare and settle them using cash/card/UPI/split or an existing verified register online-payment link. Website credit checkout is not supported. Online bill quantities/prices stay fixed to the accepted quote. To change an unpaid order, cancel it from Customer orders and take a replacement order. Prepared cancellations follow the normal waste/cancellation ledger.
7. Delivery charges remain on the bill but never appear as food to prepare on a KOT. A completed receipt, its status and later refund totals are acknowledged to the site. Accepted stock is reserved against other register activity. A lost publication reply retains the exact payload/revision and retries it; billing and returns never run again merely to acknowledge a status.

The public site requires a connection to place an order or booking. It preserves the form on a network failure; it does not pretend an offline customer request has been placed. Offline POS bills and printing remain local and resume their acknowledgements on reconnection.

## Tables and reviews

Bookings use real published table capacities in 90-minute slots. Overlapping requests cannot reserve the same table; occupied tables are unavailable in the immediate slot. A cashier confirms or rejects the request. **Seat guests** checks the actual table again, creates one dine-in order, and durably acknowledges the seating. A booking may be seated within 90 minutes of its requested time. Live walk-in/table conditions may require the cashier to resolve a conflict before seating.

Only a holder of a completed paid order's private tracking code may submit its one verified review. The owner publishes/hides reviews. Names are reduced to the customer's first name on the public site; customer phone, address, keys and private branch resources are not published.

## Multiple branches and deployment

Use one active logical register/browser profile per branch and pair each Branch ID to that register's unique terminal. Branch catalogues, resource reservations, queues, table requests and reports remain separate. A non-empty register cannot simply switch to another branch and republish the old branch's stock/history.

The ordering hub supports multiple branch publications. The older owner-sync/payroll/Razorpay pairing remains one register per service instance. For several branches, each branch may retain its own existing sync/payment service and connect Customer orders to the common hub. Do not pair every branch to the older single-register snapshot endpoint. The owner page links to all-branch controls.

The server listens on loopback; expose it through your HTTPS reverse proxy and domain. `EROMART_REGISTER_ORIGIN` accepts an exact origin or comma-separated exact origin allowlist for register connections; no wildcard is enabled. Run one Node process per hub data directory: the durable JSON queue serialises writes within that process, not across a cluster of workers. Back up the hub's private `commerce.json`, including its tracking secret, as well as register backups. Register exports omit the online access key; the same device's restore keeps its own branch pairing. A different device needs its key entered again.

## Swiggy / Zomato intake

Set a random `EROMART_MARKETPLACE_KEY` on the server. An approved provider bridge posts a normalised JSON body to **POST /api/marketplace/order** and signs its exact UTF-8 bytes with HMAC-SHA256. Supply the lowercase hex signature as `X-Eromart-Signature`. This is Eromart's bridge contract, not a claim to implement a provider-native webhook format.

```json
{
  "branchId": "branch-uuid-from-owner-controls",
  "source": "Zomato",
  "externalId": "provider-order-reference",
  "customerName": "Customer",
  "phone": "9000012345",
  "mode": "Pickup",
  "items": [{"id": "mapped-eromart-menu-id", "qty": 1}],
  "total": 6300,
  "prepaid": true,
  "paidTotal": 6300
}
```

All monetary values are integer paise. Delivery orders also need a supported `postcode` and full `address`. The bridge must map SKUs, charges and verified provider payment status correctly. A provided total must match Eromart's quote; a prepaid order must carry that exact verified payment amount. Source + branch + external reference identifies one order. Changed retries are rejected rather than creating another bill. A signed prepaid order settles to **Marketplace** clearing, without collecting cash/UPI again. Provider refunds/cancellations must be resolved with that provider before recording the corresponding financial return. The endpoint does not initiate refunds on a marketplace.

Live activation still requires provider onboarding, credentials and payload mapping. See [Zomato's pre-integration guide](https://www.zomato.com/developer/integration/docs/getting-started/development-for-integration/pre-integration/). No provider credentials or live external orders were used during this implementation.

## References and UI direction

Workflow references: [URY](https://github.com/ury-erp/ury), [Craftplan](https://github.com/puemos/craftplan) and [TastyIgniter features](https://tastyigniter.com/features/). These implementations are original Eromart code using the existing local POS modules.

UI guidance used the installed UI/UX Pro Max references and [Unslop by Damir Sokolovsky](https://heydamir.design/unslop) (CC BY 4.0). The direction is a compact, calm counter workspace for bakery/restaurant staff: white surfaces, Eromart navy/red branding, pastel day groupings, real menu photography, and batch/version references shared by plans, make sheets and labels.
