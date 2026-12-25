"""Assemble the local player for both hosts. Only the standard library is needed."""
import argparse
import base64
import json
from pathlib import Path
from shutil import copyfile

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--site',action='store_true',help='Also build the public playground')
args=parser.parse_args()

here=Path(__file__).resolve().parent
assets=here/'assets'
out=here.parent/'dist'
out.mkdir(exist_ok=True)
def packed(name):
    return base64.b64encode((assets/name).read_bytes()).decode('ascii')

meta=json.loads((assets/'scene.json').read_text(encoding='utf-8'))
meta=dict(crest=meta['crest'],thumbYaw=meta['thumbYaw'],directions=packed('directions.webp'),
          bound=packed('motions.bin'),clips=meta['clips'],bones=meta['bones'])
assert len(meta['clips'])==17
script=(here/'play.js').read_text(encoding='utf-8')
script=script.replace('SHADER_TEXT',(here/'surface.glsl').read_text(encoding='utf-8'))
for part in ['effects','sound','gestures','desktop-player','preview-link']:
    marker='// '+part.upper().replace('-','_')
    assert script.count(marker)==1
    script=script.replace(marker,(here/(part+'.js')).read_text(encoding='utf-8'))
template=(here/'play.html').read_text(encoding='utf-8').replace('PLAYER_CODE',script)
template=template.replace('SEAL_LOGO','data:image/svg+xml;base64,'+packed('putong.svg'))
page=template.replace('STAGE_META',json.dumps(meta,ensure_ascii=False))
page=page.replace('STAGE_DATA',packed('rig.gz')).replace('THUMB_ATLAS',packed('atlas.webp'))
(out/'scene.html').write_bytes(page.encode('utf-8'))
print('Built',out/'scene.html')

if args.site:
    site=out/'site'
    (site/'assets').mkdir(exist_ok=True,parents=True)
    # Keep compressed bytes intact even on hosts that auto-decode .gz files.
    for name in ('rig.gz','atlas.webp','directions.webp'):
        copyfile(assets/name,site/'assets'/('rig.bin' if name=='rig.gz' else name))
    meta['directions']=None
    page=template.replace('STAGE_META',json.dumps(meta,ensure_ascii=False)).replace('STAGE_DATA','')
    page=page.replace('data:image/webp;base64,THUMB_ATLAS','assets/atlas.webp')
    releases='https://github.com/TangfanOVO/putong/releases/latest/download/Putong-'
    for button,filename in [('macGet','macOS-arm64.zip'),('winGet','Windows-x64.exe')]:
        placeholder=f'id="{button}" hidden href="#"'
        assert placeholder in page
        page=page.replace(placeholder,f'id="{button}" href="{releases}{filename}"')
    (site/'index.html').write_bytes(page.encode('utf-8'))
    (site/'.nojekyll').touch()
    print('Built',site/'index.html')
