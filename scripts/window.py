# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "embreex", "scipy"]
# ///
"""Area emitter visibility. Coordinates are in metres, identical to daylight.js.
Integrate the view of the bedroom ribbon glazing and the wide lounge doors."""
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from scipy.ndimage import gaussian_filter
import numpy as np
scene=EmbreeScene()
data=np.fromfile('output/room.bin',dtype='<f4').reshape(-1,10)
mesh=TriangleMesh(scene,np.ascontiguousarray(data[:,:9].reshape(-1,3,3)))
fabric=np.fromfile('output/fabric.bin',dtype='<f4').reshape(-1,6)
rng=np.random.default_rng(42)
def mask(points,n):
    values=np.ones(len(points),'f')
    for start in range(0,len(points),2048):
        pts=points[start:start+2048]
        x,y,z=pts.T
        low=y<3.36
        c=np.select([x< -3.5,x<2,x<7.5],[-5.45,.05,5.55],11.75)
        centre=np.stack([np.where(low,c-1.57,-5.4),np.where(low,2.1,5.88),np.where(low,-1.55,-3.95)],axis=-1)
        size=np.stack([np.where(low,1.75,7.6),np.where(low,1.18,2.92),np.zeros_like(x)],axis=-1)
        uv=np.arange(n)[:,None]*[1/n,.618033988,0]
        u=(uv+rng.random((len(pts),1,3)))%1-.5
        target=centre[:,None,:]+u*size[:,None,:]
        d=target-pts[:,None,:]
        hits=scene.run(np.repeat(pts,n,0),d.astype('f').reshape(-1,3),output=1)
        visible=(hits['primID']<0)|(hits['tfar']>=.999)
        values[start:start+len(pts)]=visible.reshape(-1,n).mean(1)
    return values
def encode(v):
    return np.clip(v*255+.5,0,255).astype('uint8')
import sys
if 'lounge' in sys.argv:
    idx=fabric[:,1]>4.
    v=np.fromfile('public/assets/window.bin','u1').astype('f')/255
    v[idx]=mask(fabric[idx,:3]+fabric[idx,3:]*.002,96)
else:
    v=mask(fabric[:,:3]+fabric[:,3:]*.002,96)
print('Cloth',len(v),flush=True)
encode(v).tofile('public/assets/window.bin')
if 'cloth' in sys.argv or 'lounge' in sys.argv:sys.exit(0)
out=[]
for y in [4.096,.049]:
    z,x=np.indices((640,1152),dtype='f').reshape(2,-1)
    pts=np.stack([-9+(x+.5)/48,np.full_like(x,y),-4+(z+.5)*14/640],axis=-1)
    v=mask(pts,80)
    out.append(gaussian_filter(v.reshape(640,1152),.75))
    print('Floor',y,flush=True)
encode(np.stack(out)).tofile('public/assets/penumbra.bin')
