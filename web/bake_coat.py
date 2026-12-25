"""Optional rebuild of the small cylindrical coat texture from rig.gz.
Only needed when changing the seal model. Requires cwebp on PATH.
"""
from pathlib import Path
import gzip
import math
import struct
import subprocess

assets=Path(__file__).resolve().parent/'assets'
raw=gzip.decompress((assets/'rig.gz').read_bytes())
n=struct.unpack_from('<I',raw)[0]
w,h=288,352
sums=[[0,0,0,0] for _ in range(w*h)]
for i in range(n):
    r,g,b,part=struct.unpack_from('<4B',raw,24+n*9+4*i)
    if part:break
    x,y,z=(p/13000 for p in struct.unpack_from('<3h',raw,24+6*i))
    u=(x+2.2)/4.2*w-.5
    t=min(1,max(0,(-x-.5)/1.4))
    center=.76-.62*t*t*(3-2*t)
    v=(math.atan2(z-center,y)/math.tau+.5)*h-.5
    for row in [math.floor(v),math.floor(v)+1]:
        for col in [math.floor(u),math.floor(u)+1]:
            value=sums[(row%h)*w+col]
            weight=(1-abs(v-row))*(1-abs(u-col))
            for k,c in enumerate((r,g,b,1)):
                value[k]+=c*weight
pixels=[bytes(round(c/v[3]) for c in v[:3]) if v[3] else None for v in sums]
# Extend the edge samples around the nose and tail through unused texels.
for row in range(h):
    for span in [range(w),reversed(range(w))]:
        prev=None
        for col in span:
            i=row*w+col
            if pixels[i] is None:pixels[i]=prev
            prev=pixels[i]
ppm=f'P6\n{w} {h}\n255\n'.encode()+b''.join(pixels)
subprocess.run(['cwebp','-quiet','-q','66','-m','6','-o',str(assets/'coat.webp'),'--','-'],input=ppm,check=True)
