# Stock / Kitchen inventory validation

Reference: `Eromart_Stock_Management_Final_Aligned.html`, supplied by the user.
Scope confirmed as Stock / Kitchen inventory on 17 December 2026.

The eight inventory sections use the reference styles inside a dedicated Shadow
DOM workspace. Sidebar markup and styles are unchanged. The forms operate on
the register's existing records; reference demo records and reset controls are
not imported into the application.

## Appearance and responsive checks

- Compared computed font family, size, weight, line height, letter spacing,
  colors, padding, gaps, borders, radii, and shadows against the supplied HTML.
- Compared the new purchase dialog against the reference with no computed style
  differences in the inspected fields, labels, and controls.
- Checked overview widths 320, 360, 375, 390, 414, 430, 480, 540, 600, 650, 700,
  768, 800, 850, 900, 1024, 1100, 1150, 1280, 1366, 1440, 1536, and 1920.
  No page, header, card, or panel overflow remained.
- Checked the other seven sections at 320, 390, 768, 1280, and 1920 pixels.
  Wide tables scroll within their own containers.
- Checked dialogs at 320x568, 360x640, 390x844, 430x932, 650x500, 768x1024,
  1024x600, 1280x720, and 1920x1080. Dialogs fit within the viewport, with
  scrollable content and visible action footers.

## Functional checks

Used synthetic records in the localhost preview register.

- All eight sections, section switches, searches, filters, date ranges, item
  detail dialogs, and searchable item selection.
- Ingredient and finished item creation, recipe editing, stock locations,
  batch-specific counts, and wastage with overdraw rejection.
- Supplier editing, purchase line addition/removal, draft editing, approval,
  cancellation, direct receiving, and partial purchase receiving.
- Received 1.25 kg at INR 80.40/kg for INR 100.50. A separate partial receipt
  of 0.5 kg at INR 85.50/kg posted INR 42.75 while preserving the original
  purchase order's INR 81.50/kg price.
- Production of ten finished units into a second location and a real UPI sale
  of two units left eight there without consuming the ingredients twice.
- Transfer dispatch and destination receipt updated the correct locations.
- Expense creation and editing retained original full amounts and date periods
  instead of overwriting them with the selected period's allocated value.
- Six CSV exports downloaded and parsed with proper rows and delimiters.
- No browser console errors were observed during these checks. All 69 cached
  static assets returned HTTP 200.
- Purchase-order printing targets the selected document and includes A4 table
  styles. The final native browser print-preview check was interrupted by the
  user and remains unverified; no physical print job was submitted.

## Automated checks

- `npm test`: all 124 tests passed, including eleven new inventory tests.
- Module syntax checks: all 60 JavaScript modules passed.
- `git diff --check`: passed.

The new tests cover exact stock-unit conversion, fractional unit costs, partial
receiving, atomic validation failures, retry idempotency, draft purchase actions,
selected-batch counts and approvals, expired wastage, production and sales across
locations, expense editing, and count variance without double-counted loss.
Existing receipt snapshots and other open bills are preserved.
