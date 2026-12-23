# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "embreex", "scipy"]
# ///
"""Cosine-weighted visibility integrated at each supporting surface in world space."""
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from scipy.ndimage import gaussian_filter
scene=EmbreeScene()
data=np.fromfile('output/room.bin',dtype='<f4').reshape(-1,10)
mesh=TriangleMesh(scene,np.ascontiguousarray(data[:,:9].reshape(-1,3,3)))
rng=np.random.default_rng(42)
samples=96
k=np.arange(samples)
u=(k+.5)/samples
r=np.sqrt(u)
def compute(w,h,x0,z0,width,depth,y,rad):
    z,x=np.indices((h,w),dtype='f').reshape(2,-1)
    x=x0+(x+.5)*width/w
    z=z0+(z+.5)*depth/h
    cells=np.stack((x,np.full_like(x,y),z),axis=-1)
    value=np.empty(len(cells),'f')
    for start in range(0,len(cells),2048):
        tile=cells[start:start+2048]
        theta=k*2.39996323+rng.uniform(0,6.28,(len(tile),1))
        d=np.stack([r*np.cos(theta),np.broadcast_to(np.sqrt(1-u),theta.shape),r*np.sin(theta)],-1).astype('f')
        hit=scene.run(np.repeat(tile,samples,0),d.reshape(-1,3),output=1)
        dist=hit['tfar'].reshape(-1,samples)
        ao=np.where(hit['primID'].reshape(-1,samples)<0,0,np.maximum(0,1-dist/rad)**1.55)
        value[start:start+len(tile)]=np.clip(1.-1.16*ao.mean(1),.072,1)
    print(y,flush=True)
    return (gaussian_filter(value.reshape(h,w),.81)*255).astype('uint8')
if __name__=='__main__' and 'tables' in __import__('sys').argv:
    dining=compute(1152,320,4.85,2.4,3.3,1.2,4.823,.65)
    mantel=compute(1152,160,-7.2,4.05,.54,3.4,4.434,1.)
    np.vstack([dining,mantel]).tofile('public/assets/tables.bin')
    __import__("sys").exit(0)
with open('output/contact.bin','wb') as out:
    for y in [4.096,.049]:
        out.write(compute(1152,640,-9,-4,24,14,y,1.9))
    out.write(compute(576,320,-4.2,1.67,2.4,1.5,4.448,.43))
    out.write(compute(576,320,7.14,5.48,3.12,1.34,4.999,.43))
    for cx in [-5.3,.2,5.7,11.2]:
        out.write(compute(288,160,cx-1,6.1,2,.86,.835,.55))
from shutil import copyfile
copyfile('output/contact.bin','public/assets/contact.bin')
