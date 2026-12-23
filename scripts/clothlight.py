"""Directional diffuse transport sampled on the upholstery, not on the probe grid.
Run after export-room.mjs. The stored channels are colour-independent coefficients
for sky irradiance and reflected sunlight. Direct sunlight stays dynamic."""
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from scipy.spatial import cKDTree
import sys
tri=np.fromfile('output/room.bin','<f4').reshape(-1,10)
scene=EmbreeScene()
mesh=TriangleMesh(scene,np.ascontiguousarray(tri[:,:9].reshape(-1,3,3)))
vertices=np.fromfile('output/fabric.bin','<f4').reshape(-1,6)
def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-7)
sun=unit(np.array([.476,.217,-1.],'f'))
samples=int(sys.argv[1]) if len(sys.argv)>1 else 112
rng=np.random.default_rng(907)
k=np.arange(samples)
u=(k+.5)/samples
v=k*.61803398875
result=np.zeros((len(vertices),2),'f')
indices=np.argsort(vertices[:,1]<=4.,kind='stable')
for start in range(0,len(indices),1536):
    subset=indices[start:start+1536]
    xyz=vertices[subset,:3]
    normal=unit(vertices[subset,3:])
    # Shift a low-discrepancy sequence on each vertex to avoid coherent banding.
    z=1-2*((u+rng.random((len(subset),1)))%1)
    angle=(v+rng.random((len(subset),1)))*np.pi*2
    r=np.sqrt(1-z*z)
    dirs=unit(np.stack((r*np.cos(angle),r*np.sin(angle),z),axis=-1).astype('f')+normal[:,None,:]).reshape(-1,3)
    pos=np.repeat(xyz+normal*.0024,samples,0)
    coeff=np.zeros((len(pos),2),'f')
    weight=np.ones(len(pos),'f')
    ids=np.arange(len(pos))
    for depth in range(3):
        hit=scene.run(pos,dirs,output=1)
        active=hit['primID']>=0
        out=~active
        coeff[ids[out],0]+=weight[out]*np.maximum(.13,.42+.58*dirs[out,1])
        if depth==2 or not np.any(active):break
        ids=ids[active]
        weight=weight[active]*tri[hit['primID'][active],9]
        n=unit(hit['Ng'][active])
        n[(n*dirs[active]).sum(axis=1)>0]*=-1
        pos=pos[active]+hit['tfar'][active,None]*dirs[active]+n*.0025
        cosine=(n*sun).sum(axis=1)
        lit=cosine>0
        clear=scene.run(pos[lit],np.broadcast_to(sun,(lit.sum(),3)).copy())<0
        coeff[ids[lit],1]+=cosine[lit]*clear*weight[lit]
        dirs=unit(n+unit(rng.normal(size=n.shape).astype('f')))
    result[subset]=coeff.reshape(len(subset),samples,2).mean(axis=1)
    if start%30720==0:print(start,len(vertices),flush=True)
# Filter neighbours in position and normal space. Two faces meeting at a seam
# should not exchange light through a cushion.
domain=np.column_stack((vertices[:,:3],.043*vertices[:,3:]))
tree=cKDTree(domain)
smooth=result.copy()
for i in range(0,len(domain),8192):
    dist,ids=tree.query(domain[i:i+8192],k=20,workers=3)
    w=np.exp(-(dist/.028)**2)
    smooth[i:i+8192]=np.einsum('ij,ijk->ik',w,result[ids])/w.sum(axis=1,keepdims=True)
packed=np.clip(np.sqrt(np.maximum(smooth,0))*255+.5,0,255).astype('u1')
print('range',np.percentile(smooth,[10,50,90,99],axis=0),flush=True)
packed.tofile('public/assets/clothlight.bin')

