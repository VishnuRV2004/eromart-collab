# Products workspace validation

Reference: the supplied `Eromart_Products.html`. Implementation is scoped to the middle workspace and its dialogs; the existing sidebar markup and styling are retained. The workspace opens at `/#products` (also `/#items` and `/#menu`).

The Products, Categories and Meal combos tabs use the live register data. Product fields map to billing prices in paise, per-product tax, barcodes, print names, diets, availability, kitchen stations, inventory units and recipes. Category renames update product classifications while retaining historical receipt snapshots. Combos use the existing billing combo engine.

Tracked kg and L quantities convert to integer g and ml for stock checks, sale deductions and returns. Other tracked units use whole quantities. Changing tracking or base units protects existing stock, open bills, pending purchases and transfers. Finished products may have costing recipes while sales deduct finished stock; recipe consumption uses the configured yield. Existing stock is adjusted in Stock rather than overwritten by a metadata edit.

Images use the existing IndexedDB photo store. The UI rejects corrupt files, unsupported formats and files over 2 MB. Saving waits for decoding, and a failed metadata commit restores the previous photo. Removing an image also disables its starter-photo fallback.

## Automated verification

`npm test`: 127 passing tests, including 14 Products regressions. Coverage includes field validation and duplicate rejection, immutable receipts and prices on open bills, category renames, tax and printed names, opening stock locations, fractional kg/L conversion, refunds, recipe yields and costs, stock safeguards, combo charges and consumption, excluded kitchen stations and dine-in billing without unnecessary tickets, filtered CSV exports and spreadsheet formula escaping. JavaScript syntax and whitespace checks pass.

## Browser verification

- Compared computed typography, weights, colors, padding, line heights and widget heights with the reference for the heading, summary cards, table rows, action buttons and product dialog fields.
- Verified the saved barcode finds the product in Billing and its INR 79.50 price plus 5% tax totals INR 83.48. Billing and the legacy editor retain all four diet classifications.
- Created two sample products; edited price, print name and diet; toggled availability; verified duplicates are rejected and successful saves close the dialog. Reopening and refreshing retains saved values.
- Created and renamed a category; category navigation, empty results, barcode search, combined category/status/diet filters, all sort controls, page sizes, previous/next controls and CSV download work. The downloaded CSV contains the filtered product and stored values.
- Uploaded a valid image and verified its saved thumbnail. Oversized and corrupt images are rejected. Image removal and saving work.
- Added, changed and removed recipe ingredients; checked duplicate-ingredient rejection and live costing. A six-portion recipe with 0.3 kg flour and 0.05 kg butter shows a batch cost of INR 37.20 and INR 6.20 per portion.
- Created and edited a combo, searched and selected product choices, added/removed choice groups and tested optional choices and extra charges. Required groups without active products show an availability warning.
- Product dialogs and the workspace were checked at widths 320, 390, 768, 1024, 1440 and 1920. Recipe and combo dialogs were also checked at 320. Fields remain within the dialog; table scrolling stays inside its container, and dialog footers remain reachable. Temporary viewport overrides are reset after testing.

The localhost preview uses isolated sample data. No live customer ledger or payment provider is used.
