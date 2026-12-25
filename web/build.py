"""Assemble the local player for both hosts. Only the standard library is needed."""
import argparse
import base64
import hashlib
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
    from compact import compact_rig
    site=out/'site'
    (site/'assets').mkdir(exist_ok=True,parents=True)
    # Independent, cacheable requests keep slow connections from blocking
    # the whole page. Keep the single file as a retry path.
    for name in ('rig.gz','atlas.webp','directions.webp'):
        copyfile(assets/name,site/'assets'/('rig.bin' if name=='rig.gz' else name))
    rig=(assets/'rig.gz').read_bytes()
    revision=hashlib.sha256(rig).hexdigest()[:12]
    rig=compact_rig(rig)
    parts=[]
    step=240*1024
    for i in range(0,len(rig),step):
        path=f'assets/start-{i//step:02}.bin'
        (site/path).write_bytes(rig[i:i+step])
        parts.append(path+'?v='+revision)
    meta['directions']=None
    meta['parts']=parts
    page=template.replace('STAGE_META',json.dumps(meta,ensure_ascii=False)).replace('STAGE_DATA','')
    page=page.replace('data:image/webp;base64,THUMB_ATLAS','assets/atlas.webp?v='+revision)
    page=page.replace('async function setup()', (here/'site.js').read_text(encoding='utf-8')+'\nasync function setup(full=false)')
    page=page.replace("(await fetch('assets/rig.bin')).body","await loadRig(full)")
    page=page.replace('const atlas=new Image();','const atlas=new Image();atlas.fetchPriority="low";')
    page=page.replace('await Promise.all([setup(),atlas.decode()]);',
                      """await setup();
   if(!renderGPU)await atlas.decode();
   else if(!navigator.connection?.saveData)
     setTimeout(()=>setup(true).then(repaint).catch(()=>{}),500);
   document.getElementById('poster').remove();""")
    page=page.replace('<div id="stage">','<img id="poster" alt="" src="data:image/webp;base64,'+packed('first.webp')+'"><div id="stage">')
    page=page.replace('</style>','''#poster{display:none;pointer-events:none}
.landing #poster{display:block;position:absolute;left:53%;top:42.8%;width:85%;max-width:818px;max-height:70%;object-fit:contain;transform:translate(-50%,-50%)}
.landing #status{top:auto;bottom:10%;text-align:center;white-space:nowrap}
body:has(#poster) #dotHint{visibility:hidden}
@media(max-width:740px){.landing #status{top:calc(37svh + 58px);bottom:auto}}
</style>''')
    releases='https://github.com/TangfanOVO/putong/releases/latest/download/Putong-'
    for button,filename in [('macGet','macOS-arm64.zip'),('winGet','Windows-x64.exe')]:
        placeholder=f'id="{button}" hidden href="#"'
        assert placeholder in page
        page=page.replace(placeholder,f'id="{button}" href="{releases}{filename}"')
    (site/'index.html').write_bytes(page.encode('utf-8'))
    (site/'.nojekyll').touch()
    print('Built',site/'index.html')
