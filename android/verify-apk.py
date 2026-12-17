"""Fail a build if its APK contains stale or missing register assets."""

import fnmatch
from pathlib import Path
import sys
from zipfile import ZipFile


def verify(apk_path):
    root = Path(__file__).resolve().parent.parent
    excluded = ('owner.*', 'operations.*', 'shop.*', 'sw.js', 'manifest.webmanifest')
    expected = {
        f'assets/web/{path.relative_to(root / "app").as_posix()}': path
        for path in (root / 'app').rglob('*')
        if path.is_file() and not any(fnmatch.fnmatch(path.name, pattern) for pattern in excluded)
    }
    expected.update({
        f'assets/native/{name}': root / 'android/app/src/main/assets/native' / name
        for name in ('bridge.js', 'app.css')
    })
    errors = []
    with ZipFile(apk_path) as apk:
        entries = set(apk.namelist())
        for name, source in expected.items():
            if name not in entries:
                errors.append(f'Missing: {name}')
            elif apk.read(name) != source.read_bytes():
                errors.append(f'Stale or modified: {name}')
        if not {'AndroidManifest.xml', 'classes.dex'}.issubset(entries):
            errors.append('The APK is missing its Android manifest or compiled application.')
        unexpected = {
            name for name in entries
            if name.startswith(('assets/web/', 'assets/native/')) and not name.endswith('/')
        } - expected.keys()
        errors.extend(f'Unexpected asset: {name}' for name in sorted(unexpected))
    if errors:
        raise SystemExit('\n'.join(errors))
    print(f'Verified {len(expected)} bundled files against the selected commit.')


if __name__ == '__main__':
    verify(sys.argv[1])
