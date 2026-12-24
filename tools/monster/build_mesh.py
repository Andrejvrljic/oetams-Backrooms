"""Mesh, UV-Atlas, Skinning und Faeden aus dem SDF -> work/monster.npz"""
import numpy as np, sys, time
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree
import fast_simplification, xatlas, trimesh
import sdf, noise
OUT=sys.argv[1]; T=time.time()
def log(*a): print(f"{time.time()-T:6.1f}s",*a,flush=True)
F=sdf.features(); A=sdf.args(F)
h=.0072; lo=np.array([-1.12,-.02,-.62]); hi=np.array([1.18,2.46,.62]); n=((hi-lo)/h).astype(int)
G=sdf.grid(*lo,h,*n,*A); log('grid',n)
V,Fc,_,_=marching_cubes(G,0.,spacing=(h,)*3); V+=lo
Fc=Fc[:,::-1]
m=trimesh.Trimesh(V,Fc,process=False); c=m.split(only_watertight=False)
m=max(c,key=lambda q:len(q.vertices)); V,Fc=np.array(m.vertices),np.array(m.faces); log('mc',len(V),'teile',len(c))
# Dichte: Gesicht, Brustaugen, Haende fein - Rest grob
cen=V[Fc].mean(1)
def fine(p):
    return ((p[:,1]>2.0)&(p[:,2]>.02))|((abs(p[:,0]+.06)<.36)&(p[:,1]>1.5)&(p[:,1]<1.80)&(p[:,2]>.2))|((p[:,1]<1.18)&(p[:,1]>.6)&(abs(p[:,0])>.62)&(p[:,2]>-.05)&(p[:,1]<np.where(p[:,0]<0,1.18,1.08)))|((p[:,1]<.16)&(p[:,2]>.18))
fm=fine(cen)
def sub(f): u,i=np.unique(f,return_inverse=True); return V[u],i.reshape(-1,3)
parts=[]
import fast_simplification as fs
# gemeinsam vereinfachen, damit keine Risse entstehen: erst fein, dann grobe Zone per Vertex-Cluster
V1,F1=fs.simplify(V.astype(np.float32),Fc.astype(np.int32),target_count=30000,agg=4)
V,Fc=V1.astype(float),F1; log('simplify',len(V),len(Fc))
def proj(V,it=6):
    for _ in range(it):
        d,c=sdf.eval_full(V,*A); d=np.minimum(d,c); V=V-sdf.grad(V,.0015,*A)*d[:,None]*.8
    return V
V=proj(V)
tm=trimesh.Trimesh(V,Fc,process=False); 
if tm.volume<0: Fc=Fc[:,::-1]
# --- UV: Gesicht x2.4, Brustaugen x1.9, Haende x1.7 mehr Texel
c=V[Fc].mean(1)
z=np.zeros(len(Fc),int)
z[(c[:,1]>2.03)&(c[:,2]>.10)&(c[:,1]<2.38)&(abs(c[:,0])<.155)]=1
z[(abs(c[:,0]+.06)<.33)&(c[:,1]>1.52)&(c[:,1]<1.81)&(c[:,2]>.15)]=2
hl=(c[:,0]<-.63)&(c[:,1]<1.20)&(c[:,1]>.7); hr=(c[:,0]>.70)&(c[:,1]<1.08)&(c[:,1]>.58)&(c[:,1]>.5)
z[hl|hr]=3
S=[1.,2.4,1.9,1.7]
at=xatlas.Atlas(); keep=[]
for k in range(4):
    f=Fc[z==k];u,i=np.unique(f,return_inverse=True); at.add_mesh((V[u]*S[k]).astype(np.float32),i.reshape(-1,3).astype(np.uint32)); keep.append(u)
co=xatlas.ChartOptions(); co.max_cost=3.0; co.normal_deviation_weight=1.2; co.max_iterations=2
po=xatlas.PackOptions(); po.resolution=2048; po.padding=5; po.bilinear=True; po.create_image=False
at.generate(co,po); log('atlas',at.width,at.height,'charts',at.chart_count,'util',at.utilization)
P=[];U=[];I=[];K=[];o=0
for k in range(4):
    vm,ix,uv=at[k]; P.append(V[keep[k]][vm]);U.append(uv);I.append(ix+o);K.append(np.full(len(vm),S[k]));o+=len(vm)
P=np.vstack(P);U=np.vstack(U).astype(float);I=np.vstack(I);K=np.concatenate(K)
if at.width!=at.height: U[:,0]*=at.width/max(at.width,at.height);U[:,1]*=at.height/max(at.width,at.height)
N=sdf.grad(P,.004,*A); log('verts',len(P),'tris',len(I))
# --- Skinning
seg={}
nm=[b[0] for b in sdf.BONES]; par=[b[1] for b in sdf.BONES]; pos=np.array([b[2] for b in sdf.BONES],float)
E={'pelvis':((-.3,.92,0),(.3,.92,0),.38),'spine':((0,1.2,0),(0,1.42,0),.42),'chest':((-.22,1.62,-.02),(.2,1.62,-.02),.34),
 'neck':((0,1.92,0),(0,2.02,.04),.19),'head':((0,2.13,.09),(0,2.24,.09),.17)}
R={'uarm':.18,'farm':.15,'hand':.085,'fing':.05,'thigh':.24,'shin':.18,'foot':.12}
ends={'fingL':(-.82,.80,.10),'fingR':(.92,.63,.13),'footL':(-.57,.06,.26),'footR':(.57,.06,.26)}
D=np.full((len(P),len(nm)),9.)
def segd(P,a,b):
    a=np.array(a);u=np.array(b)-a;h=np.clip(((P-a)@u)/(u@u),0,1);return np.linalg.norm(P-a-h[:,None]*u,axis=1)
for i,b in enumerate(nm):
    if b=='root':continue
    if b in E: a,e,r=E[b]
    else:
        ch=[j for j in range(len(nm)) if par[j]==i]; a=pos[i]; e=ends.get(b) or pos[ch[0]]; r=R[b[:-1]]
    D[:,i]=segd(P,a,e)-r
# Arme/Haende duerfen nie die Huefte mitziehen: Zuordnung ueber Seite+Zusammenhang
arm=[i for i,b in enumerate(nm) if b[:4] in('uarm','farm','hand','fing')]
W=np.zeros_like(D)
# geodaetische Trennung: Mesh-Komponente ohne Schulterzone
g=trimesh.Trimesh(P,I,process=False)
u,inv=np.unique(np.round(P,6),axis=0,return_inverse=True); inv=inv.ravel()
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
e=np.vstack([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]);ei=inv[e]
sh=(u[:,1]>1.49)
mk=(~sh[ei[:,0]])&(~sh[ei[:,1]]); q=ei[mk]
nc,lab=connected_components(coo_matrix((np.ones(len(q)),(q[:,0],q[:,1])),shape=(len(u),)*2),directed=False)
hipL=lab[np.argmin(np.linalg.norm(u-[0,1.0,.47],axis=1))]
isTorso=(lab==hipL)[inv]&~sh[inv]; isArm=(~isTorso)&~sh[inv]
log('arm verts',isArm.sum(),'torso',isTorso.sum())
for i in range(len(nm)):
    if i in arm: D[isTorso,i]=9
    elif isArm.any(): D[isArm&True,i]=np.where(nm[i]=='chest',D[isArm,i],9)
dm=D.min(1);am=D.argmin(1)
sib=lambda i:[j for j in range(len(nm)) if j==i or par[j]==i or par[i]==j or (par[j]==par[i] and par[i]==1)]
ok=np.array([[j in sib(i) for j in range(len(nm))] for i in range(len(nm))])
w=np.clip(1-(D-dm[:,None])/.13,0,1)**2; w*=ok[am]
hd=np.isin(am,[nm.index(x) for x in('handL','handR','fingL','fingR','head')]); w2=np.clip(1-(D-dm[:,None])/.05,0,1)**2*ok[am]; w[hd]=w2[hd]
# glaetten
for _ in range(6):
    acc=np.zeros((len(u),len(nm)));cnt=np.zeros(len(u));np.add.at(acc,inv,w);np.add.at(cnt,inv,1);a0=acc/cnt[:,None]
    ac=a0.copy();cn=np.ones(len(u));np.add.at(ac,ei[:,0],a0[ei[:,1]]);np.add.at(cn,ei[:,0],1);np.add.at(ac,ei[:,1],a0[ei[:,0]]);np.add.at(cn,ei[:,1],1)
    w=(ac/cn[:,None])[inv]
top=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,top,1); ww/=ww.sum(1,keepdims=True)
# --- Faeden (Mund, #-Narbe) + Wimpern-Startpunkte
def tube(pts,r,seg=6):
    pts=np.array(pts);t=np.gradient(pts,axis=0);t/=np.linalg.norm(t,axis=1)[:,None]
    up=np.array([.3,.2,1.]);v=[];ix=[];nn=[]
    for i,(p,d) in enumerate(zip(pts,t)):
        a=np.cross(d,up);a/=np.linalg.norm(a);b=np.cross(a,d)
        rr=r*(1 if 0<i<len(pts)-1 else .55)
        for k in range(seg):
            f=2*np.pi*k/seg;q=np.cos(f)*a+np.sin(f)*b;v.append(p+q*rr);nn.append(q)
    for i in range(len(pts)-1):
        for k in range(seg):
            a=i*seg+k;b=i*seg+(k+1)%seg;ix+=[[a,b,a+seg],[b,b+seg,a+seg]]
    return np.array(v),np.array(nn),np.array(ix)
def onsurf(x,y,lift):
    q=np.array([[x,y,sdf.surf_z(x,y)]]); q=proj(q,3) if False else q
    nrm=sdf.grad(q,.004,*A)[0]; return q[0]+nrm*lift
rng=np.random.default_rng(5); TV=[];TN=[];TI=[];TB=[];to=0
def add(pts,r,bone):
    global to
    v,n_,ix=tube(pts,r);TV.append(v);TN.append(n_);TI.append(ix+to);TB.append(np.full(len(v),nm.index(bone)));to+=len(v)
M=F['mouth']
# Striche wie gezeichnet:  /  . . ' /   -> unregelmaessige Naht
for t,lean,L in [(-.88,.35,.030),(-.62,.45,.036),(-.36,-.1,.026),(-.10,.2,.030),(.16,-.25,.026),(.42,.30,.030),(.66,.15,.034),(.90,.5,.028)]:
    k=(t+1)/2*(len(M)-1);i=min(int(k),len(M)-2);p=M[i]*(1-k+i)+M[i+1]*(k-i)
    d=np.array([np.sin(lean),np.cos(lean)])
    pts=[onsurf(p[0]+d[0]*s*L,p[1]+d[1]*s*L,.0050*(1-abs(s)**3)+(-.004 if abs(s)>.97 else .0005)) for s in np.linspace(-1,1,9)]
    add(pts,.0030,'head')
# '#'-Narbe auf der rechten Huefte
hx,hy=.265,.965
for a,b in [((-.045,-.095),(.000,.095)),((.020,-.085),(.060,.090)),((-.080,.045),(.090,.062)),((-.090,.000),(.085,.018)),((-.085,-.048),(.070,-.030))]:
    pts=[]
    for s in np.linspace(0,1,15):
        x=hx+a[0]+(b[0]-a[0])*s+rng.normal(0,.0012);y=hy+a[1]+(b[1]-a[1])*s+rng.normal(0,.0012)
        pts.append(onsurf(x,y,.006+.0025*np.sin(s*19)))
    pts[0]=pts[0]-np.array([0,0,.012]);pts[-1]=pts[-1]-np.array([0,0,.012])
    add(pts,.0045,'pelvis')
TV=np.vstack(TV);TN=np.vstack(TN);TI=np.vstack(TI);TB=np.concatenate(TB); log('faeden',len(TV))
np.savez(OUT,P=P,U=U,I=I,N=N,K=K,bi=top,bw=ww,TV=TV,TN=TN,TI=TI,TB=TB,scar=np.array([hx,hy]))
