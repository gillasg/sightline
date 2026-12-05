"""Extract a small real context (BMA buildings + roads) around the four preset
plots into fixtures/, in the WORLD frame (UTM 47N minus DATA_ORIGIN).
Used only for fixtures; the full data bake lives in data-bake/."""
import json, math, sys
SRC = 'research/sources/gis/cpud/'
a=6378137.0; f=1/298.257223563; k0=0.9996; n=f/(2-f)
A=a/(1+n)*(1+n*n/4+n**4/64)
al=[n/2-2/3*n*n+5/16*n**3, 13/48*n*n-3/5*n**3, 61/240*n**3]
lon0=math.radians(99)
def world(lon,lat):
    phi=math.radians(lat); lam=math.radians(lon)-lon0
    e=2*math.sqrt(n)/(1+n)
    t=math.sinh(math.atanh(math.sin(phi))-e*math.atanh(e*math.sin(phi)))
    xi=math.atan2(t,math.cos(lam)); eta=math.atanh(math.sin(lam)/math.sqrt(1+t*t))
    E=eta;N=xi
    for j in range(1,4):
        E+=al[j-1]*math.cos(2*j*xi)*math.sinh(2*j*eta); N+=al[j-1]*math.sin(2*j*xi)*math.cosh(2*j*eta)
    return [round(500000+k0*A*E-668000,2), round(k0*A*N-1520800,2)]
CX, CY, R = 1400.0, -2800.0, 650.0
def inbox(p): return abs(p[0]-CX) < R and abs(p[1]-CY) < R
roads=[]
for L in ['roads_L0','roads_L1','roads_L2']:
    for ft in json.load(open(SRC+L+'.geojson'))['features']:
        g=ft['geometry']; p=ft['properties']
        lines=[g['coordinates']] if g['type']=='LineString' else g['coordinates']
        for i,ln in enumerate(lines):
            pts=[world(*c[:2]) for c in ln]
            if any(inbox(q) for q in pts):
                roads.append({'id': f"{L}-{p['OBJECTID']}-{i}", 'nameTh': p.get('ROAD_NAME') or '', 'row': p.get('ROAD_WIDTH'), 'surface': p.get('SURFACE_WIDTH'), 'pts': pts})
bld=[]; seen=set()
for i,ft in enumerate(json.load(open(SRC+'buildings2569_sukhumvit_y10.geojson'))['features']):
    g=ft['geometry']
    if g['type']!='Polygon': continue
    ring=g['coordinates'][0]
    c=world(*ring[0][:2])
    if not inbox(c): continue
    pts=[world(*q[:2]) for q in ring[:-1]]
    key=(round(pts[0][0],1),round(pts[0][1],1),len(pts))
    if key in seen: continue
    seen.add(key)
    p=ft['properties']; h=p.get('BL_HEIGHT')
    st=p.get('BL_NSTOREY')
    try: st=int(st)
    except: st=None
    est = not h or h<=0
    bld.append({'id': f'bma-{i}', 'footprint': pts, 'height': round(h if not est else (st or 2)*3.2,2), 'storeys': st, 'source':'bma', 'estimated': est})
json.dump({'centre':[CX,CY],'radius':R,'roads':roads}, open('fixtures/context-roads.json','w'), ensure_ascii=False, separators=(',',':'))
json.dump({'centre':[CX,CY],'radius':R,'buildings':bld}, open('fixtures/context-buildings.json','w'), separators=(',',':'))
print(len(roads),'roads',len(bld),'buildings')
