"""Two stationary area lights. Fraction of the solid angle left visible
from each sample in the living pavilion. Identical world bounds to optics.js."""
import numpy as np
from scipy.ndimage import gaussian_filter
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
data=np.fromfile('output/room.bin',dtype='<f4').reshape(-1,10)
scene=EmbreeScene()
mesh=TriangleMesh(scene,np.ascontiguousarray(data[:,:9].reshape(-1,3,3)))
nx,ny,nz=224,38,134
grid=np.indices((nz,ny,nx),dtype='f').reshape(3,-1).T[:,::-1]
grid=((grid+.5)*np.array([20/nx,3.42/ny,12/nz],'f')+np.array([-9,4.07,-4],'f'))
values=np.empty((len(grid),2),'f')
samples=48
rng=np.random.default_rng(864)
pattern=np.arange(samples,dtype='f')[:,None]*np.array([1/samples,.618033988,1/samples],'f')
for layer,(center,size) in enumerate([([-5.4,5.88,-3.95],[7.6,2.92,0]),([10.98,5.87,1.56],[0,2.94,8.24])]):
    for i in range(0,len(grid),2048):
        tile=grid[i:i+2048]
        uv=(pattern+rng.random((len(tile),1,3),dtype='f'))%1-.5
        toward=np.array(center,'f')+uv*np.array(size,'f')-tile[:,None,:]
        hits=scene.run(np.repeat(tile,samples,0),toward.reshape(-1,3),output=1)
        # Uniform sampling in the plane weighted by the subtended solid angle.
        vis=((hits['primID']<0)|(hits['tfar']>=.9997)).reshape(-1,samples)
        weight=np.maximum((toward**2).sum(axis=2),.48)**(-1.5)
        values[i:i+len(tile),layer]=(weight*vis).sum(axis=1)/weight.sum(axis=1)
        if i%131072==0:print(layer,i,len(grid),flush=True)
volume=gaussian_filter(values.reshape(nz,ny,nx,2),(.48,.39,.48,0))
for p in [[-3,5,3],[6.5,4.21,3],[6.5,5,3],[8.65,5,5],[2,5,6.6]]:
    print(p,values[np.argmin(((grid-p)**2).sum(axis=1))])
np.clip(volume*255+.5,0,255).astype('u1').tofile('public/assets/portals.bin')

