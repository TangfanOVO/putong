"""Assemble the local player for both hosts. Only the standard library is needed."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
from shutil import copyfile

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--site',action='store_true',help='Also build the public playground')
parser.add_argument('--harp-preview',type=Path,help='Write a standalone preview opening on the whitecoat')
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
for part in ['pup','muzzle','partners','effects','steering','rest','sound','gestures','desktop-player','preview-link']:
    marker='// '+part.upper().replace('-','_')
    assert script.count(marker)==1
    script=script.replace(marker,(here/(part+'.js')).read_text(encoding='utf-8'))
template=(here/'play.html').read_text(encoding='utf-8').replace('PLAYER_CODE',script)
template=template.replace('SEAL_LOGO','data:image/svg+xml;base64,'+packed('putong.svg'))
for label in ('spotted','harp'):
    template=template.replace(label.upper()+'_ICON','data:image/webp;base64,'+packed(label+'.webp'))
meta.update(harpAtlas='data:image/webp;base64,'+packed('harp-atlas.webp'),
            harpDirections='data:image/webp;base64,'+packed('harp-directions.webp'))
page=template.replace('STAGE_META',json.dumps(meta,ensure_ascii=False))
page=page.replace('STAGE_DATA',packed('rig.gz')).replace('THUMB_ATLAS',packed('atlas.webp'))
(out/'scene.html').write_bytes(page.encode('utf-8'))
print('Built',out/'scene.html')

if args.harp_preview:
    sample=page.replace("let chosenPet=new URLSearchParams(location.search).get('pet');",
                        "if(!location.hash)location.hash='play';let chosenPet='harp';")
    # Standalone whitecoat previews omit the download controls.
    sample=sample.replace('</style>','.systems,.support{display:none!important}</style>')
    args.harp_preview.write_bytes(sample.encode('utf-8'))

if args.site:
    from compact import compact_rig
    site=out/'site'
    (site/'assets').mkdir(exist_ok=True,parents=True)
    for name in ('rig.gz','atlas.webp','directions.webp','controls.webp','harp-atlas.webp','harp-directions.webp','harp-entry.webp','harp-controls.webp'):
        copyfile(assets/name,site/'assets'/('rig.bin' if name=='rig.gz' else name))
    rig=(assets/'rig.gz').read_bytes()
    starter=compact_rig(rig,(assets/'motions.bin').read_bytes())
    # The whitecoat shape changes independently of the base rig.
    version=hashlib.sha256(rig)
    for name in ('harp-atlas.webp','harp-directions.webp','harp-controls.webp','harp-entry.webp'):
        version.update((assets/name).read_bytes())
    revision=version.hexdigest()[:12]
    meta.update(harpAtlas='assets/harp-atlas.webp?v='+revision,harpDirections='assets/harp-directions.webp?v='+revision,
                directions=None,bound=None,revision=revision,coat='data:image/webp;base64,'+packed('coat.webp'))
    page=template.replace('STAGE_META',json.dumps(meta,ensure_ascii=False,separators=(',',':')))
    page=page.replace('STAGE_DATA',base64.b64encode(starter).decode('ascii'))
    page=page.replace('data:image/webp;base64,THUMB_ATLAS','assets/atlas.webp?v='+revision)
    page=page.replace('// HOSTED_PLAYER',(here/'site.js').read_text(encoding='utf-8'))
    page=page.replace('<div id="stage">','<img id="poster" alt="" src="data:image/webp;base64,'+packed('entry.webp')+'"><script>if(document.body.dataset.pet==="harp")document.getElementById("poster").src="assets/harp-entry.webp?v='+revision+'"</script><div id="stage">')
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
