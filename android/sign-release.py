"""Sign an APK using a persistent CI secret without exposing the keystore to Gradle."""

import base64
from hashlib import sha256
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def sign(source, output):
    required = ('ANDROID_UPDATE_KEYSTORE_BASE64', 'ANDROID_UPDATE_KEYSTORE_PASSWORD',
                'ANDROID_UPDATE_CERT_SHA256', 'EROMART_VERSION_CODE', 'EROMART_VERSION_NAME')
    if missing := [name for name in required if not os.environ.get(name)]:
        raise SystemExit('Signing configuration is missing: ' + ', '.join(missing))
    expected = os.environ['ANDROID_UPDATE_CERT_SHA256'].strip().lower().replace(':', '')
    if not re.fullmatch(r'[0-9a-f]{64}', expected):
        raise SystemExit('The pinned signing certificate must be a SHA-256 digest.')
    sdk = os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT')
    if not sdk:
        raise SystemExit('The Android SDK location is missing.')
    tools = Path(sdk) / 'build-tools/36.0.0'
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    apk = output / 'Eromart-POS-Android.apk'
    with tempfile.TemporaryDirectory(prefix='eromart-signing-') as temporary:
        keystore = Path(temporary) / 'updates.p12'
        keystore.write_bytes(base64.b64decode(os.environ['ANDROID_UPDATE_KEYSTORE_BASE64'], validate=True))
        keystore.chmod(0o600)
        subprocess.run([str(tools / 'apksigner'), 'sign', '--ks', str(keystore),
                        '--ks-key-alias', 'eromart-updates',
                        '--ks-pass', 'env:ANDROID_UPDATE_KEYSTORE_PASSWORD',
                        '--key-pass', 'env:ANDROID_UPDATE_KEYSTORE_PASSWORD',
                        '--out', str(apk), str(source)], check=True)
    verification = subprocess.check_output([str(tools / 'apksigner'), 'verify', '--verbose',
                                            '--print-certs', str(apk)], text=True)
    certificates = re.findall(r'certificate SHA-256 digest:\s*([0-9a-fA-F]+)', verification)
    if len(certificates) != 1 or certificates[0].lower() != expected:
        raise SystemExit('Signing certificate changed. Refusing to publish an incompatible update.')
    badging = subprocess.check_output([str(tools / 'aapt'), 'dump', 'badging', str(apk)], text=True)
    package = re.search(r"package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'", badging)
    identity = ('com.eromart.pos', os.environ['EROMART_VERSION_CODE'], os.environ['EROMART_VERSION_NAME'])
    if not package or package.groups() != identity or 'application-debuggable' in badging:
        raise SystemExit('The release application ID, version, or debug flag is incorrect.')
    digest = sha256(apk.read_bytes()).hexdigest()
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    run = f"https://github.com/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
    (output / 'SHA256SUMS.txt').write_text(f'{digest}  {apk.name}\n')
    (output / 'CERTIFICATE-SHA256.txt').write_text(expected + '\n')
    (output / 'BUILD-INFO.txt').write_text(
        f'Eromart POS permanently signed Android app\nCommit: {commit}\nRun: {run}\n'
        f'Application ID: {identity[0]}\nVersion code: {identity[1]}\nVersion name: {identity[2]}\n'
        f'Certificate SHA256: {expected}\nRequires Android 8 or newer.\n')
    (output / 'RELEASE-NOTES.md').write_text(
        f'Permanently signed Android app, version {identity[2]} (code {identity[1]}).\n\n'
        f'Source: `{commit}`. [Build and checks]({run}).\n\n'
        'Download `Eromart-POS-Android.apk` onto an Android 8+ phone and open it to install. '
        'Later signed versions use the same application ID and certificate, so Android can install them as updates. '
        'Updates still require downloading the new APK and approving installation; there is no automatic updater.\n\n'
        'First transition from the older debug previews (`com.eromart.pos.debug`): this app installs alongside the preview. '
        'Download a backup from the old app, restore it in the new app, and verify your records. '
        'The old preview can stay installed during the transfer.\n\n'
        'Core register tasks work offline. Payroll, owner sync, and customer ordering require the configured server. '
        'No register data, PINs, or access keys are bundled in the APK.\n')
    print(f'Confirmed persistent certificate {expected}; {identity[0]} version {identity[1]}.')


if __name__ == '__main__':
    sign(sys.argv[1], sys.argv[2])
