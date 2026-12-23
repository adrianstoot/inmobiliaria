# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "embreex", "scipy"]
# ///
"""uv run scripts/bounce.py [samples] after node scripts/export-room.mjs.
Bake directional skylight visibility and a separate warm diffuse bounce volume.
The latter traces the afternoon key through the actual windows and furniture.
"""
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from scipy.ndimage import gaussian_filter
import sys
samples = int(sys.argv[1]) if len(sys.argv)>1 else 192
rng = np.random.default_rng(42)
data = np.fromfile("output/room.bin", dtype="<f4").reshape(-1,10)
scene = EmbreeScene()
mesh = TriangleMesh(scene, np.ascontiguousarray(data[:,:9].reshape(-1,3,3)))
albedo = data[:,9]
# Cells are centred 8 cm inside the envelope, on a 16 cm regular lattice.
nz,ny,nx = 88,48,150
grid = (np.indices((nz,ny,nx),dtype='f').reshape(3,-1).T[:,::-1]+.5)*.16 - np.array([9.2,0,4.2],'f')
x,y,z=grid.T
indices=np.flatnonzero(((y<3.36)&(z>-1.8))|((y>4.05)&(z<8.2)&(x<11.2)))
sun=np.array([.476,.217,-1.],'f')
sun /= np.linalg.norm(sun)
def unit(v):
    return v / np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-8)
# Octahedrally distributed directions would bias light near grazing angles.
k=np.arange(samples)
u=1-(2*k+1)/samples
r=np.sqrt(1-u*u)
d=np.stack([r*np.cos(k*2.39996323),u,r*np.sin(k*2.39996323)],1).astype('f')
field=np.zeros((len(grid),8),'f')
for start in range(0,len(indices),1024):
    idx=indices[start:start+1024]
    origins=np.repeat(grid[idx],samples,0)
    rays=unit(np.tile(d,(len(idx),1))+rng.normal(0,.034,origins.shape).astype('f'))
    bounce=np.zeros(len(rays),'f')
    sky=np.zeros_like(bounce)
    ids=np.arange(len(rays))
    dirs=rays
    throughput=np.ones_like(bounce)
    for depth in range(4):
        hit=scene.run(origins,dirs,output=1)
        ok=hit['primID']>=0
        escaping=~ok
        # The lower hemisphere is lit by the sea.
        sky[ids[escaping]] += throughput[escaping]*(.42+.58*dirs[escaping,1])
        if depth==3: break
        ids=ids[ok]
        throughput=throughput[ok]*albedo[hit['primID'][ok]]
        n=unit(hit['Ng'][ok])
        n[(n*dirs[ok]).sum(axis=1)>0]*=-1
        origins=origins[ok]+hit['tfar'][ok,None]*dirs[ok]+n*.003
        cosine=(n*sun).sum(axis=1)
        front=cosine>0
        visible=scene.run(origins[front],np.tile(sun,(front.sum(),1)))<0
        bounce[ids[front]]+=visible*throughput[front]*cosine[front]
        dirs=unit(n+unit(rng.normal(size=n.shape).astype('f')))
    for offset,values in enumerate([sky,bounce]):
        sh = np.column_stack([values,rays*values[:,None]*2])
        field[idx,offset*4:offset*4+4]=sh.reshape(len(idx),samples,4).mean(axis=1)
    if start%16384==0:print(start,len(indices),flush=True)
# Cosine-convolved first order spherical harmonics, encoded in two RGBA volumes.
vol=field.reshape(nz,ny,nx,2,4)
for channel in range(2):
    v=gaussian_filter(vol[:,:,:,channel,:],(.63,.53,.63,0))
    v[:,:,:,0]=np.sqrt(np.maximum(v[:,:,:,0],0))
    v[:,:,:,1:]=.5+np.sign(v[:,:,:,1:])*np.sqrt(np.abs(v[:,:,:,1:]))*.5
    np.clip(np.round(v*255),0,255).astype('uint8').tofile('output/'+['sky','bounce'][channel]+'.bin')
from shutil import copyfile
for name in ['sky','bounce']:
    copyfile('output/'+name+'.bin','public/assets/'+name+'.bin')

