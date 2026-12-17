# Android build and release

## How it works

`android/` is a small Kotlin app that shows the register in Android System WebView. The build copies `app/` into the APK, so the desktop and Android versions share one codebase. Rebuild the APK after changing anything in `app/`.

| File | Purpose |
| --- | --- |
| `MainActivity.kt` | Window, Back button, links and file prompts |
| `WebAssets.kt` | Serves the bundled register at a private HTTPS origin |
| `WebBridge.kt`, `assets/native/bridge.js` | Connect printing, downloads and backup folders to Android |
| `assets/native/app.css` | Bottom tab bar and bill shortcut for small screens |

The register code checks `window.eromartAndroid` in the few places where Android differs.

Do not change the origin in `WebAssets.kt` or the application ID `com.eromart.pos` after release. Bills are stored against both, and a change would make existing bills unreachable.

## Build

### Download a test APK from GitHub

The **Android APK** workflow builds the selected revision on GitHub, so Android
Studio and the SDK are not needed on your own computer. It runs on register or
Android changes in pushes and pull requests. After the workflow reaches the
default branch, **Actions → Android APK → Run workflow** also supports a manual
build of a selected branch.

Open a successful run and download **Eromart-Android-APK-<run number>** under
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
future test APKs may require reinstalling, so keep a backup before updating.
Production updates require the persistent release signing key described below.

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

Raise `versionCode` and `versionName` in `android/app/build.gradle.kts`, then run `gradlew assembleRelease` for an APK or `gradlew bundleRelease` for Google Play.

Keep the keystore and its password in a safe place. Android only installs an update signed with the same key. Without it, users must uninstall the app, which deletes their bills.

## Owner sync and customer orders

The Android app has no server of its own. Enter your HTTPS server under **Settings → Owner sync**, and start that server with this origin allowed:

```
EROMART_REGISTER_ORIGIN=https://appassets.androidplatform.net
```

Separate several origins with commas. The owner, staff and shop pages open in the browser from that server.

## Printing

Receipts and reports go to Android's print dialog, which includes **Save as PDF**. A thermal printer needs its maker's print service app. Choose the matching paper size in the dialog.
