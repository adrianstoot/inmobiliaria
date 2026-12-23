# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "embreex"]
# ///
"""Integrate local, hemispherical occlusion on the sewn lofts before upload."""
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
scene=EmbreeScene()
data=np.fromfile("output/room.bin",dtype="<f4").reshape(-1,10)
mesh=TriangleMesh(scene,np.ascontiguousarray(data[:,:9].reshape(-1,3,3)))
vertices=np.fromfile("output/fabric.bin",dtype="<f4").reshape(-1,6)
print("vertices",len(vertices),flush=True)
val=np.empty(len(vertices),'f')
n=96
k=np.arange(n)
v=(2*k+1)/n-1
r=np.sqrt(1-v*v)
d=np.stack([r*np.cos(k*2.39996323),v,r*np.sin(k*2.39996323)],1).astype('f')
# Optional fast pass after a change confined to the upper lounge.
if 'lounge' in __import__('sys').argv:
    selection=np.where(vertices[:,1]>4.)[0]
    val[:]=np.fromfile('public/assets/upholstery.bin','u1').astype('f')/255.
else:
    selection=np.arange(len(vertices))
for start in range(0,len(selection),2048):
    idx=selection[start:start+2048]
    verts=vertices[idx]
    N=verts[:,3:]
    origins=verts[:,:3]+N*.0024
    directions=N[:,None,:]+d
    directions/=np.maximum(np.linalg.norm(directions,axis=-1,keepdims=True),.00001)
    hits=scene.run(np.repeat(origins,n,0),directions.reshape(-1,3),output=1)
    dist=hits["tfar"].reshape(-1,n)
    a=np.where(hits["primID"].reshape(-1,n)<0,0,np.maximum(0,1-dist/.72)**1.85)
    val[idx]=np.clip((1.-.91*a.mean(1))**1.45,.125,1.)
    if start%131072==0:print(start,flush=True)
np.rint(val*255).astype('uint8').tofile('public/assets/upholstery.bin')
