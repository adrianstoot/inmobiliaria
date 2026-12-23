"""Directional occlusion and visibility at the front of the built-in furniture,
walls and vanities. Output is a pair of linearly encoded visibility factors."""
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from scipy.ndimage import gaussian_filter
scene=EmbreeScene()
data=np.fromfile('output/room.bin',dtype='<f4').reshape(-1,10)
mesh=TriangleMesh(scene,np.ascontiguousarray(data[:,:9].reshape(-1,3,3)))
rng=np.random.default_rng(815)
n=64
k=np.arange(n)
co=(k+.5)/n
w=1024
h=192
out=[]
# Normal direction points out of the wall into the interior.
def surface(x,y,z,dx,dy,dz,nx,nz,window):
    row,col=np.indices((h,w),dtype='f').reshape(2,-1)
    a=(col+.5)/w
    pts=np.stack([x+dx*a,y+dy*(row+.5)/h,z+dz*a],-1)
    normal=np.array([nx,0,nz])
    values=np.empty((len(pts),2),'f')
    for start in range(0,len(pts),2048):
        tile=pts[start:start+2048]
        theta=k*2.39996323+rng.uniform(0,6.28,(len(tile),1))
        along=np.sqrt(co)*np.cos(theta)
        d=np.stack([nx*np.sqrt(1-co)-nz*along,np.sqrt(co)*np.sin(theta),nz*np.sqrt(1-co)+nx*along],-1)
        origins=np.repeat(tile,n,0)
        hits=scene.run(origins,d.astype('f').reshape(-1,3),output=1)
        dist=np.where(hits['primID']<0,1e3,hits['tfar']).reshape(-1,n)
        values[start:start+len(tile),0]=np.maximum(.05,1-1.11*np.maximum(0,1-dist/.94).mean(1))
        c=window[0]
        if window[2]<0 and y<1:
            c=np.select([tile[:,0]<-3.5,tile[:,0]<2,tile[:,0]<7.5],[-5.45,.05,5.55],11.75)
        ctr=np.broadcast_to(window[:3],tile.shape).copy().astype(float)
        ctr[:,0]=c
        uv=(k[:,None]*[1/n,.618033988,0]+rng.random((len(tile),1,3)))%1-.5
        toward=ctr[:,None,:]+uv*window[3:]-tile[:,None,:]
        hits=scene.run(origins,toward.astype('f').reshape(-1,3),output=1)
        values[start:start+len(tile),1]=((hits['primID']<0)|(hits['tfar']>=.996)).reshape(-1,n).mean(1)
    img=values.reshape(h,w,2)
    img[:,:,0]=gaussian_filter(img[:,:,0],.72)
    img[:,:,1]=gaussian_filter(img[:,:,1],1.26)
    out.append(np.uint8(np.clip(img*255+.5,0,255)))
    print(len(out),img.mean((0,1)),flush=True)
sun=[-4.1,5.85,-3.93,9.3,2.95,0]
surface(-9,4.05,7.995,20,3.45,0,0,-1,sun)
surface(-8.99,4.05,-4,0,3.45,12,1,0,sun)
surface(6.6,4.05,7.345,4.4,3.45,0,0,-1,[5.8,5.85,-3.93,9.3,2.95,0])
surface(-9,0,4.471,23.4,3.28,0,0,-1,[0,1.94,-1.55,3.45,1.82,0])
surface(-9,0,6.88,23.4,3.28,0,0,-1,[2.65,2.59,5.36,20,1.1,0])
surface(-9,0,9.371,23.4,3.28,0,0,-1,[2.65,3.15,8.35,22,.15,0])
surface(-9,0,7.041,23.4,3.28,0,0,1,[2.65,3.15,8.35,22,.15,0])
np.stack(out).tofile('public/assets/elevations.bin')
