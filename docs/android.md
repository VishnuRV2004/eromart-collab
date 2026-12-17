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
