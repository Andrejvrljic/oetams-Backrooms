"""Erzeugt Ebene 0 als nahtlos wiederholbaren (torusfoermigen) Grundriss.
Raster 240x240 Zellen a 0,3 m = 72 m. Codes: 0 frei, 1 Wand, 2 Durchgang mit Sturz, 3 halbhohe Mauer"""
import numpy as np, json, sys, struct
from scipy.ndimage import label
N=240; C=.3; H=2.7; rng=np.random.default_rng(int(sys.argv[2]) if len(sys.argv)>2 else 7); out=sys.argv[1]
def lines():
    while True:
        w=[]; 
        while sum(w)<N: w.append(int(rng.choice([14,16,18,20,22,26])))
        if sum(w)==N: return np.concatenate([[0],np.cumsum(w)])[:-1],w
X,WX=lines();Z,WZ=lines();nx,nz=len(X),len(Z); G=np.zeros((N,N),np.uint8)   # G[z,x]
r=rng.random; ri=lambda a,b:int(rng.integers(a,b))
kind=np.array([[rng.choice(['leer','saeulen','stummel','labyrinth','nische','halle'],p=[.20,.20,.24,.16,.08,.12]) for _ in range(nx)] for _ in range(nz)])
dark=np.zeros((nz,nx),bool)
for _ in range(5):
    a,b=ri(0,nz),ri(0,nx); dark[a,b]=dark[(a+1)%nz,b]=dark[a,(b+1)%nx]=True
def put(z,x,v): G[z%N,x%N]=v
def wall(a0,a1,fixed,ax,v=1):
    for i in range(a0,a1): put(*((fixed,i) if ax=='x' else (i,fixed)),v)
def edge(a,L,fixed,ax,open_bias):
    t=r()
    if t<open_bias: # nur Stummel an den Enden
        for s,e in((a,a+ri(0,5)),(a+L-ri(0,5),a+L)): wall(s,e,fixed,ax)
        return
    wall(a,a+L+1,fixed,ax)
    if t<.90:
        n=1 if L<20 or r()<.6 else 2
        for k in range(n):
            w=ri(7,min(12,L//n-2)+1) if L//n-2>7 else 7; s=a+k*(L//n)+ri(2,max(3,L//n-w))
            wall(s,s+w,fixed,ax,2 if r()<.22 else 0)
for i in range(nz):
    for j in range(nx):
        ob=.62 if kind[i,j]=='halle' else .26
        edge(X[j],WX[j],Z[i],'x',ob); edge(Z[i],WZ[i],X[j],'z',ob)
for i in range(nz):
    for j in range(nx):
        x0,z0,w,h=X[j],Z[i],WX[j],WZ[i]; k=kind[i,j]
        if k in('saeulen','halle'):
            sx,sz=8,8
            for a in range(8,h-4,sz):
                for b in range(8,w-4,sx):
                    if r()<.8:
                        s=2 if r()<.75 else 3
                        for p in range(s):
                            for q in range(s): put(z0+a+p,x0+b+q,1)
        elif k=='stummel':
            for _ in range(ri(1,3)):
                if r()<.5: b=ri(7,max(8,w-6)); L=ri(5,max(6,h-7)); s=z0 if r()<.5 else z0+h-L; wall(s,s+L,x0+b,'z',3 if r()<.12 else 1)
                else: b=ri(7,max(8,h-6)); L=ri(5,max(6,w-7)); s=x0 if r()<.5 else x0+w-L; wall(s,s+L,z0+b,'x',3 if r()<.12 else 1)
        elif k=='labyrinth':
            b=x0+w//2; wall(z0,z0+h-7,b,'z'); 
            if h>16: wall(b+1,b+max(2,w//2-7),z0+h//2,'x')
        elif k=='nische':
            s=ri(4,7)
            for p in range(s):
                for q in range(s): put(z0+1+p,x0+1+q,1)
# ---- Begehbarkeit fuer Radius 0,78 m sicherstellen
def walk(rad):
    blk=np.isin(G,[1,3]); R=int(np.ceil(rad/C)); o=blk.copy()
    for dz in range(-R,R+1):
        for dx in range(-R,R+1):
            if np.hypot(max(0,abs(dz)-.5),max(0,abs(dx)-.5))*C<rad: o|=np.roll(blk,(dz,dx),(0,1))
    return ~o
def comps(f):
    l,n=label(f); 
    par=list(range(n+1))
    def find(a):
        while par[a]!=a:a=par[a]
        return a
    for a,b in list(zip(l[0],l[-1]))+list(zip(l[:,0],l[:,-1])):
        if a and b: par[find(a)]=find(b)
    m=np.array([find(a) for a in range(n+1)]); m[0]=0; return m[l]
RAD=.78
for it in range(400):
    l=comps(walk(RAD)); ids,ct=np.unique(l[l>0],return_counts=True); big=ids[ct.argmax()]
    small=[q for q,c in zip(ids,ct) if q!=big and c>6]
    if not small: break
    # kuerzesten Durchbruch von einer Insel zum Hauptgebiet suchen
    q=small[0]; A=np.argwhere(l==q); Bm=np.argwhere(l==big); best=None
    for a in A[rng.permutation(len(A))[:60]]:
        d=np.abs((Bm-a+N//2)%N-N//2); s=d.max(1)*1.0+d.min(1)*2; k=s.argmin()
        if best is None or s[k]<best[0]: best=(s[k],a,(Bm[k]-a+N//2)%N-N//2)
    _,a,dv=best; n=int(np.abs(dv).max())+1
    for t in np.linspace(0,1,n*2):
        c=np.round(a+dv*t).astype(int)
        for p in range(-3,4):
            for w in range(-3,4):
                if G[(c[0]+p)%N,(c[1]+w)%N] in(1,3): put(c[0]+p,c[1]+w,0)
print('iterationen',it,'inseln',len(small))
# einzelne Wandkruemel entfernen
nb=sum(np.roll(G>0,s,a) for a in(0,1) for s in(1,-1)); G[(G>0)&(nb==0)]=0
W=walk(RAD); l=comps(W); ids,ct=np.unique(l[l>0],return_counts=True); W=l==ids[ct.argmax()]
# nicht erreichbare freie Taschen sind fuer Spielobjekte tabu (W)
# ---- Lampen 1,2 x 0,6 m im Deckenraster
zoneX=np.searchsorted(X,np.arange(N),side='right')-1; zoneZ=np.searchsorted(Z,np.arange(N),side='right')-1
lamps=[]
for z in range(4,N,10):
    for x in range(2,N,8):
        if (G[z:z+2,x:x+4]>0).any(): continue
        t=r(); st=0 if dark[zoneZ[z],zoneX[x]] else (0 if t<.13 else 2+ri(0,3) if t<.20 else 1); lamps.append((x*C,z*C,st))
print('lampen',len(lamps),np.bincount([q[2] for q in lamps]),'wandanteil',(G==1).mean().round(3),'begehbar',W.mean().round(3))
# ---- Spielobjekte: gleichmaessig verteilt
def far(cands,n,avoid,md):
    P=list(avoid);res=[]
    for _ in range(n):
        c=cands[rng.permutation(len(cands))[:500]]; d=np.min([np.hypot(*(((c-p+N/2)%N-N/2).T)) for p in P],0) if P else np.ones(len(c))
        k=d.argmax(); P.append(c[k]); res.append(c[k])
    return res
wc=np.argwhere(W)
# Ausgang: gerade Wand (>=10 Zellen), davor freie Flaeche
ex=None
for z,x in rng.permutation(np.argwhere(G==1)):
    s=[(z,(x+k)%N) for k in range(-6,7)]
    if all(G[a,b]==1 for a,b in s) and all(G[(z+q)%N,(x+k)%N]==0 for k in range(-6,7) for q in range(1,9)) and W[(z+6)%N,x]:
        ex=(int(z),int(x)); break
start=far(wc,1,[np.array(ex)],0)[0]
fus=far(wc,12,[start,np.array(ex)],0); wat=far(wc,8,fus+[start],0); bat=far(wc,8,fus+wat,0)
mon=far(wc,1,[start],0)[0]
P=lambda c:[round(float((c[1]+.5)*C),3),round(float((c[0]+.5)*C),3)]
# ---- Moebel (Poly Haven). Monster-Wege bleiben frei: W wird um jedes Stueck verkleinert, Zusammenhang geprueft
MASS=dict(SchoolChair_01=(.57,1.0,.68),metal_office_desk=(2.0,.79,.95),cardboard_box_01=(.39,.34,.52),WetFloorSign_01=(.30,.63,.36),Television_01=(.60,.46,.47),painted_wooden_cabinet_02=(1.0,2.57,.66),korean_public_payphone_01=(.40,.74,.30),wheelchair_01=(.66,.95,1.09),plastic_monobloc_chair_01=(.64,.88,.63))
TEIL={ # Teilkoerper (x0,y0,z0,x1,y1,z1, Farbe) fuer den Schattenwurf, Blick nach +z
 'SchoolChair_01':[(-.2,.42,-.2,.2,.46,.22,(.3,.2,.1)),(-.2,.6,-.26,.2,.98,-.22,(.3,.2,.1)),(-.2,0,-.24,-.17,.42,.22,(.2,.2,.2)),(.17,0,-.24,.2,.42,.22,(.2,.2,.2))],
 'plastic_monobloc_chair_01':[(-.25,.38,-.22,.25,.43,.26,(.6,.6,.58)),(-.24,.43,-.3,.24,.86,-.24,(.6,.6,.58)),(-.28,0,-.28,-.24,.62,.26,(.6,.6,.58)),(.24,0,-.28,.28,.62,.26,(.6,.6,.58))],
 'metal_office_desk':[(-1,.73,-.47,1,.79,.47,(.3,.3,.28)),(-.98,.05,-.42,-.55,.73,.42,(.3,.3,.28)),(.55,.05,-.42,.98,.73,.42,(.3,.3,.28))],
 'painted_wooden_cabinet_02':[(-.49,.05,-.31,.49,2.55,.29,(.3,.3,.25))],'korean_public_payphone_01':[],'wheelchair_01':[],'boombox':[(-.35,0,-.09,.35,.4,.09,(.1,.1,.1))],'marble_bust_01':[(-.1,0,-.1,.1,.5,.1,(.6,.6,.58))],
 'cardboard_box_01':[(-.19,0,-.25,.19,.34,.25,(.4,.27,.13))],'WetFloorSign_01':[(-.14,0,-.16,.14,.6,.16,(.6,.45,.05))],'Television_01':[(-.29,.02,-.22,.29,.45,.22,(.12,.1,.08))]}
moebel=[];boxen=[];BEWEGLICH={'SchoolChair_01','plastic_monobloc_chair_01','WetFloorSign_01','wheelchair_01'}
tabu=[np.array(c) for c in[ex,(ex[0]+4,ex[1]),start,mon]+fus+wat+bat]
muss=list(tabu[2:])
def stell(typ,x,z,q,y=0.,jit=0.):
    moebel.append([typ,round(x,3),round(y,3),round(z,3),round(q*np.pi/2+jit,3)])
    if typ in BEWEGLICH: return # Schatten kommt im Spiel dazu
    for a0,b0,c0,a1,b1,c1,col in TEIL[typ]:
        if q%2: a0,a1,c0,c1=(c0,c1,-a1,-a0) if q==1 else (-c1,-c0,a0,a1)
        elif q==2: a0,a1,c0,c1=-a1,-a0,-c1,-c0
        boxen.append([x+a0,y+b0,z+c0,x+a1,y+b1,z+c1,*col])
def versuch(typ,wand,extra=0):
    global W
    w,h,d=MASS[typ]
    for _ in range(4000):
        z,x=ri(2,N-2),ri(2,N-2);q=ri(0,4); 
        if G[z,x]: continue
        hx,hz=(w/2,d/2) if q%2==0 else (d/2,w/2); X0,Z0=(x+.5)*C,(z+.5)*C
        dx,dz=[(0,1),(1,0),(0,-1),(-1,0)][q]   # Blickrichtung +z gedreht
        if wand:
            k=1
            while k<9 and G[(z-dz*k)%N,(x-dx*k)%N]!=1: k+=1
            if k>=9: continue
            X0,Z0=[(X0,(z-k+1)*C+hz+.04),((x-k+1)*C+hx+.04,Z0),(X0,(z+k)*C-hz-.04),((x+k)*C-hx-.04,Z0)][q]
        if not(1<X0<71 and 1<Z0<71): continue
        c0,c1=int((X0-hx+.02)/C),int((X0+hx-.02)/C);r0,r1=int((Z0-hz+.02)/C),int((Z0+hz-.02)/C)
        if (G[r0:r1+1,c0:c1+1]!=0).any() or any(np.abs((np.array([Z0/C,X0/C])-t+N/2)%N-N/2).max()<5+max(hx,hz)/C for t in tabu): continue
        m=int(.75/C)+1; W2=W.copy(); zz,xx=np.mgrid[r0-m:r1+m+1,c0-m:c1+m+1]; e=np.hypot(np.maximum(0,np.abs((xx+.5)*C-X0)-hx),np.maximum(0,np.abs((zz+.5)*C-Z0)-hz))<.72; W2[zz[e]%N,xx[e]%N]=False
        l=comps(W2); i_,c_=np.unique(l[l>0],return_counts=True)
        if c_.max()<c_.sum()-0: 
            if c_.sum()-c_.max()>25: continue
            W2=l==i_[c_.argmax()]
        if not all(W2[tuple(t)] for t in muss): continue
        W=W2; tabu.append(np.array([Z0/C,X0/C])); return X0,Z0,q
for k in range(5):
    p=versuch('metal_office_desk',True)
    if p:
        X0,Z0,q=p; stell('metal_office_desk',X0,Z0,q)
        if k%2==0: ox=.45; stell('Television_01',X0+(ox if q%2==0 else 0),Z0+(ox if q%2 else 0),q,.79)
        else: stell('cardboard_box_01',X0-(.5 if q%2==0 else 0),Z0-(.5 if q%2 else 0),q,.79)
for typ,n,wd in[('SchoolChair_01',9,False),('plastic_monobloc_chair_01',6,False),('cardboard_box_01',9,True),('WetFloorSign_01',3,False),('Television_01',2,True)]:
    for k in range(n):
        p=versuch(typ,wd)
        if p:
            X0,Z0,q=p; stell(typ,X0,Z0,q,0.,0. if wd else float(rng.uniform(-.25,.25)))
            if typ=='cardboard_box_01' and k%3==0: stell(typ,X0+.02,Z0-.01,q,.342,.12)
# zweite Runde: Verstecke, Telefone, Rollstuehle, mehr zum Durchsuchen
for typ in('boombox','marble_bust_01','boombox','marble_bust_01','Television_01'):
    p=versuch('metal_office_desk',True)
    if p: X0,Z0,q=p; stell('metal_office_desk',X0,Z0,q); s=.55 if q in(0,3) else -.55; stell(typ,X0+(s if q%2==0 else 0),Z0+(s if q%2 else 0),q,.79)
for typ,n,wd in[('painted_wooden_cabinet_02',7,True),('korean_public_payphone_01',4,True),('wheelchair_01',4,False),('cardboard_box_01',6,True),('SchoolChair_01',4,False)]:
    for k in range(n):
        p=versuch(typ,wd)
        if p: X0,Z0,q=p; o=.035 if typ=='korean_public_payphone_01' else 0; dx,dz=[(0,1),(1,0),(0,-1),(-1,0)][q]; stell(typ,X0-dx*o,Z0-dz*o,q,.92 if o else 0.,0. if wd else float(rng.uniform(-.6,.6)))
for c in fus: x_,z_=P(c); boxen.append([x_-.19,0,z_-.25,x_+.19,.34,z_+.25,.4,.27,.13])
print('moebel',len(moebel),'begehbar',W.mean().round(3))
json.dump(dict(N=N,C=C,H=H,ausgang=P(ex),start=P(start),monster=P(mon),sicherungen=[P(c) for c in fus],wasser=[P(c) for c in wat],batterien=[P(c) for c in bat],lampen=lamps,moebel=moebel,boxen=boxen,
  grid=''.join(map(str,G.ravel())),frei=''.join('1' if q else '0' for q in W.ravel())),open(out+'/level.json','w'))
import cv2
im=np.where(G[...,None]==1,[40,60,70],np.where(G[...,None]==2,[120,200,120],np.where(G[...,None]==3,[200,120,120],[150,220,235]))).astype(np.uint8); im[~W&(G==0)]=(im[~W&(G==0)]*.85).astype(np.uint8)
im=cv2.resize(im,None,fx=4,fy=4,interpolation=0)
for x,z,s in lamps: cv2.rectangle(im,(int(x/C*4),int(z/C*4)),(int(x/C*4)+15,int(z/C*4)+7),[(90,90,90),(255,255,255),(0,160,255),(0,160,255),(0,160,255)][s],-1)
for c,k in [(ex,(0,200,0)),(start,(255,0,0)),(mon,(0,0,255))]+[(f,(255,0,255)) for f in fus]: cv2.circle(im,(int(c[1]*4+2),int(c[0]*4+2)),9,k,-1)
cv2.imwrite(sys.argv[3] if len(sys.argv)>3 else 'level.png',im)
