# Eromart Quickbill mobile redesign

The redesign builds on the latest merged app (PR #23), retaining the Eromart logo, stored accounts and current workflows. The latest design uses white pages, dark readable text and restrained navy, teal, coral and amber accents for actions and meaningful figures.

## Chosen structure

A five-destination dock gives direct access to Home, Billing, Transactions and Reports, plus More. More opens the complete module list and Log out. Desktop/tablet navigation remains available on larger screens. Billing keeps the full screen and its own Back, History, navigation and New bill controls.

The phone dock uses the short label Bills for Transactions, allowing readable 12px labels even on a 320px screen. Full module names remain in the module list and accessibility labels. Two-part subdivisions stay as tabs; longer Settings, Report, Customer and Transaction view lists use labelled mobile selectors. Their full desktop tab navigation remains available on wider screens.

A dense, horizontally scrolling register layout was compared with a mobile list layout. The mobile list was chosen for Customers, Products, Stock and Purchases so that all essential information and actions fit on a phone. Sort options remain available; table layouts remain available at larger widths.

## Module requirements

- Home: four quick actions open New bill, Add product, Add customer and Add purchase directly. Net sales, bill count, collections, credit across all dates, open bills, filtered low stock, one sales trend and recent bills are presented below. View all carries the selected Home date range to Transactions, and low-stock attention opens the correctly filtered Stock list. Payment details expand on demand. No decorative extra charts. The trend is hidden when there are no sales.
- Billing: existing catalogue search, photos/list, category and dietary filters, multiple bills, editable quantities/rates, totals, customers and old-bill editing. Existing payment rows, automatic cash change, direct split entry, registered-customer credit, Save, Save & print and WhatsApp remain intact.
- Transactions: compact bill list with date, customer, amount, payment/status, Edit, View and Print; date, search, payment and receipt-status filters.
- Reports: net sales, bill count, average sale, a sales trend, payment breakdown, sales reconciliation and top products. Existing detailed report views remain available.
- Customers: existing directory, groups, credit facilities, balances, collections and history, presented for phone use.
- Stock: Stock on hand, Receive stock and Stock count, with no reintroduced Stock submodules or summary cards.
- Purchases: existing six-field history, sequential purchase numbers, supplier list, add/edit supplier and simplified receiving.
- Products: Add product, Create category, Meal combo, product search and category filter; Purchase price, MRP and selling price preserved.
- Receipt printing: logo upload, shop mobile, optional FSSAI, payment breakdown, paper size, HSN, preview and print settings preserved.
- Settings: existing language, tax, access, backup, sync and app preferences.

Page backgrounds are white, with subtle neutral surfaces, navy primary actions and a soft active destination. Status and WhatsApp colours keep their existing meanings. The sign-in page follows the same neutral palette. Repeated panel headings, introductory text and oversized gaps have been removed on phones; important labels, totals, field help and validation remain.

## Implementation and compatibility

Inter Variable 5.3.2 is installed from Fontsource and bundled locally, including the OFL licence. There are no runtime font/CDN requests. Larger type, consistent controls and readable labels use a consistent neutral palette; semantic payment/status colours remain readable. Lucide Static 1.95.0 (ISC) supplies a curated, locally bundled outline icon set for navigation, Home shortcuts and module controls. `npm run icons:build` regenerates the 14KB icon module; the full npm icon package is never shipped to the app.

The Android application ID, private WebView origin, signing configuration, account storage keys and saved business data format are unchanged. The launcher name is Eromart Quickbill. Android serves the bundled font with its correct MIME type.

Sources consulted:
- https://squareup.com/help/us/en/article/5381-in-app-summaries-and-reports
- https://help.shopify.com/en/manual/sell-in-person/getting-started/smart-grid
- https://m3.material.io/components/navigation-bar/guidelines
- https://fontsource.org/fonts/inter/use/


## Validation

- 235 Node tests pass, including Home empty states, financial values, safe text rendering, permitted destinations, cached mobile scripts/icons/fonts returning without waiting for a stalled network and verifying that every offline cache asset exists.
- JavaScript syntax checks and `git diff --check` pass. Local routes for scripts, styles and both font files return 200 with correct MIME types.
- Browser checks cover 320, 360, 390 and 430px phone widths, a 360×420 short viewport, and 768/1280px wider layouts. Narrow billing rows put the product name above aligned Qty, Rate and Amount controls, avoiding clipped rate fields. Focus selects the rate and keeps its row visible in short viewports.
- Exercised sample-shop entry, Home periods and all four quick-create shortcuts, Home-to-Transactions date range consistency, module menu, Reports/Transactions/Customers/Settings section selectors, supplier tabs, bill history and edit dialog, checkout validation, direct Cash/UPI split entry, cancellation, logout and re-entry. No console errors were recorded in these checks.
- A loading cover remains in place while register styles and modules load; sign-in content no longer fades through a blank-looking state. Existing saved sample bills and drafts remain after re-entry. No account/storage schema or signing changes were made.
- Android hardware/soft-keyboard behaviour and native printing still require a signed build on a device; no Android SDK/emulator is installed in this environment. Browser responsive checks do not replace those device checks.


Additional references for the Home refinement:
- https://vyaparapp.in/videos/how-to-make-bill-on-mobile-vyapar (quick create, customer/items, save/share)
- https://www.zoho.com/invoice/android/ (home shortcuts and concise reports)
- https://lucide.dev/guide/static (locally bundled outline icons)

Menu upload/import was explicitly deferred and is not included. This redesign does not enable a subscription payment service or change the existing authentication/storage model.


## Latest interface refinements

The user requested a little more colour after reviewing the monochrome version. White pages now use restrained navy actions, teal collection figures, amber credit/stock attention and soft coloured Home shortcuts. The logo and existing semantic payment colours are preserved.

The shared type scale uses 24px page titles, 14px section titles, 13px body/list names and 12px field labels, with a 32px Home sales total. Form entry stays readable at 15px on Android and 16px where Safari needs it to avoid focus zoom. Printed receipt typography is unaffected.

Customers now show only name, phone and View, with account balances, history, editing and collection inside the existing account view. Products show name, selling price and View; a product detail screen exposes all fields plus Edit product, Product image and Set recipe. Stock shows name, on-hand quantity and View; counting/receiving remains in its detail screen and header. Suppliers follow the same name/phone/View pattern. Transaction rows retain basic bill information and View; editing and printing remain in bill details. Purchase history retains its requested six basic fields.

Receipt mobile/FSSAI print toggles are next to their respective inputs. HSN and payment breakdown have compact inline Print controls. Existing setting IDs and save/preview validation are preserved.


Latest browser validation confirmed the compact customer/product/stock/supplier lists, product View → Edit, customer View → account tools, transaction View → Edit/Print, and receipt mobile/FSSAI/payment toggles updating the preview. Customer names and product names wrap at 320px without horizontal page overflow. Desktop Home is 24px, sales total 32px and navigation labels 13px. No browser console errors were recorded. Receipt toggles were exercised without saving changes to the sample account.
