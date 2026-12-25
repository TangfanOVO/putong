"""Assemble the local player for both hosts. Only the standard library is needed."""
import base64
import json
from pathlib import Path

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
page=(here/'play.html').read_text(encoding='utf-8')
page=page.replace('PLAYER_CODE',script).replace('STAGE_META',json.dumps(meta,ensure_ascii=False))
page=page.replace('STAGE_DATA',packed('rig.gz')).replace('THUMB_ATLAS',packed('atlas.webp'))
page=page.replace('SEAL_LOGO','data:image/svg+xml;base64,'+packed('putong.svg'))
(out/'scene.html').write_bytes(page.encode('utf-8'))
print('Built',out/'scene.html')
