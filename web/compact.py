"""Extract the already-skinned desktop mesh for a quick first frame."""
from array import array
from itertools import accumulate
import gzip
import struct
import sys


def compact_rig(data):
    raw=gzip.decompress(data)
    count,total,frames,coat,small,detail=struct.unpack_from('<6I',raw)
    offset=24
    fields=[]
    for stride in (6,3,4,8,4,8,2,6,6):
        fields.append((offset,stride))
        offset=(offset+count*stride+3)&~3
    delta=array('i',raw[offset:offset+4*total])
    if sys.byteorder!='little':
        delta.byteswap()
    indices=array('i',accumulate(delta))
    start=min(indices[coat:])
    assert start>0 and max(indices[:coat])<start and max(indices[coat:])<count
    # Both body resolution slots use the small coat until the dense one arrives.
    faces=indices[coat:coat+small]+indices[coat:]
    out=bytearray(struct.pack('<6I',count-start,len(faces),frames,small,small,detail))
    for base,stride in fields:
        out+=raw[base+start*stride:base+count*stride]
        out+=bytes(-len(out)%4)
    packed=array('i',[faces[0]-start])
    packed.extend(b-a for a,b in zip(faces,faces[1:]))
    if sys.byteorder!='little':
        packed.byteswap()
    out+=packed.tobytes()
    out+=raw[offset+4*total:]
    return gzip.compress(out,compresslevel=9,mtime=0)
