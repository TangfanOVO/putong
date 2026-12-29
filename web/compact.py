"""Build the embedded starter model from the same skinned seal as the desktop.
No artist files or external libraries are required for a web build.
"""
import gzip
from itertools import accumulate
from collections import defaultdict
import struct

FIELDS=('3h','3b','4B','4h','4B','4H','H','3h','3h')


def quantize(value,step):
    return round(value/step)*step


def compact_rig(data,walk):
    raw=gzip.decompress(data)
    count,total,frames,coat,small,detail=struct.unpack_from('<6I',raw)
    offset=24
    fields=[]
    for fmt in FIELDS:
        field=struct.Struct('<'+fmt)
        fields.append((field,offset))
        offset=(offset+count*field.size+3)&~3
    # The desktop coat and the detailed coat share eyes, mouth and flippers.
    index=accumulate(x[0] for x in struct.iter_unpack('<i',raw[offset:offset+4*total]))
    kept=[v for i,v in enumerate(index) if i>=coat]
    offset+=total*4
    groups=defaultdict(list)
    start=-1
    for i in sorted(set(kept)):
        p,n,color,face,joints,weights,last,rounding,normal=[
            fmt.unpack_from(raw,start+i*fmt.size) for fmt,start in fields]
        tag=color[3]
        # Preserve muzzle, eyelids and the slender whiskers at finer spacing.
        cell=(.034 if p[0]>18500 and p[2]>5400 else .090,.025,0,.017,.071,.009)[tag]
        # Keep the lash line round and the closed lip seam intact in the
        # first frame. Spend the extra samples only on the central face.
        if tag==1:
            cell=.019
        if tag==0 and p[0]>22400 and abs(p[1])<2840 and 8220<p[2]<11250:
            cell=.016
        if tag==3 and p[0]>22800 and p[2]<10600:
            cell=.005
        if tag==5:
            # Closed mouth rows almost coincide. Preserve their order so
            # opening the jaw can reveal the tongue on the first frame.
            voxel=(i,)
        elif tag==2:
            # The whisker tubes have six vertices per ring between the tips.
            # Retain their path with fewer rings and a triangular cross-section.
            if start<0:start=i
            k=i-start
            if k>=104:
                strand,k=divmod(k-104,86)
                origin=start+104+strand*86
                end=85
            else:
                origin=start
                end=103
            voxel=(origin,(k-1)//12,(k-1)%6//2) if 0<k<end else (i,)
        else:
            start=-1
            voxel=tuple(round(x/(13000*cell)) for x in p)
        groups[tag,voxel].append((i,p,n,color,face,joints,weights,last,rounding,normal))

    vertices=[]
    remap={}
    for (tag,_),rows in groups.items():
        def mean(field,step):
            return tuple(quantize(sum(col)/len(rows),step) for col in zip(*(row[field] for row in rows)))
        influence=defaultdict(int)
        for i,_,_,_,_,j,w,last,_,_ in rows:
            remap[i]=len(vertices)
            for bone,amount in zip((*j,last[0]//2048),(*w,last[0]%2048)):
                influence[bone]+=amount
        ids=sorted(influence,key=influence.get,reverse=True)[:4]
        weights=[quantize(influence[j]/len(rows),32) for j in ids]
        # Use the original units so every buffer goes through one skinning shader.
        n=tuple(max(-127,min(127,x)) for x in mean(2,8 if tag!=2 else 256))
        color=tuple(min(255,c) for c in mean(3,8)[:3])+(tag,)
        expr=mean(4,1 if tag==5 else 16)
        vertices.append((mean(1,1 if tag==5 else 4 if tag==2 else 16),n,color,expr[:3]+(int(any(r[4][3] for r in rows)),),
                         tuple((ids+[0]*4)[:4]),tuple((weights+[0]*4)[:4]),(0,),mean(8,64),mean(9,512)))
    def faces(begin,end):
        seen=set()
        for k in range(begin,end,3):
            face=tuple(remap[x] for x in kept[k:k+3])
            if len(set(face))==3:
                # No face culling. Sort neighbouring vertices for smaller deltas.
                seen.add(tuple(sorted(face)))
        return [idx for face in sorted(seen) for idx in face]
    skin=faces(0,small)
    features=faces(small,small+detail)
    ball=faces(small+detail,len(kept))
    indices=skin+features+ball
    out=bytearray(struct.pack('<6I',len(vertices),len(indices),frames,len(skin),0,len(features)))
    for fmt,records in zip(FIELDS,zip(*vertices)):
        field=struct.Struct('<'+fmt)
        out.extend(b''.join(field.pack(*row) for row in records))
        out+=bytes(-len(out)%4)
    out+=struct.pack('<%di'%len(indices),*(b-a for a,b in zip([0]+indices,indices)))
    # Delta-code each matrix coefficient over time. The fully detailed rig
    # still contains the original floats for inspection and export.
    for src,width in [(raw[offset:offset+frames*896],224),(raw[offset+frames*896:],4),(walk,208)]:
        rows=struct.iter_unpack('<%df'%width,src)
        for curve in zip(*rows):
            values=[round(v*1024) for v in curve]
            out+=struct.pack('<%dh'%len(values),*(b-a for a,b in zip([0]+values,values)))
    return gzip.compress(out,compresslevel=9,mtime=0)
