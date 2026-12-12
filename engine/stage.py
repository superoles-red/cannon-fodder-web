"""Stage only browser runtime files from pinned Open Fodder submodules."""
from pathlib import Path
import hashlib
import json
import sys

source, out = [Path(arg) for arg in sys.argv[1:]]
files = {
    "Data/PCFormat/CFCOVER.DAT": source / "Data/PCFormat/CFCOVER.DAT",
    "Data/PCFormat/CANNON2.DAT": source / "Data/PCFormat/CANNON2.DAT",
    "Campaigns/PC Format.ofc": source / "Campaigns/PC Format.ofc",
    "Campaigns/Cannon Fodder.ofc": source / "Campaigns/Cannon Fodder.ofc",
    "Campaigns/Cannon Fodder 2.ofc": source / "Campaigns/Cannon Fodder 2.ofc",
    "openfodder.ini": Path(__file__).with_name("openfodder.ini"),
}
# Open Fodder supplies the CF1 RJP sound bank alongside its DOS backend.
for filename in ("JON.INS", "JON.SNG", "WARX1.INS", "WARX4.SNG"):
    files["Data/CF1Music/" + filename] = source / "Data" / "Dos_CD" / filename
for terrain in ("DES", "ICE", "INT", "JUN", "MOR"):
    for extension in ("INS", "SNG"):
        filename = f"{terrain}BASE.{extension}"
        files["Data/CF1Music/" + filename] = source / "Data" / "Dos_CD" / filename

runtime = out / "runtime"
hashes = {}
for name, file in sorted(files.items()):
    data = file.read_bytes()
    hashes[name] = hashlib.sha256(data).hexdigest()
    target = runtime / name
    if not target.is_file() or target.read_bytes() != data:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
for target in runtime.rglob("*"):
    if target.is_file() and target.relative_to(runtime).as_posix() not in files:
        target.unlink()
manifest = out / "manifest.json"
text = json.dumps(hashes, indent=2, sort_keys=True) + "\n"
if not manifest.is_file() or manifest.read_text() != text:
    manifest.write_text(text)
