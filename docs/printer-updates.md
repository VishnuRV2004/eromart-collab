# Updating the app while retaining printer setup

## Source baseline

This integration brings [PR #34](https://github.com/VishnuRV2004/eromart-collab/pull/34), by `amalnathkp13-boop`, onto main after the SaaS administrator changes. The printer baseline is commit `886dca5f1cdfdb0e944ec7dbdcc02041548a6020`.

The Bluetooth transport, receipt rasterization, ESC/POS bytes and print timing are retained from that baseline. The native bridge also retains main's account-server integration. No printer preference migration or reset is performed.

## What survives ordinary updates

The selected printer is stored per device at the WebView origin `https://appassets.androidplatform.net` under `eromart.bluetooth.printer`. Its JSON fields are `address`, `name`, `width` (`58 mm` or `80 mm`) and `cut` (boolean). Keep that key and format stable. Only the explicit printer controls should update or remove the choice.

Receipt heading, address, footer, language, billing, tenant login, cloud sync and register restore workflows do not own this setting. A register backup deliberately excludes the device printer. Restoring a backup must keep the receiving device's own printer rather than assign another shop's Bluetooth address.

`printer-compatibility.test.mjs` exercises legacy saved values and these workflows. It also guards Android application IDs and the WebView origin. `bluetooth-printer.test.mjs` covers byte generation, timing calculations and native bridge routing. Both run automatically in `npm test` and CI. The APK verifier checks that packaged web/native assets match the selected source commit.

## Before installing over the working APK

1. Record the installed app's application ID, version code and signing certificate, using the actual working APK or Android tooling on the configured phone.
2. Confirm that the new APK has the same application ID and signing certificate, and a higher version code. Use the existing signing key. The repository's permanent signing workflow verifies the expected certificate for release builds.
3. Install as an update over the existing application. Do not uninstall or clear app data/storage. Preserve Bluetooth pairing and Nearby devices permission.
4. Confirm the saved printer name, width and cut option are present without selecting them again; print a receipt and a kitchen ticket.

The original PR's CI artifact is a **debug test app** (`com.eromart.pos.debug`); the permanently signed release is `com.eromart.pos`. They have separate storage. Debug runner keys can also differ between builds. A register backup cannot transfer the printer setting between those sandboxes. If the installed APK's identity is unknown, do not claim that installing a new artifact preserves setup: identify it first and have the developer sign an update with its original key when needed. An APK alone cannot provide the private signing key.

## Physical printer verification still required

The source developer reports good short receipts on 58/80 mm paper and complete long receipts on two 80 mm models. A long (30-item) receipt on an **MPT-II 58 mm** printer lost its ending, including the total. The cause was not confirmed. This integration does not claim to fix it or silently adjust the working transport/timing.

Before merging to main (which automatically publishes a signed APK), physically verify:

- A 30-item receipt on the affected 58 mm model includes the final item, total, payment information and footer.
- Long 80 mm receipts, actual shop logos, rupee signs and Indian scripts remain complete.
- Dine-in unpaid bills and kitchen tickets reach the configured printer; salary slips/A4 reports use Android printing.
- A powered-off printer produces an error; manual retry prints once; out-of-paper recovery does not block subsequent receipts.
- Installing the update over the working APK retains the saved printer without reconnecting it.

Record the phone, printer model, APK version and outcomes. Software tests verify compatibility contracts and routing, not successful paper output or the signing identity of a user's unknown installed build.

## UPI amount QR integration

QRs are generated locally for the UPI allocation and included on the printed
bill when Print beside Shop UPI ID is enabled in Receipt printing. The renderer reconstructs generated QR SVG after sanitization; transport,
timing, selected device, width, feed and cut settings are unchanged. Independent
decoding passed on both 384-dot and 576-dot renderer output. Physical printer
and phone scanning are not yet verified. The MPT-II 58 mm long-receipt footer/tail
limitation remains open. See `upi-qr-review.md` for the baseline comparison and QA.

## Reports on receipt printers

In **Reports → Print**, choose a 2-inch (58 mm) or 3-inch (80 mm) roll. The default matches the paired printer width when one is saved. The matching roll prints to the saved Bluetooth printer. Other paper choices use the system print dialog. A4 and the PDF download remain available.

Print an Overview report that includes profit, then a Bills report with more than 30 rows, on both widths. Check that the report starts with the shop and date range, the last row is legible, and the roll advances far enough to tear off the report. Also check the Android print dialog fallback with each roll size. The MPT-II 58 mm limitation still requires a physical retest.
