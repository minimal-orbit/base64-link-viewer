"""Validate the runtime layout and create a Chrome Web Store ZIP."""
import json
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parents[1]
ext = root / 'extension'
manifest = json.loads((ext / 'manifest.json').read_text())
assert manifest['manifest_version'] == 3
version = manifest['version']
files = {'manifest.json', 'background.js', 'content.js', 'content.css', 'decode.js', 'popup.html', 'popup.css', 'popup.js'}
files.update(manifest['icons'].values())
files.update(f'_locales/{language}/messages.json' for language in ('en', 'ko'))
assert all((ext / name).is_file() for name in files)
assert set(p.relative_to(ext).as_posix() for p in ext.rglob('*') if p.is_file()) == files
messages = [json.loads((ext / f'_locales/{lang}/messages.json').read_text()) for lang in ('en','ko')]
assert messages[0].keys() == messages[1].keys()
assert all(len(m['extensionDescription']['message']) <= 132 for m in messages)
assert f'v{version}' in (ext / 'popup.html').read_text()
output = root / 'dist' / f'base64-link-viewer-{version}.zip'
output.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as z:
    for name in sorted(files):
        z.write(ext/name,name)
    z.write(root/'LICENSE','LICENSE')
with zipfile.ZipFile(output) as z:
    assert z.testzip() is None and 'manifest.json' in z.namelist()
print(output)
