# UPI QR review and checkout integration

## Supplied preview

The supplied `Eromart-UPI-QR-Preview-v3.zip` contains one APK, not a source checkout.
Its package is `com.eromart.pos.debug`, version `1.0.0-upi-qr-preview.3` (code 4).
It verifies cryptographically, but its signing certificate SHA-256 is
`141bf67d30402eac498f0e272c9eca8a702e8216e848b6d6ae2d45516df805bf`.
The released application uses `com.eromart.pos` and certificate
`1de74b39258a69ba648cbed16a799f2df23c2626a96f6b902e91a74475f601a5`.
This preview is a separate debug app, not an update APK for the installed release.

Against merged main `a975c388a1ee9c9abed8f35d25ff12899d082c7b`, normalized
bundled text differs only in app, billing model/theme/view, Bluetooth printer,
receipt and settings model/view/CSS files. Three QR/vendor files were added.
Every other bundled asset, including native bridge/CSS, matches main after line
ending normalization. This establishes the web baseline, not equivalence of
compiled Kotlin code. The latest payment-switching and report-pagination fixes
are present. Printer preferences, feed/cut settings and native transport are retained.

## Final workflow

- Configure Shop UPI ID in the existing Receipt printing form. The Print choice
  next to it controls receipt QR printing independently of checkout QR display.
  Disabling it removes QR from receipts and the live preview while retaining
  the saved UPI ID. Existing QR printing stays enabled unless explicitly disabled.
- Enter/select the UPI payment row. Its amount generates the QR automatically
  inside that row, without a new button, checkbox, or extra unpaid-bill screen.
- Cash 40 + UPI 60 generates a request for 60, not the bill total of 100.
  Edits regenerate it; a cleared/zero/invalid/overpaid UPI allocation has no QR.
- Save retains its existing recording behavior; Save & print includes the UPI
  amount QR on the bill. Generating a QR alone never settles or prints a bill.
  This is a local UPI payment URI, not bank verification. The cashier verifies
  payment in their UPI app. Printing itself does not confirm receipt of funds.
- Completed bills retain their saved UPI payee for reprints, and use their actual
  UPI tender amount. Cash/Card/Credit-only, gateway, deleted and refunded bills
  do not show payment QR codes.
- The supplied preview's automatic diversion of Save & print to an unpaid bill,
  generic unpaid-bill QR and QR for credit balances were intentionally not imported.
- Zero discount in the payment summary displays without a subtraction sign.

## Verification

290 automated tests pass. Added coverage exercises split amounts, switches,
invalid/missing payees, decimal precision, no settlement on QR generation,
printed amount/payee consistency, and receipt settings retention.

Browser checks at 390 px: initially blank tenders; UPI 30 generates QR 30;
Card selection clears the automatic UPI allocation and QR; Cash 10 + UPI 20
generates QR 20; Save returns to a fresh empty bill. Receipt preview/save works.
New UPI strings are bundled for every offered language.

An independent ZXing decoder recovered the expected payee and amount from both
screen/print SVG sizes and from `receiptPictures`' actual 384-dot (58 mm) and
576-dot (80 mm) raster images. No payment or Bluetooth connection was attempted.

Printer modification is restricted to reconstructing trusted generated QR SVG
after removing arbitrary SVG from print HTML. ESC/POS bytes, chunking, timing,
paper feed, cut settings, storage keys, Kotlin, bridge and application identity
are unchanged. Physical scan/print testing remains required. The existing MPT-II
58 mm long-receipt footer/tail issue remains unverified on hardware.

Receipt QR preference: browser verified that unchecking Print beside Shop UPI ID
removes the QR from live preview, and Save print settings persists the choice.
Automated coverage verifies printed receipts omit it while checkout still generates it.
