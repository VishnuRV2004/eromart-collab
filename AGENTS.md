# Printer compatibility during app corrections

The Android Bluetooth printer integration comes from `amalnathkp13-boop`'s PR #34, source commit `886dca5f1cdfdb0e944ec7dbdcc02041548a6020`. Preserve this integration while making unrelated UI, SaaS, billing or module corrections.

- Preserve the device-local `eromart.bluetooth.printer` key and its `{address, name, width, cut}` fields. Do not namespace it by user/tenant, initialize it with defaults, clear it at startup/sign-out, or copy it into tenant cloud data or register backups.
- Preserve Android application IDs, the WebView origin `https://appassets.androidplatform.net`, and the existing signing identity for updates. Never solve an installation mismatch by instructing users to uninstall or clear data when their setup must be retained.
- Treat `app/bluetooth-printer.mjs`, `BluetoothPrinter.kt`, native bridge printer methods, Bluetooth permissions, print routing and the settings panel as printer integration boundaries. Unrelated corrections must leave transport, byte format, print pacing and device preferences intact.
- Run `npm test`; printer compatibility tests exercise saved settings across receipt edits, cloud sync, backup restore and account changes. Android CI also builds/lints the APK and checks bundled assets against source.
- If a requested correction changes printing itself, document it explicitly and repeat physical printer checks. Automated green checks do not prove that a real printer received every row.
- The source developer reports incomplete long receipts on an MPT-II 58 mm printer. Keep this known limitation visible in PR/release notes until a physical retest confirms it is resolved; see `docs/printer-updates.md` before publishing an integrated build.
