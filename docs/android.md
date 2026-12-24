# Android build and release

## How it works

`android/` is a small Kotlin app that shows the register in Android System WebView. The build copies `app/` into the APK, so the desktop and Android versions share one codebase. Rebuild the APK after changing anything in `app/`.

| File | Purpose |
| --- | --- |
| `MainActivity.kt` | Window, Back button, links and file prompts |
| `WebAssets.kt` | Serves the bundled register at a private HTTPS origin |
| `WebBridge.kt`, `assets/native/bridge.js` | Connect printing, downloads and backup folders to Android |
| `BluetoothPrinter.kt` | Sends receipts to a paired Bluetooth thermal printer |
| `assets/native/app.css` | Bottom tab bar and bill shortcut for small screens |

The register code checks `window.eromartAndroid` in the few places where Android differs.

Do not change the origin in `WebAssets.kt` or the application ID `com.eromart.pos` after release. Bills are stored against both, and a change would make existing bills unreachable.

## Build

### Install the permanently signed app

Use the **Eromart POS signed Android** releases on the repository's
[Releases page](https://github.com/VishnuRV2004/eromart-collab/releases).
Download `Eromart-POS-Android.apk` onto an Android 8+ phone and open it.
Android may ask you to allow installation from that browser or file manager.
Core register tasks work offline; Payroll, owner sync, and customer ordering
still require the configured server.

The **Android APK** workflow tests every applicable push and pull request.
After its checks pass, pushes to `main` and explicit **Run workflow** requests
also build the permanent app and verify its signing certificate. Runs on `main`
publish a signed release; manual builds on other branches provide signed
artifacts for testing. Pull-request jobs never receive the signing key. Choose
`main` for published builds containing merged changes.

The permanent app keeps application ID `com.eromart.pos`, the existing WebView
origin, and the same signing certificate. Its version code is `100000` plus the
Android workflow's run number, and its displayed version is `1.0.<run number>`.
Keep the workflow and its run numbering intact. Every new run gets a higher
version; retrying a run preserves the original published package.

For later versions, download the new signed APK and approve **Update**. Android
retains the app's storage; the application must also preserve compatible data
migrations. This workflow does not add automatic downloads or background app
installation. Keep regular register backups.

#### First transition from the old previews

The earlier previews use `com.eromart.pos.debug` and had temporary signing keys.
The permanent app installs alongside them. Download a backup from the old app,
restore it in the new app, and verify your records. The old preview can remain
installed throughout this transfer. After that one-time transfer, use signed
`Eromart-POS-Android.apk` releases for updates.

#### Permanent key storage

The key is generated once outside the repository. GitHub stores its PKCS12
keystore as secret `ANDROID_UPDATE_KEYSTORE_BASE64` and its password as secret
`ANDROID_UPDATE_KEYSTORE_PASSWORD`. Public repository variable
`ANDROID_UPDATE_CERT_SHA256` pins the expected certificate fingerprint.
The signing alias is `eromart-updates`.

The workflow never generates a replacement key or falls back to a debug key.
Missing credentials or a different signing certificate stop publication.
The key is decoded only into a temporary signing directory, removed afterward,
and never passed into Gradle, uploaded as an artifact, or committed. Keep the
private keystore and password backup in a secure location outside GitHub so
the same identity can be restored if repository secrets are lost.

### Temporary CI previews

The **Android APK** workflow builds the selected revision on GitHub, so Android
Studio and the SDK are not needed on your own computer. It runs on register or
Android changes in pushes and pull requests. After the workflow reaches the
default branch, **Actions → Android APK → Run workflow** also supports a manual
build of a selected branch.

Open a successful run and download **Eromart-Android-APK-<run number>-<attempt>** under
**Artifacts** while signed in to GitHub. Extract the ZIP and open
`Eromart-POS-Android-debug.apk` on an Android 8+ phone to install it. Android may
ask you to allow installation from the browser or file manager used to open it.
The package also contains its SHA-256 checksum and source commit information.
Artifacts are retained for 30 days.

Each APK includes the module changes in that run's commit. An unmerged module
change is included only when building a branch that contains it. The workflow
runs the register tests, Android debug lint, signature verification, and a
byte-for-byte check of the bundled register files before uploading the APK.

This is a debug test build with application ID `com.eromart.pos.debug`, separate
from the release register. Its data starts separately from the computer's
browser data. Use **Settings → Backup and restore** to transfer a register.
GitHub runners generate a debug signing key for each fresh build environment;
another runner's test APK may therefore be incompatible with the installed test app.
If printer setup must be retained, do not uninstall or clear data to get around that
mismatch: register backups exclude the saved printer. Identify the installed APK
and have the developer sign a compatible update using its original key. Permanently
signed releases support later updates within their own application ID and certificate;
switching from the debug app to the release app is a separate data migration.
See [printer update compatibility](printer-updates.md).

### Build on your computer

Install JDK 17 or newer and the Android SDK (platform 36). Set `JAVA_HOME` and `ANDROID_HOME`, then run from `android/`:

```
gradlew assembleDebug
gradlew installDebug
```

The debug app installs beside the release app as a separate register with its own data.

## Release

Create `android/keystore.properties`, which Git ignores:

```
storeFile=eromart-release.jks
storePassword=...
keyAlias=eromart
keyPassword=...
```

For local signed builds, use the existing permanent key and pass increasing
`-PeromartVersionCode=...` and `-PeromartVersionName=...` properties when running
`gradlew assembleRelease` or `gradlew bundleRelease`. These properties override
the development defaults. Do not use a version code lower than an installed
signed release.

Keep the keystore and its password in a safe place. Android only installs an update signed with the same key. Without it, users must uninstall the app, which deletes their bills.

## Owner sync and customer orders

The Android app has no server of its own. Enter your HTTPS server under **Settings → Owner sync**, and start that server with this origin allowed:

```
EROMART_REGISTER_ORIGIN=https://appassets.androidplatform.net
```

Separate several origins with commas. The owner, staff and shop pages open in the browser from that server.

## Printing

### Bluetooth receipt printer

**Hardware verification pending:** the source developer reports truncated long receipts on an MPT-II 58 mm printer. Preserve the saved setup and printer implementation during unrelated app corrections; see [printer update compatibility and release checks](printer-updates.md).

The app prints directly to 58 mm and 80 mm ESC/POS printers over Bluetooth Classic (Serial Port Profile).

1. Switch the printer on and pair it in Android's Bluetooth settings. The PIN is usually `0000` or `1234`.
2. In **Receipt printing** (or **Settings → Receipt printing**), choose **Connect printer** and pick it.
3. Check the paper width and print a test receipt.
4. If the receipt tears through its last line, choose more **Blank paper after receipt**. If too much paper is left, choose less. The default is 25 mm. Leave **Cut paper** off on printers without a cutter, such as the MPT-III.

From then on, bills, kitchen tickets, estimates and other receipts on 58 mm or 80 mm paper print without a dialog. If the printer cannot be reached, the app offers to try again or open Android's print dialog. The chosen printer is stored on the phone, not in register backups.

`app/bluetooth-printer.mjs` draws each receipt as a black-and-white picture, so ₹, Indian scripts and the shop logo print on printers without those fonts. `BluetoothPrinter.kt` only sends the finished bytes. Bluetooth Low Energy-only, USB and Wi-Fi printers are not supported here.

### Android print dialog

A4 pages and reports, and all receipts when no Bluetooth printer is connected, go to Android's print dialog, which includes **Save as PDF**. Choose the matching paper size in the dialog.
