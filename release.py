"""Generate the small public update manifest and checksums beside a release."""
import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import re
import zipfile

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory',type=Path)
parser.add_argument('notes',type=Path)
args=parser.parse_args()
files=args.directory
mac='Putong-macOS-arm64.zip'
win='Putong-Windows-x64.exe'
with zipfile.ZipFile(files/mac) as bundle:
    version=plistlib.loads(bundle.read('扑通.app/Contents/Info.plist'))['CFBundleShortVersionString']
if not re.fullmatch(r'[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}',version):
    raise SystemExit('Expected a three-part version')
lead=args.notes.read_text(encoding='utf-8').strip().split('\n\n')[0]
if not lead or len(lead)>320:
    raise SystemExit('Use a short, plain-text first paragraph')

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

release=dict(tag_name='v'+version,draft=False,prerelease=False,body=lead,assets=[
    dict(name=name,size=(files/name).stat().st_size,digest='sha256:'+digest(files/name))
    for name in (mac,win)])
manifest='Putong-update.json'
(files/manifest).write_text(json.dumps(release,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
names=[mac,win,'Putong-actions.gif','Putong-actions-HD.gif','Putong-Playground.html',manifest]
(files/'SHA256SUMS').write_bytes(''.join(digest(files/n)+'  '+n+'\n' for n in sorted(names)).encode('ascii'))
print(release['tag_name'],lead)
