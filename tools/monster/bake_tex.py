"""Backt die Monster-Texturen (Farbe, Objektraum-Normalen, AO/Rauheit/Fell) direkt aus SDF + Mikrodetails."""
import numpy as np, sys, time, cv2, math
import sdf, noise
from numba import njit, prange
SRC,OUT,RES=sys.argv[1],sys.argv[2],int(sys.argv[3]); T=time.time()
def log(*a): print(f"{time.time()-T:6.1f}s",*a,flush=True)
d=np.load(SRC); P,U,I,N=[d[k] for k in 'PUIN']; F=sdf.features(); A=sdf.args(F)
@njit(cache=True)
def raster(U,I,R):
    tri=np.full((R,R),-1,np.int32);bc=np.zeros((R,R,2),np.float32)
    for t in range(len(I)):
        a=U[I[t,0]]*R-.5;b=U[I[t,1]]*R-.5;c=U[I[t,2]]*R-.5
        D=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(D)<1e-9: continue
        for y in range(max(0,int(min(a[1],b[1],c[1]))-1),min(R-1,int(max(a[1],b[1],c[1]))+2)+1):
            for x in range(max(0,int(min(a[0],b[0],c[0]))-1),min(R-1,int(max(a[0],b[0],c[0]))+2)+1):
                v=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/D;w=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/D
                e=min(v,w,1-v-w)
                if e>=-1e-6 or (e>-.35 and tri[y,x]<0):
                    tri[y,x]=t;bc[y,x,0]=v;bc[y,x,1]=w
    return tri,bc
tri,bc=raster(U,I,RES); M=tri>=0; tt=I[tri[M]]; v=bc[M][:,0:1].astype(float);w=bc[M][:,1:2].astype(float);u=1-v-w
p=P[tt[:,0]]*u+P[tt[:,1]]*v+P[tt[:,2]]*w; log('texel',len(p))
def chunks(f,*a):
    return f(*a)
for _ in range(3):
    a,c=sdf.eval_full(p,*A); q=np.minimum(a,c); p-=sdf.grad(p,.001,*A)*np.clip(q,-.01,.01)[:,None]*.9
dist,claw=sdf.eval_full(p,*A); n=sdf.grad(p,.0012,*A); log('proj')
X,Y,Z=p.T; ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
fb=noise.fbm
# ------------------------------------------------------- Masken
isclaw=ss(.0015,-.0015,claw-dist) if False else (claw<dist).astype(float)
@njit(parallel=True,cache=True)
def pd(p,Q,xy):
    o=np.empty(len(p));t=np.empty(len(p))
    for i in prange(len(p)):
        m=9.
        for j in range(len(Q)-1):
            uu=Q[j+1]-Q[j];pp=p[i]-Q[j]
            if xy: h=(pp[0]*uu[0]+pp[1]*uu[1])/(uu[0]**2+uu[1]**2)
            else: h=(pp*uu).sum()/(uu*uu).sum()
            h=min(1.,max(0.,h));e=pp-uu*h
            q=math.sqrt(e[0]**2+e[1]**2+(0. if xy else e[2]**2))
            if q<m:m=q;t[i]=(j+h)/(len(Q)-1)
        o[i]=m
    return o,t
front=(Z>0)
dL,tL=pd(p,F['eyeL'],True);dR,tR=pd(p,F['eyeR'],True);dM,tM=pd(p,F['mouth'],True);dS,tS=pd(p,F['slit'],True)
far=~(front&(Y>1.9)); dL[far]=dR[far]=dM[far]=9; dS[~(front&(Y>1.4)&(Y<1.85)&(abs(X)<.5))]=9
dEy=np.minimum(dL,dR); E=F['eye']; LID=F['lid']
rE=np.sqrt(((X-E[0])/.9)**2+(Y-E[1])**2+((Z-E[2])*.7)**2); rLid=np.sqrt(((X-LID[0])/1.65)**2+(Y-LID[1])**2+((Z-LID[2])*.8)**2)
wob=fb(p,14,4,11)-.5
face=ss(.172,.080,np.sqrt((X/.92)**2+((Y-2.195)/1.10)**2)+wob*.075+.02*(fb(p,60,3,12)-.5))*ss(.11,.19,Z)
face=np.maximum(face,ss(.042,.012,dM+wob*.03))
bareE=ss(.125,.075,rE+wob*.05); bareL=ss(.072,.045,rLid+wob*.035)
wL,wR=np.array([-.82,1.19,.07]),np.array([.92,1.10,.09])
segd=lambda a,b:(lambda A_,U_:np.linalg.norm(p-A_-np.clip(((p-A_)@U_)/(U_@U_),0,1)[:,None]*U_,axis=1))(np.array(a,float),np.array(b,float)-np.array(a,float))
nL=segd((-.80,1.40,0),(-.82,.62,.10))<.185; nR=segd((.89,1.35,0),(.92,.45,.12))<.225
hL=nL*(X<-.62)*ss(1.215,1.13,Y+wob*.10); hR=nR*(X>.66)*ss(1.115,1.01,Y+wob*.12); hands=np.maximum(hL,hR)
bL=nL*ss(1.32,1.12,Y+wob*.22);bR=nR*ss(1.24,.98,Y+wob*.25);blood=np.maximum(bL,bR)
feet=ss(.17,.07,Y+wob*.06)*ss(.0,.16,Z); sole=ss(.03,.008,Y)
hx,hy=d['scar']; rs=np.sqrt(((X-hx))**2+((Y-hy))**2); scar=ss(.135,.05,rs+wob*.16+.05*(fb(p,30,3,13)-.5))*(Z>.15)
bare=np.clip(np.maximum.reduce([face,bareE,bareL,hands,feet*.95,sole,scar*ss(.30,.55,fb(p,34,3,14))*.95,isclaw]),0,1)
log('masken')
# ------------------------------------------------------- Mikrodetail-Hoehe (Meter)
def height(p,full=True):
    X,Y,Z=p.T
    w1=noise.worley(p,210,3); w2=noise.worley(p,95,4)
    pores=-np.clip(1-w1[:,0]*2.6,0,1)**2
    leather=np.clip(w2[:,1]*3.2,0,1)              # Hautfelderung
    warp=np.stack([fb(p,9,3,21),fb(p,9,3,31),fb(p,9,3,41)],1)-.5
    r1=fb(p+warp*.045,26,4,51,True); r2=fb(p+warp*.02,70,4,61,True)
    h=.00030*pores+.00042*leather+.0016*(r2-.6)*(.4+.6*bare)+.0030*(r1-.6)
    # Falten: strahlenfoermig um Augenschlitze/Mund/Brustaugen, quer am Hals
    def radial(cx,cy,k,sx=1,sy=1):
        a=np.arctan2((Y-cy)*sy,(X-cx)*sx); return a
    # Hoehlenlinien parallel zu den Schlitzen
    pl=np.sin((dEy+.010*(warp[:,0]))*2*np.pi/.0085)*ss(.045,.015,dEy)*ss(.008,.016,dEy)
    h+=.0011*pl
    pm=np.sin((dM+.012*warp[:,1])*2*np.pi/.0095)*ss(.05,.012,dM)*ss(.004,.010,dM); h+=.0009*pm
    # Zugfalten der Mundnaht
    xm=X+warp[:,2]*.02; h+=.0016*np.abs(np.sin(xm*2*np.pi/.052))**.6*-ss(.036,.006,dM)
    fr=np.sin((Y+warp[:,0]*.03+.012*np.cos(X*22))*2*np.pi/.016)*ss(2.31,2.335,Y)*face; h+=.0013*fr
    a=np.arctan2(Y-E[1],X-E[0]); h+=.0016*np.sin(a*26+warp[:,1]*16)*ss(.120,.085,rE)*ss(.050,.075,rE)
    h+=.0010*np.sin(rE*2*np.pi/.012+warp[:,0]*8)*ss(.120,.085,rE)*ss(.055,.075,rE)
    h+=.0013*np.sin((dS+warp[:,0]*.018)*2*np.pi/.0085)*ss(.055,.02,dS)*ss(.004,.012,dS)
    # Haende: Sehnen, Knoechelfalten, Adern
    hv=np.maximum(hands,blood*.6)
    vein=1-np.abs(2*fb(p+warp*.03,13,2,71)-1); h+=.0042*ss(.86,.97,vein)*hv*(1-isclaw)
    h+=.0020*(fb(p*np.array([.55,2.6,.55])+warp*.05,44,3,77,True)-.6)*hands+.0024*(fb(p+warp*.05,34,4,79,True)-.55)*hands
    h+=.0022*(fb(p*np.array([.6,1,2.4])+warp*.05,38,3,78,True)-.6)*feet
    # Krallen: Laengsrillen
    h=h*(1-isclaw)+isclaw*(.0006*fb(p*np.array([1,.12,.12]),420,3,81)+.0003*fb(p,300,3,83))
    # Narbengewebe
    h+=.0030*(fb(p+warp*.03,40,4,91,True)-.5)*scar
    return h
e=.00055
h0=height(p); up=np.where(np.abs(n[:,1:2])<.9,[[0,1.,0]],[[1.,0,0]]); t1=np.cross(up,n);t1/=np.linalg.norm(t1,axis=1)[:,None];t2=np.cross(n,t1)
# dM/dEy haengen von p ab -> fuer die Ableitung neu bestimmen
def hat(pp):
    global dEy,dM,dS,rE
    s=(dEy,dM,dS,rE)
    a,_=pd(pp,F['eyeL'],True);b,_=pd(pp,F['eyeR'],True);c,_=pd(pp,F['mouth'],True);g,_=pd(pp,F['slit'],True)
    a[far]=b[far]=c[far]=9;g[s[2]>8]=9
    dEy,dM,dS=np.minimum(a,b),c,g; rE=np.sqrt(((pp[:,0]-E[0])/.9)**2+(pp[:,1]-E[1])**2+((pp[:,2]-E[2])*.7)**2)
    r=height(pp); dEy,dM,dS,rE=s; return r
g1=(hat(p+t1*e)-h0)/e; g2=(hat(p+t2*e)-h0)/e; log('hoehe')
lim=lambda g:np.tanh(g/1.3)*1.3
nn=n-t1*lim(g1)[:,None]-t2*lim(g2)[:,None]; nn/=np.linalg.norm(nn,axis=1)[:,None]
# ------------------------------------------------------- AO (viertel Aufloesung)
def img(a): 
    o=np.zeros((RES,RES)+a.shape[1:],np.float32);o[M]=a;return o
rng=np.random.default_rng(1); g=rng.normal(size=(44,3)); g/=np.linalg.norm(g,axis=1)[:,None]
q=4; Ms=M[::q,::q]; idx=np.full((RES,RES),-1);idx[M]=np.arange(len(p)); si=idx[::q,::q][Ms]
ao=sdf.ao(p[si]+n[si]*.003,n[si],g,.45,*A); a=np.zeros(Ms.shape,np.float32);a[Ms]=ao; ww=Ms.astype(np.float32)
a=cv2.GaussianBlur(a,(0,0),1.1);ww=cv2.GaussianBlur(ww,(0,0),1.1)
AOi=cv2.resize(a,(RES,RES),interpolation=cv2.INTER_LINEAR)/np.maximum(cv2.resize(ww,(RES,RES),interpolation=cv2.INTER_LINEAR),1e-3); AO=np.clip(AOi[M],0,1); log('ao')
cav=np.clip((h0-cv2.GaussianBlur(img(h0),(0,0),RES/450)[M]/np.maximum(cv2.GaussianBlur(M.astype(np.float32),(0,0),RES/450)[M],.2))/.0011,-1,1)
# ------------------------------------------------------- Farbe (linear gemischt in sRGB-nahen Werten)
C=lambda *c:np.array(c,float)/255
def mix(a,b,t): return a+(b-a)*np.clip(t,0,1)[:,None]
f1=fb(p,3.2,5,101);f2=fb(p,11,5,111);f3=fb(p,46,4,121);f4=fb(p,160,3,131)
# Fellfarbe: Filzstiftgelb der Zeichnung (gemessen 167/164/1 bei Papier ~165/160/152) -> satt, aber organisch
fur=mix(np.tile(C(222,184,22),(len(p),1)),C(238,210,62),ss(.45,.72,f2))
fur=mix(fur,C(176,128,16),ss(.50,.74,f1)*.75)                 # Nikotin-/Schmutzschattierung
fur=mix(fur,C(120,84,20),ss(.56,.80,f2)*ss(.4,.7,f1)*.6)
# Strichstruktur des Filzstifts, dezent als Straehnenton
st=fb(p*np.array([1,.10,1]),70,3,141); fur=mix(fur,C(250,226,84),ss(.55,.8,st)*.55); fur=mix(fur,C(150,104,14),ss(.45,.22,st)*.45)
dirt=np.clip(ss(.62,.05,Y+(f2-.5)*.5)*.85+ss(.5,.95,1-AO)*.55,0,1); fur=mix(fur,C(74,54,28),dirt*(.35+.65*f3))
# Haut: fahl, gelblich, fleckig, mit Durchblutung
sk=mix(np.tile(C(192,164,84),(len(p),1)),C(212,190,122),ss(.4,.7,f2)); sk=mix(sk,C(150,98,52),ss(.52,.78,f1)*.7)
sk=mix(sk,C(150,84,62),ss(.55,.75,fb(p,24,4,151))*.26); sk=mix(sk,C(112,96,40),ss(.58,.78,fb(p,34,4,161))*.45)
vn_=1-np.abs(2*fb(p,17,3,171)-1); sk=mix(sk,C(104,70,74),ss(.90,.985,vn_)*.55)
spots=noise.worley(p,34,181)[:,0]; sk=mix(sk,C(70,44,22),ss(.20,.11,spots+.10*(f4-.5))*.75*ss(.45,.6,f1+.1))
sk=mix(sk,C(228,204,132),np.clip(cav,0,1)*.28); sk=mix(sk,C(70,40,20),np.clip(-cav,0,1)*.62)
sk=sk*(.86+.28*f4)[:,None]
# Gesicht: dunkle Hoehlen
sk=mix(sk,C(104,58,40),ss(.060,.012,dEy+wob*.016)*.80); sk=mix(sk,C(92,24,20),ss(.020,.009,dEy+wob*.006)*.75); sk=mix(sk,C(22,8,8),ss(.0125,.0075,dEy+wob*.002)*.96)
sk=mix(sk,C(96,40,32),ss(.034,.006,dM+wob*.014)*.70); sk=mix(sk,C(26,8,7),ss(.0062,.0030,dM)*.95)
drip=ss(.0085,.002,np.abs(X-np.interp(tM,[0,.12,.3,.5,.72,1],[-.098,-.075,-.04,.012,.05,.10])-.004*np.sin(Y*90)))
for x0,l in((-.071,.075),(-.02,.050),(.062,.095),(-.052+.0,.0)):
    if l: sk=mix(sk,C(48,10,8),ss(.0046,.0015,np.abs(X-x0-.003*np.sin(Y*110+x0*50)))*ss(l,l*.4,2.10-Y)*(Y<2.10)*(Z>.1)*.85)
# schwarze Traenenspuren aus den Augenschlitzen
for x0,yb,l in((-.070,2.19,.085),(-.062,2.19,.05),(.047,2.19,.10),(.055,2.19,.06)):
    sk=mix(sk,C(22,12,10),ss(.0055,.001,np.abs(X-x0-.004*np.sin(Y*70+x0*90)))*ss(l,0,yb-Y)*(Y<yb)*(Z>.1)*.8)
# Brustaugen: entzuendet
sk=mix(sk,C(150,34,26),ss(.112,.064,rE+wob*.03)*.82); sk=mix(sk,C(70,8,8),ss(.074,.058,rE+wob*.01)*.85)
sk=mix(sk,C(140,44,34),ss(.060,.012,dS+wob*.02)*.75); sk=mix(sk,C(150,6,8),ss(.0135,.007,dS)*.95)
sk=mix(sk,C(126,34,28),scar*ss(.35,.65,f3+.15)*.8); sk=mix(sk,C(46,10,10),scar*ss(.42,.66,f2)*.9); sk=mix(sk,C(40,8,8),scar*np.clip(-cav,0,1)*.8)
# Haende: rohes, blutrotes Fleisch (wie die roten Enden der Arme in der Zeichnung)
bl=mix(np.tile(C(104,16,14),(len(p),1)),C(146,38,28),ss(.4,.7,f3)); bl=mix(bl,C(44,6,8),ss(.44,.68,f2)*.9); bl=mix(bl,C(170,116,72),ss(.52,.70,fb(p,19,4,231))*.55); bl=mix(bl,C(186,92,66),np.clip(cav,0,1)*.35); bl=mix(bl,C(30,3,5),np.clip(-cav,0,1)*.7)
sk=mix(sk,bl,np.clip(hands*1.25*ss(.20,.42,f2+.18*hands),0,1))
sk=mix(sk,C(78,62,36),feet*(.35+.4*f2)); sk=mix(sk,C(40,32,22),sole*.8)
# Blut im Fell: Unterarme, unter dem roten Auge, unter dem Schlitz, Spritzer an der Huefte
bf=blood*ss(.25,.6,f3+.25*blood)
un=ss(.060,.015,np.abs(X-E[0]-.02*(f2-.5)*4))*ss(.34,.03,E[1]-.06-Y)*(Y<E[1]-.03)*(Z>.1)*ss(.30,.55,fb(p*np.array([1,.18,1]),60,3,191))
un2=ss(.045,.01,np.abs(X-LID[0]-.03-.02*(f2-.5)*4))*ss(.18,.01,LID[1]-.03-Y)*(Y<LID[1]-.01)*(Z>.1)*ss(.36,.6,fb(p*np.array([1,.18,1]),60,3,193))
sp=ss(.34,.18,noise.worley(p,26,201)[:,0])*ss(.26,.10,np.sqrt((X-hx-.09)**2+(Y-hy-.02)**2))*(Z>.1)
bf=np.clip(np.maximum.reduce([bf,un,un2*.8,sp,scar*.5*f3]),0,1)
fur=mix(fur,C(112,10,10),bf*.92); fur=mix(fur,C(48,5,6),bf*ss(.5,.75,f2)*.8)
sk=mix(sk,C(92,66,26),ss(.95,.35,face)*(face>.02)*(1-np.maximum.reduce([bareE,bareL,hands,feet]))*.75)
col=mix(fur,sk,ss(.12,.70,bare+.35*(f4-.5)))
cl=mix(np.tile(C(26,21,17),(len(p),1)),C(86,72,50),ss(.45,.8,fb(p*np.array([1,.2,.2]),160,3,211))*.6); cl=mix(cl,C(80,8,8),ss(.5,.7,f3)*hands*.7)
col=mix(col,cl,isclaw)
deep=ss(.0095,.0070,dEy); col=mix(col,C(3,2,2),deep)
# ------------------------------------------------------- Rauheit / Fell-Laenge
ro=.62-.14*np.clip(cav,0,1)+.12*(f3-.5); ro=ro-.30*ss(.5,.7,fb(p,20,4,221))*face
wet=np.clip(np.maximum.reduce([hands*ss(.3,.55,f3+.12),ss(.020,.010,dEy)*.35,ss(.012,.004,dM)*.45,ss(.100,.06,rE)*.55,ss(.022,.006,dS)*.8,scar*ss(.4,.6,f3)]),0,1)
ro=ro*(1-wet)+.20*wet; ro=ro+(1-ro)*np.maximum(ss(.017,.009,dEy),ss(.009,.004,dM)); ro=np.where(isclaw>.5,.30+.15*f3,ro); ro=np.clip(ro+.25*bf*(-1)*(1-bare),.12,1)
L=np.full(len(p),.78)
L*=1+.25*(f1-.5); L=np.where((Y>1.95),.60,L); L*=.55+.45*ss(.05,.35,Y); L=L*(1-ss(.10,.85,bare)); stop=np.clip(face+.7*np.maximum(bareE,bareL),0,1)*ss(.010,.030,dEy)*ss(.008,.02,dM)*ss(.072,.085,rE)*ss(.016,.03,dS); L=np.maximum(L,.13*stop*ss(.42,.6,f3))
R=lambda a:np.clip(a,0,1)
def dil(im,it):
    m=M.astype(np.uint8).copy();im=im.copy();k=np.ones((3,3),np.float32)
    for _ in range(it):
        b=cv2.filter2D(im*m[...,None].astype(np.float32) if im.ndim==3 else im*m,-1,k); c=cv2.filter2D(m.astype(np.float32),-1,k)
        nw=(m==0)&(c>0); im[nw]=(b[nw]/(c[nw][:,None] if im.ndim==3 else c[nw])); m[nw]=1
    im[m==0]=im[m==1].mean(0); return im
def save(name,a,q): cv2.imwrite(f'{OUT}/{name}.webp',(np.clip(dil(img(a.astype(np.float32)),10)[...,::-1],0,1)*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
save('monster_farbe',col,90); save('monster_normal',nn*.5+.5,92); save('monster_aorf',np.stack([R(AO*(1+.35*np.minimum(cav,0))),R(ro),R(L)],1),88)
# ------------------------------------------------------- Augapfel (planar von vorn, 512)
S=512; yy,xx=np.mgrid[0:S,0:S]; xx=(xx+.5)/S*2-1; yy=1-(yy+.5)/S*2; r=np.hypot(xx,yy); th=np.arctan2(yy,xx)
q=np.stack([xx.ravel(),yy.ravel(),np.zeros(S*S)],1); g=lambda f,o,s,rd=False:fb(q,f,o,s,rd).reshape(S,S)
def pol(fa,fr,s,o=4): return fb(np.stack([np.cos(th).ravel()*fa,np.sin(th).ravel()*fa,(r*fr).ravel()],1),1,o,s).reshape(S,S)
def m2(a,b,t): return a+(np.array(b)/255-a)*np.clip(t,0,1)[...,None]
c=np.ones((S,S,3))*np.array([150,104,70])/255; c=m2(c,[140,26,20],.35+.8*(g(5,4,301)-.35)); c=m2(c,[96,6,8],ss(.45,1,r)*.85)
v=1-np.abs(2*pol(7,2.4,311,5)-1); c=m2(c,[120,0,6],ss(.80,.96,v)*ss(.42,.7,r)*.95); v=1-np.abs(2*pol(15,5,321,4)-1); c=m2(c,[104,0,6],ss(.86,.97,v)*ss(.40,.6,r)*.8)
iris=ss(.50,.47,r+.02*(pol(6,1,331)-.5)); fib=pol(26,1.6,341,3); ic=m2(np.ones((S,S,3))*np.array([112,4,6])/255,[206,30,14],ss(.4,.75,fib)*ss(.12,.42,r)); ic=m2(ic,[40,0,4],ss(.37,.50,r)*.92); ic=m2(ic,[240,96,30],ss(.58,.78,fib)*ss(.32,.18,r)*.7)
c=c+(ic-c)*iris[...,None]; pu=((np.abs(xx)/.115)**1.7+(np.abs(yy)/.33)**1.7); c=m2(c,[2,0,0],ss(1.18,.92,pu+.08*(pol(18,1,351)-.5)))
c=c*(1-.55*ss(.72,1,r))[...,None]
cv2.imwrite(f'{OUT}/monster_auge.webp',(np.clip(c,0,1)[...,::-1]*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,92]); log('fertig')
