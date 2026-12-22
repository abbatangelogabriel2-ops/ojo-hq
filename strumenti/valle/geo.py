# Dal rilievo vero ai fogli di carta: ogni foglio è una curva di livello. L'Adda è tracciata sul fondovalle (percorso di minima quota).
import numpy as np, cv2, heapq, pickle, math
from scipy.ndimage import gaussian_filter, zoom
from contourpy import contour_generator, FillType
from shapely.geometry import Polygon, MultiPolygon, LineString, box
from shapely.ops import unary_union
E=cv2.imread("quote.png",cv2.IMREAD_UNCHANGED).astype(np.float64)/10      # metri sul mare, 211 m per punto, riquadri 9/269-271/180-182
P=dict(Tirano=(374,437),Sondrio=(266,461),Morbegno=(156,479),Bormio=(448,305),Livigno=(362,267),Chiavenna=(94,382),Teglio=(337,457),Colico=(84,479),Bernina=(279,349))
def percorso(a,b):
    S=gaussian_filter(E,.6); H,W=S.shape; dist=np.full(S.shape,np.inf); prev={}; s=(a[1],a[0]); g=(b[1],b[0]); dist[s]=0; q=[(0,s)]
    while q:
        d,u=heapq.heappop(q)
        if u==g: break
        if d>dist[u]: continue
        for dy in (-1,0,1):
            for dx in (-1,0,1):
                if not(dy or dx): continue
                v=(u[0]+dy,u[1]+dx)
                if not(0<=v[0]<H and 0<=v[1]<W): continue
                su=max(0,S[v]-S[u]); c=math.hypot(dx,dy)*(1+ (S[v]/140)**2) + su*.9     # sta basso e non risale
                if d+c<dist[v]: dist[v]=d+c; prev[v]=u; heapq.heappush(q,(d+c,v))
    out=[g]
    while out[-1]!=s: out.append(prev[out[-1]])
    return np.array([(x,y) for y,x in out[::-1]],float)
def liscia(p,s,n=1200):
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; t=np.linspace(0,d[-1],n); q=np.c_[np.interp(t,d,p[:,0]),np.interp(t,d,p[:,1])]
    k=max(1,s*n/d[-1]); a=q[0].copy(),q[-1].copy(); q=np.c_[gaussian_filter(q[:,0],k,mode="nearest"),gaussian_filter(q[:,1],k,mode="nearest")]; return q
adda=np.vstack([percorso(P["Bormio"],P["Tirano"]),percorso(P["Tirano"],P["Sondrio"])[1:],percorso(P["Sondrio"],P["Colico"])[1:]])
sopra=percorso((470,292),P["Bormio"])          # la testa del fiume, sopra Bormio
adda=liscia(adda,2.4)
posch=liscia(percorso((334,352),(372,440)),2.0,500)   # Poschiavo, entra a Tirano
print("Adda km",round(np.hypot(*np.diff(adda,axis=0).T).sum()*.211,1))
S=gaussian_filter(E,2.9); K=3; U=zoom(S,K,order=3); yy=np.linspace(0,E.shape[0]-1,U.shape[0]); xx=np.linspace(0,E.shape[1]-1,U.shape[1])
AREA=box(8,8,745,745)
cg=contour_generator(x=xx,y=yy,z=U,fill_type=FillType.OuterOffset)
livelli=[330,510,720,960,1220,1500,1790,2090,2400,2710,3030,3360]
fogli=[]
from scipy.ndimage import map_coordinates
quota_fiume=np.minimum.accumulate(gaussian_filter(map_coordinates(gaussian_filter(E,1.2),[adda[:,1],adda[:,0]],order=1),14))     # scende sempre
def tratti(m):
    d=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0])); return [(a,b) for a,b in zip(d[::2],d[1::2]) if b-a>3]
for i,L in enumerate(livelli):
    pol,off=cg.filled(L,1e5); G=[]
    for p,o in zip(pol,off):
        r=[p[o[j]:o[j+1]] for j in range(len(o)-1)]
        if len(r[0])<8: continue
        q=Polygon(r[0],[h for h in r[1:] if len(h)>=8]); q=q if q.is_valid else q.buffer(0); G.append(q)
    g=unary_union(G).intersection(AREA)
    # il solco del fiume si apre salendo: la valle resta leggibile fino a Bormio
    # si scava solo dove il fondovalle sta sotto questo foglio: il fiume sale di foglio in foglio, come nella realtà
    sotto=quota_fiume<L-25; w=2.6+.62*i
    for a,b in tratti(sotto): g=g.difference(LineString(adda[a:b]).buffer(w))
    r=1.15; g=g.buffer(-r).buffer(2*r).buffer(-r)          # taglio morbido: la lama non fa spigoli
    g=g.simplify(.045); parti=list(g.geoms) if isinstance(g,MultiPolygon) else [g]
    parti=[Polygon(p.exterior,[h for h in p.interiors if Polygon(h).area>7]) for p in parti if p.area>9]
    fogli.append((L,parti)); print(L,"pezzi",len(parti),"punti",sum(len(p.exterior.coords)+sum(len(h.coords) for h in p.interiors) for p in parti))
pickle.dump(dict(fogli=[(L,[(np.array(p.exterior.coords),[np.array(h.coords) for h in p.interiors]) for p in g]) for L,g in fogli],adda=adda,quota=quota_fiume,livelli=livelli,posch=posch,P=P),open("geo.pkl","wb"))
im=np.full((1000,1300,3),238,np.uint8); k=2.1
for i,(L,g) in enumerate(fogli):
    for p in g:
        a=[np.round((np.array(c.coords)-[30,150])*k*8).astype(np.int32) for c in [p.exterior,*p.interiors]]; cv2.fillPoly(im,a,(238-i*9,)*3,cv2.LINE_AA,3); cv2.polylines(im,a,True,(120,120,120),1,cv2.LINE_AA,3)
cv2.polylines(im,[np.round((adda-[30,150])*k*8).astype(np.int32)],False,(20,255,57),3,cv2.LINE_AA,3)
cv2.imwrite("geo.png",im)
