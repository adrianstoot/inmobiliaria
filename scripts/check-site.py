"""Validate the KMZ references and model indices without launching Earth Pro."""
import json,zipfile,math
from xml.etree import ElementTree as ET
from pathlib import Path
src=Path('public/assets')
with zipfile.ZipFile(src/'aura-sintra.kmz') as archive:
    assert archive.testzip() is None
    doc=ET.fromstring(archive.read('doc.kml'))
    model=doc.find('.//{*}Model')
    coords=[float(model.findtext('.//{*}'+field)) for field in ['latitude','longitude']]
    target=model.findtext('.//{*}href')
    assert target=='models/villa.dae' and coords==[38.830778,-9.46841]
    dae=ET.fromstring(archive.read(target))
    assert dae.findtext('.//{*}up_axis')=='Z_UP'
    assert float(dae.find('.//{*}unit').get('meter'))==1
    refs={node.get('id') for node in dae.iter() if node.get('id')}
    for node in dae.iter():
        for key in ['source','target','url']:
            v=node.get(key,'')
            if v.startswith('#'): assert v[1:] in refs
    n=0
    for mesh in dae.findall('.//{*}mesh'):
        vs=mesh.find('.//{*}float_array')
        xyz=[float(v) for v in vs.text.split()]
        assert all(map(math.isfinite,xyz)) and len(xyz)==int(vs.get('count'))
        for faces in mesh.findall('.//{*}triangles'):
            indices=list(map(int,faces.findtext('.//{*}p').split()))
            assert len(indices)==int(faces.get('count'))*3 and 0<=min(indices)<=max(indices)<len(xyz)//3
            n+=int(faces.get('count'))
    assert n>0
    areas=doc.findall('.//{*}Polygon')
    for area in areas:
        ring=area.findtext('.//{*}coordinates').split()
        assert len(ring)>=4 and ring[-1]==ring[0]
    assert len(areas)>1
    assert ET.parse(src/'aura-parcela.kml').findtext('.//{*}coordinates')==areas[0].findtext('.//{*}coordinates')
    report=dict(lat=coords[0],lon=coords[1],model=target,triangles=n,buildings=len(areas)-1)
    print(report)
    Path('output/playwright/site/kmz.json').write_text(json.dumps(report,indent=2))

