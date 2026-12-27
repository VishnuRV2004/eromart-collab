# Report print pagination

The current Chromium print path reproduced the supplied example: a full-month product report put only its heading/context on page one and moved the product panel to page two. The print theme applied `break-inside: avoid` to the entire panel.

The report print document now permits panels and table wrappers to fragment across pages, keeps each table row together, and repeats column headers. These overrides are scoped to the generated print document's print media rules. Screen styling, the PDF download renderer, printer routing, and saved device preferences are unchanged.

Verification:

- Before: Chrome's native print preview showed two pages, with no product rows on page one.
- After: the same monthly sample showed 19 product rows on page one and the remaining two rows plus the total on page two. Repeated column headings were present on page two.
- Saved the corrected result through Microsoft Print to PDF and rendered both pages with Poppler for visual inspection. No leading blank/heading-only page, missing rows or clipped totals were observed.
- Downloaded all seven report sections for the full-month sample and rendered their first pages. Products, Bills, Credit, Drawer and Deleted bills had one page; Overview and Payments had two. No unwanted leading page was observed. Empty Credit/Deleted bills sections contained their ordinary headings.
- No physical Android printer was available. Its final paper output still requires device confirmation. The existing MPT-II 58 mm long-receipt limitation remains unverified; this change does not modify Bluetooth transport, cutting or paper feed.

This correction is local pending the next requested PR/release, alongside the separately committed payment-row switching correction.
