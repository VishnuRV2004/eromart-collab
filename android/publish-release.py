"""Publish a checked signed build; never replace a previously published APK on retry."""

import json
from hashlib import sha256
import os
from pathlib import Path
import subprocess
import sys


def summarize(url):
    print(url)
    with Path(os.environ['GITHUB_STEP_SUMMARY']).open('a') as summary:
        summary.write(f'## Permanently signed Android app\n[Download and installation instructions]({url})\n\n'
                      'Future signed builds retain the signing certificate and application ID. '
                      'The first move from a debug preview uses a one-time backup and restore.\n')


def publish(folder):
    if os.environ.get('GITHUB_REF') != 'refs/heads/main':
        raise SystemExit('Public signed releases can only be published from main.')
    folder = Path(folder)
    repository = os.environ['GITHUB_REPOSITORY']
    version = os.environ['EROMART_VERSION_NAME']
    tag = 'android-signed-' + os.environ['EROMART_VERSION_CODE']
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    names = ('Eromart-POS-Android.apk', 'SHA256SUMS.txt', 'CERTIFICATE-SHA256.txt', 'BUILD-INFO.txt')
    existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repository,
                               '--json', 'url,targetCommitish,isDraft,assets'], capture_output=True, text=True)
    if existing.returncode == 0:
        release = json.loads(existing.stdout)
        if release['targetCommitish'] != commit:
            raise SystemExit('This release tag belongs to a different source revision.')
        if not release['isDraft']:
            assets = {asset['name']: asset for asset in release['assets']}
            certificate_digest = 'sha256:' + sha256((folder / 'CERTIFICATE-SHA256.txt').read_bytes()).hexdigest()
            if any(name not in assets or assets[name]['state'] != 'uploaded' for name in names):
                raise SystemExit('The existing published version is incomplete; manual repair is required.')
            if assets['CERTIFICATE-SHA256.txt'].get('digest') != certificate_digest:
                raise SystemExit('The existing version has a different signing certificate.')
            print('This version is already published; preserving its original APK.')
            summarize(release['url'])
            return release['url']
    else:
        subprocess.run(['gh', 'release', 'create', tag, '--repo', repository, '--draft',
                        '--target', commit, '--prerelease', '--latest=false',
                        '--title', f'Eromart POS signed Android {version}',
                        '--notes-file', str(folder / 'RELEASE-NOTES.md')], check=True)
    subprocess.run(['gh', 'release', 'upload', tag, *[str(folder / name) for name in names],
                    '--repo', repository, '--clobber'], check=True)
    uploaded = json.loads(subprocess.check_output(['gh', 'release', 'view', tag, '--repo', repository,
                                                   '--json', 'assets'], text=True))
    assets = {asset['name']: asset for asset in uploaded['assets']}
    for name in names:
        expected = 'sha256:' + sha256((folder / name).read_bytes()).hexdigest()
        if name not in assets or assets[name]['state'] != 'uploaded' or assets[name].get('digest') != expected:
            raise SystemExit(f'The release asset failed checksum verification: {name}')
    subprocess.run(['gh', 'release', 'edit', tag, '--repo', repository, '--draft=false',
                    '--prerelease', '--latest=false'], check=True)
    url = subprocess.check_output(['gh', 'release', 'view', tag, '--repo', repository, '--json', 'url',
                                   '--jq', '.url'], text=True).strip()
    summarize(url)


if __name__ == '__main__':
    publish(sys.argv[1])
