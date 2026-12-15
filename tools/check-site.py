"""Validate the static entry point and the published asset manifest for both campaigns."""
from base64 import b64encode
from hashlib import sha256
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import re

WEB = Path(__file__).resolve().parents[1] / 'web'


class LocalFiles(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.resources = set()

    def handle_starttag(self, tag, attributes):
        names = [k for k, _ in attributes]
        assert len(names) == len(set(names)), f'Duplicate attribute on {tag}'
        for key, value in attributes:
            if key == 'id':
                assert value not in self.ids, f'Duplicate id {value}'
                self.ids.add(value)
            if key in ('href', 'src') and value and ':' not in value:
                self.resources.add(value)
                assert (WEB / urlsplit(value).path).is_file(), f'Missing {value}'


page = LocalFiles()
page.feed((WEB / 'index.html').read_text())
assert (WEB / 'panel.woff').read_bytes()[:4] == b'wOFF', 'Missing panel font'
engine = WEB / 'engine'
assert (engine / 'OpenFodder.wasm').read_bytes()[:8] == b'\0asm\1\0\0\0'
for name in ('title.png', 'briefing-frame.png', 'icon-192.png', 'icon-512.png'):
    assert (WEB / name).read_bytes().startswith(b'\x89PNG'), f'Missing original artwork {name}'
loader = (engine / 'OpenFodder.js').read_text()
assets = (engine / 'OpenFodder.data').read_bytes()
for name in ('CFCOVER.DAT', 'CANNON2.DAT', 'Cannon Fodder.ofc', 'Cannon Fodder 2.ofc', 'PC Format.ofc'):
    assert name in loader, f'Missing demo or campaign manifest entry {name}'
assert 'CF_ENG.DAT' not in loader, 'Retail archive included in preload manifest'
assert b'\x6f\x15\x00\x00\x09INT26.VOC' not in assets, 'Retail archive embedded in demo package'
assert not any(p.name.lower() == 'cf_eng.dat' or p.suffix.lower() in ('.exe', '.zip', '.smp', '.amf') for p in WEB.rglob('*'))
for hook in ('CFPad.present', 'CFRun.checkpointDue', 'CFPhone.skipRequested', 'CFPad.frame', 'CFPad.poll', 'CFPad.terrain', 'CFPhone.scene', 'CFPhone.filesShow', 'CFPhone.plan',
             'CFRun.boot', 'CFRun.checkpoint', 'CFRun.begin', 'CFRun.tick', 'CFRun.sealVictory', 'CFRun.won', 'CFRun.result'):
    assert hook in loader, f'Browser bridge missing {hook}'
assert '/Users/' not in loader and '/private/tmp/' not in loader, 'Absolute build path'
worker_path = WEB / 'sw.js'
worker = worker_path.read_text()
version = re.search(r"const version = '([0-9]+)'", worker).group(1)
assert f'data-build="{version}"' in (WEB / 'index.html').read_text(), 'Release number mismatch'
files = re.findall(r"^  '([^']+)': '[^']*'", worker, re.M)
assert len(set(files)) == len(files)
for asset in page.resources | {'index.html', 'engine/OpenFodder.wasm?v='+version, 'engine/OpenFodder.js?v='+version, 'engine/OpenFodder.data?v='+version}:
    assert asset in files, f'Missing offline entry for {asset}'
stamped = worker
for item in files:
    path = WEB / urlsplit(item).path
    assert path.is_file() and WEB in path.resolve().parents and 'campaigns' not in path.parts
    digest = b64encode(sha256(path.read_bytes()).digest()).decode()
    stamped = re.sub(r"^  '"+re.escape(item)+r"': '[^']*'", f"  '{item}': '{digest}'",stamped,flags=re.M)
fingerprint = sha256(stamped.split('const files = {')[1].split('};')[0].encode()).hexdigest()[:12]
stamped = re.sub(r"version \+ '-[0-9a-f]{12}'",f"version + '-{fingerprint}'",stamped)
if '--stamp' in sys.argv:
    worker_path.write_text(stamped)
else:
    assert stamped == worker, 'Run python3 tools/check-site.py --stamp after changing web assets'
packages = list((WEB / 'campaigns').iterdir())
assert packages, 'Missing direct-play package'
for packet in packages:
    assert re.fullmatch(r'[0-9a-f]{32}\.bin', packet.name), f'Unexpected campaign file {packet.name}'
    assert packet.stat().st_size == 1204791 + 12 + 16, 'Invalid sealed campaign size'
for file in WEB.rglob('*'):
    if file.is_file() and file.suffix in ('.html', '.js', '.css', '.txt'):
        assert not re.search(rb'#play=[A-Za-z0-9_-]{43}', file.read_bytes()), 'Private URL in published site'
assert (engine / 'licenses' / 'COPYING').is_file()
for path in sorted(engine.glob('OpenFodder.*')):
    print(f'{sha256(path.read_bytes()).hexdigest()}  {path.name}')
