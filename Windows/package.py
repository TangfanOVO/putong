"""Stage x64 WebView2 and the offline player, then pack only redistributable files."""
import argparse
import hashlib
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile

here=Path(__file__).resolve().parent
root=here.parent
scene=root/'dist'/'scene.html'
sdk_files=['lib/net462/Microsoft.Web.WebView2.Core.dll',
           'lib/net462/Microsoft.Web.WebView2.Wpf.dll',
           'runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt']
sdk_sha256='911a472128c82ac8baa0c486c23342cc9dd6e7dc50d754e676726642ca065c60'
parser=argparse.ArgumentParser()
parser.add_argument('stage',type=Path)
parser.add_argument('--prepare',type=Path,metavar='WEBVIEW2_NUPKG')
args=parser.parse_args()
stage=args.stage
if args.prepare:
    if hashlib.sha256(args.prepare.read_bytes()).hexdigest()!=sdk_sha256:
        raise SystemExit('需要 Microsoft.Web.WebView2 1.0.3650.58 原版 NuGet 包')
    stage.mkdir(parents=True,exist_ok=True)
    with ZipFile(args.prepare) as archive:
        for name in sdk_files:
            dest=Path(name).name if name.endswith('.dll') else 'WebView2-'+name
            (stage/dest).write_bytes(archive.read(name))
    for f in [*here.glob('*.cs'),here/'build.cmd',here/'Putong.manifest',here/'Putong.ico']:
        copyfile(f,stage/f.name)
    copyfile(scene,stage/'scene.html')
    for name in ('LICENSE','CREDITS.md'):
        copyfile(root/name,stage/name)
else:
    binary=stage/'Putong.exe'
    if scene.read_bytes() not in binary.read_bytes():
        raise SystemExit('Windows 内置试玩页未同步')
    copyfile(binary,root/'dist'/'Putong-Windows-x64.exe')
