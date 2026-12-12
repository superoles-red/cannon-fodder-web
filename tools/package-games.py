"""Create private, deterministic, uncompressed ZIPs from the two PC CD sets.

Arguments: first game directory, extracted second game directory, unmodified
second game title frame (PNG), output folder. Never include executable files.
"""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

first, second, title, output = map(Path, sys.argv[1:])
web = Path(__file__).resolve().parents[1] / 'web'
if web.resolve() in (output.resolve(), *output.resolve().parents):
    raise ValueError('Keep personal games outside the site')
second_files = ('CF_ENG.DAT BIRD.SMP DIE1.SMP DIE2.SMP DIE3.SMP DUCK.SMP ENGINE.SMP '
                'EXPLOSN.SMP GAMEOVER.AMF GRENADE.SMP GUN.SMP HELI.SMP HELIANIM.AMF '
                'LOADER.AMF MENU.AMF MGUN.SMP MISSILE.SMP ROOK.SMP SHEEP.SMP TITLE.AMF '
                'WINLEVEL.AMF WINZONE.AMF').split()
profiles = {}
output.mkdir(parents=True, exist_ok=True)
for part, directory, names in [(1, first, ['CF_ENG.DAT']), (2, second, second_files)]:
    package = BytesIO()
    files = {}
    with ZipFile(package, 'w') as archive:
        for name in names + (['title.png'] if part == 2 else []):
            data = (title if name == 'title.png' else directory / name).read_bytes()
            info = ZipInfo(name)
            info.create_system = 3
            archive.writestr(info, data)
            files[name] = [package.tell() - len(data), len(data)]
    data = package.getvalue()
    digest = sha256(data).hexdigest()
    campaign = 'Cannon Fodder' if part == 1 else 'Cannon Fodder 2'
    profiles[part] = dict(name=campaign, size=len(data), sha256=digest, files=files)
    target = output / (campaign + '.zip')
    if not target.exists():
        with target.open('xb') as f:
            f.write(data)
        target.chmod(0o600)
    elif target.read_bytes() != data:
        raise ValueError('A different package exists at ' + str(target))
    print(digest, target)
# Only the hash and byte ranges enter the public repository. The web loader
# checks the complete file before reading any known entry by offset.
(web / 'packages.js').write_text('globalThis.CFPackages = ' + json.dumps(profiles, indent=2) + ';\n')
