"""Anatomie des Monsters als Signed Distance Field (nach der Zeichnung).
Koordinaten in Metern, +z = Blickrichtung des Monsters, -x = links im Bild."""
import numpy as np
from numba import njit, prange
import math

# ---------------------------------------------------------------- Skelett (Ruhepose)
BONES = [  # name, parent, position
 ("root",-1,(0,0,0)),("pelvis",0,(0,.95,0)),("spine",1,(0,1.25,0)),("chest",2,(-.02,1.58,-.02)),
 ("neck",3,(0,1.95,.02)),("head",4,(0,2.10,.07)),
 ("uarmL",3,(-.42,1.80,-.02)),("farmL",6,(-.76,1.50,-.05)),("handL",7,(-.82,1.19,.07)),("fingL",8,(-.82,1.03,.09)),
 ("uarmR",3,(.40,1.78,-.02)),("farmR",10,(.85,1.44,-.05)),("handR",11,(.92,1.10,.09)),("fingR",12,(.92,.92,.11)),
 ("thighL",1,(-.32,.84,0)),("shinL",14,(-.50,.48,.08)),("footL",15,(-.54,.14,-.02)),
 ("thighR",1,(.32,.84,0)),("shinR",17,(.50,.48,.08)),("footR",18,(.54,.14,-.02)),
]
B = {n:np.array(p,float) for n,_,p in BONES}

@njit(inline='always')
def smin(a,b,k):
    h=max(k-abs(a-b),0.)/k
    return min(a,b)-h*h*h*k/6.
@njit(inline='always')
def smax(a,b,k): return -smin(-a,-b,k)
@njit(inline='always')
def cap(x,y,z,ax,ay,az,bx,by,bz,ra,rb):
    ux=bx-ax;uy=by-ay;uz=bz-az;px=x-ax;py=y-ay;pz=z-az
    h=(px*ux+py*uy+pz*uz)/(ux*ux+uy*uy+uz*uz)
    h=min(1.,max(0.,h));h2=h*h*(3-2*h)
    dx=px-ux*h;dy=py-uy*h;dz=pz-uz*h
    return math.sqrt(dx*dx+dy*dy+dz*dz)-(ra+(rb-ra)*h2)
@njit(inline='always')
def ell(x,y,z,cx,cy,cz,rx,ry,rz):
    px=(x-cx)/rx;py=(y-cy)/ry;pz=(z-cz)/rz
    k0=math.sqrt(px*px+py*py+pz*pz)
    k1=math.sqrt((px/rx)**2+(py/ry)**2+(pz/rz)**2)
    if k1<1e-9: return -min(rx,ry,rz)
    return k0*(k0-1.)/k1
@njit(inline='always')
def ss(a,b,x):
    t=min(1.,max(0.,(x-a)/(b-a)));return t*t*(3-2*t)

@njit(cache=True)
def hand(x,y,z,wx,wy,wz,s):
    """haengende Pranke: 3 Finger + Daumen; liefert (haut, krallen)"""
    m = 1. if wx<0 else -1.             # Daumen zeigt zur Koerpermitte
    d=ell(x,y,z,wx,wy-.085*s,wz+.02*s,.082*s,.105*s,.055*s)
    d=smin(d,cap(x,y,z,wx,wy+.05,wz-.01,wx,wy-.05*s,wz+.01,.085*s,.06*s),.06)
    c=9.
    for i in range(3):
        f=i-1.
        L=1.0 if i==1 else .88
        ax=wx+f*.050*s;ay=wy-.145*s;az=wz+.030*s
        bx=ax+f*.022*s;by=ay-.085*s*L;bz=az+.022*s
        ex=bx+f*.006*s;ey=by-.080*s*L;ez=bz-.030*s
        q=smin(cap(x,y,z,ax,ay+.03*s,az-.01*s,bx,by,bz,.029*s,.024*s),cap(x,y,z,bx,by,bz,ex,ey,ez,.026*s,.017*s),.012*s)
        q=smin(q,ell(x,y,z,bx,by,bz+.004*s,.029*s,.026*s,.028*s),.01*s)   # Knoechel
        q=smin(q,ell(x,y,z,ax,ay+.02*s,az+.012*s,.032*s,.032*s,.028*s),.015*s)
        d=smin(d,q,.022*s)
        gx=ex+f*.004*s;gy=ey-.045*s;gz=ez-.012*s
        k=smin(cap(x,y,z,ex,ey,ez+.004*s,gx,gy,gz,.0155*s,.010*s),cap(x,y,z,gx,gy,gz,gx,gy-.040*s,gz-.030*s,.010*s,.0015),.006)
        c=min(c,k)
    ax=wx+m*.060*s;ay=wy-.06*s;az=wz+.03*s
    bx=ax+m*.050*s;by=ay-.065*s;bz=az+.03*s
    ex=bx+m*.004*s;ey=by-.065*s;ez=bz-.005*s
    q=smin(cap(x,y,z,ax,ay,az,bx,by,bz,.034*s,.026*s),cap(x,y,z,bx,by,bz,ex,ey,ez,.026*s,.018*s),.012*s)
    d=smin(d,q,.03*s)
    c=min(c,cap(x,y,z,ex,ey,ez,ex-m*.004,ey-.065*s,ez-.022*s,.0155*s,.0015))
    return d,c

@njit(cache=True)
def foot(x,y,z,ax,s):
    m=-1. if ax<0 else 1.
    fx=ax+m*.03
    d=ell(x,y,z,fx,.085,.10,.150*s,.095,.235*s)
    c=9.
    for i in range(4):
        t=(i-1.5)
        tx=fx+t*.074*s;tz=.285*s-.018*t*t
        tt=ell(x,y,z,tx,.058,tz,.042*s,.050,.075*s)
        d=smin(d,tt,.03)
        k=smin(cap(x,y,z,tx,.066,tz+.045,tx+t*.006,.060,tz+.105,.021,.014),cap(x,y,z,tx+t*.006,.060,tz+.105,tx+t*.010,.018,tz+.165,.014,.002),.008)
        c=min(c,k)
    d=smax(d,-(y-.004),.02)   # flache Sohle
    return d,c

@njit(cache=True)
def base(x,y,z):
    """glatte Grundform ohne Gesicht/Brustaugen. liefert (koerper, krallen)"""
    d=ell(x,y,z,-.01,1.02,.05,.60,.37,.43)
    d=smin(d,ell(x,y,z,0.,.84,-.01,.56,.24,.37),.12)
    d=smin(d,ell(x,y,z,-.01,1.32,-.01,.435,.42,.36),.14)
    d=smin(d,ell(x,y,z,-.04,1.62,-.02,.47,.35,.37),.12)
    d=smin(d,ell(x,y,z,-.02,1.66,.12,.40,.24,.20),.12)     # breiter, flacher Brustkorb
    d=smin(d,cap(x,y,z,-.10,1.885,.13,-.36,1.90,.05,.035,.03),.07)  # Schluesselbeine
    d=smin(d,cap(x,y,z,.10,1.885,.13,.35,1.88,.05,.035,.03),.07)
    d=smin(d,ell(x,y,z,0.,1.80,-.17,.38,.25,.25),.12)      # Buckel
    d=smin(d,cap(x,y,z,-.01,1.82,-.03,0.,2.06,.05,.27,.165),.14)
    # Kopf
    h=ell(x,y,z,0.,2.225,.09,.172,.185,.178)
    h=smin(h,ell(x,y,z,0.,2.105,.165,.128,.085,.110),.07)  # Kiefer
    h=smin(h,ell(x,y,z,-.095,2.165,.165,.055,.045,.055),.05)
    h=smin(h,ell(x,y,z,.095,2.165,.165,.055,.045,.055),.05)
    h=smin(h,ell(x,y,z,0.,2.340,.160,.125,.034,.060),.05)  # Stirnwulst
    h=smax(h,-ell(x,y,z,-.150,2.105,.215,.050,.060,.060),.06) # eingefallene Wangen
    h=smax(h,-ell(x,y,z,.150,2.105,.215,.050,.060,.060),.06)
    h=smax(h,-ell(x,y,z,-.055,2.245,.330,.052,.085,.066),.05) # Augenhoehlen
    h=smax(h,-ell(x,y,z,.060,2.245,.330,.052,.085,.066),.05)
    d=smin(d,h,.09)
    # Arme (verschmelzen nur an der Schulter mit dem Rumpf)
    k=.004+.16*ss(1.50,1.78,y)
    a=smin(cap(x,y,z,-.42,1.80,-.02,-.76,1.50,-.05,.205,.150),cap(x,y,z,-.76,1.50,-.05,-.82,1.19,.07,.165,.105),.08)
    a=smin(a,ell(x,y,z,-.80,1.41,-.03,.13,.17,.14),.06)
    b=smin(cap(x,y,z,.40,1.78,-.02,.85,1.44,-.05,.200,.165),cap(x,y,z,.85,1.44,-.05,.92,1.10,.09,.185,.125),.08)
    b=smin(b,ell(x,y,z,.89,1.33,-.01,.165,.19,.165),.06)
    c=9.
    if y<1.40:
        h1,c1=hand(x,y,z,-.82,1.19,.07,1.0)
        h2,c2=hand(x,y,z,.92,1.10,.09,1.18)
        a=smin(a,h1,.05);b=smin(b,h2,.05);c=min(c1,c2)
    d=smin(d,a,k);d=smin(d,b,k)
    if y<1.2:
        kk=.14
        for s in (-1.,1.):
            l=smin(cap(x,y,z,s*.32,.84,0.,s*.50,.48,.08,.285,.200),cap(x,y,z,s*.50,.48,.08,s*.54,.14,-.02,.205,.150),.08)
            l=smin(l,ell(x,y,z,s*.52,.36,-.06,.17,.18,.15),.06)
            f,fc=foot(x,y,z,s*.54,1.)
            l=smin(l,f,.06);c=min(c,fc)
            d=smin(d,l,kk)
    if y<2.02 and not (z>.12 and y>1.44 and abs(x)<.42):   # Fettpolster und verfilzte Wuelste unter dem Fell
        w=ss(.16,.34,y)*(1.-ss(1.86,2.02,y))
        if y<1.25 and abs(x)>.62: w*=ss(1.12,1.24,y)
        d+=.017*w*(math.sin(11.3*x+4.1*math.sin(5.*y))*math.sin(9.7*y+3.*z)*math.sin(10.1*z+2.*x)+.55*math.sin(23.*x+7.*y)*math.sin(19.*y-5.*z)*math.sin(21.*z))
    return d,c

@njit(cache=True)
def surf_z(x,y):
    z=.75
    for _ in range(200):
        a,b=base(x,y,z);d=min(a,b)
        if d<1e-5: break
        z-=d*.8
        if z<-1: break
    return z

# ---------------------------------------------------------------- Merkmale
def features():
    F={}
    ex,ey=-.235,1.665
    ez=surf_z(ex,ey)
    F['eye']=np.array([ex,ey,ez-.020])
    cx,cy=.115,1.625
    P=[]
    for t in np.linspace(-1,1,13):
        x=cx+.088*t;y=cy-.016*t-.008*(1-t*t);P.append((x,y,surf_z(x,y)))
    F['slit']=np.array(P)
    F['lid']=np.array([cx,cy,surf_z(cx,cy)])
    P=[]
    for t in np.linspace(-1,1,17):
        x=.104*t+.004;y=2.112-.040*abs(t)**1.8+.004*math.sin(t*7);P.append((x,y,surf_z(x,y)))
    F['mouth']=np.array(P)
    L=[]
    for x0 in (-.060,.056):
        a=(x0-.010,2.178);b=(x0+.012,2.318)
        P=[(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t) for t in np.linspace(0,1,7)]
        L.append([(x,y,surf_z(x,y)) for x,y in P])
    F['eyeL'],F['eyeR']=np.array(L[0]),np.array(L[1])
    return F

@njit(cache=True)
def poly(x,y,z,P):
    m=9.;t=0.;n=len(P)-1
    for i in range(n):
        ux=P[i+1,0]-P[i,0];uy=P[i+1,1]-P[i,1];uz=P[i+1,2]-P[i,2]
        px=x-P[i,0];py=y-P[i,1];pz=z-P[i,2]
        h=min(1.,max(0.,(px*ux+py*uy+pz*uz)/(ux*ux+uy*uy+uz*uz)))
        dx=px-ux*h;dy=py-uy*h;dz=pz-uz*h
        q=math.sqrt(dx*dx+dy*dy+dz*dz)
        if q<m: m=q;t=(i+h)/n
    return m,t

@njit(cache=True)
def full(x,y,z,E,LID,SL,MO,E1,E2):
    d,c=base(x,y,z)
    if z>0. and 1.35<y<1.95 and abs(x)<.5:
        # offenes Brustauge: Wulst + Hoehle
        dx=x-E[0];dy=y-E[1];dz=z-E[2]
        d=smin(d,ell(x,y,z,E[0],E[1],E[2]-.006,.125,.120,.062),.085)
        # Oeffnung: hochkant-rautenfoermig wie in der Zeichnung
        op=(abs(dx)/.052)**1.55+(abs(dy)/.070)**1.55
        op=(op**(1/1.55)-1.)*.048
        d=smax(d,-max(op,-dz-.045),.014)
        d=smax(d,-(math.sqrt(dx*dx+dy*dy+dz*dz)-.0665),.006)
        # geschlossenes Auge: Lidwoelbung + Schlitz
        d=smin(d,ell(x,y,z,LID[0],LID[1],LID[2]-.014,.106,.064,.050),.035)
        q,t=poly(x,y,z,SL)
        w=.0105*(1.-.75*abs(2*t-1)**2.5)
        # Rinne entlang der Lidflaeche: Abstand nur in xy
        m=9.
        for i in range(len(SL)-1):
            ux=SL[i+1,0]-SL[i,0];uy=SL[i+1,1]-SL[i,1]
            h=min(1.,max(0.,((x-SL[i,0])*ux+(y-SL[i,1])*uy)/(ux*ux+uy*uy)))
            m=min(m,math.hypot(x-SL[i,0]-ux*h,y-SL[i,1]-uy*h))
        d=smax(d,-(max(m-w*.62,-(d+.016))),.010)
    if z>.05 and y>1.95:
        for P in (E1,E2):
            q,t=poly(x,y,z,P)
            m=9.
            for i in range(len(P)-1):
                ux=P[i+1,0]-P[i,0];uy=P[i+1,1]-P[i,1]
                h=min(1.,max(0.,((x-P[i,0])*ux+(y-P[i,1])*uy)/(ux*ux+uy*uy)))
                m=min(m,math.hypot(x-P[i,0]-ux*h,y-P[i,1]-uy*h))
            # wulstiger Rand + tiefer Schlitz
            d=smin(d,q-.012,.050)
            w=.0095*(1.-.55*abs(2*t-1)**3)
            d=smax(d,-max(m-w,-(d+.055)),.012)
        m=9.;tt=0.;n=len(MO)-1
        for i in range(n):
            ux=MO[i+1,0]-MO[i,0];uy=MO[i+1,1]-MO[i,1]
            h=min(1.,max(0.,((x-MO[i,0])*ux+(y-MO[i,1])*uy)/(ux*ux+uy*uy)))
            r=math.hypot(x-MO[i,0]-ux*h,y-MO[i,1]-uy*h)
            if r<m: m=r;tt=(i+h)/n
        q,t=poly(x,y,z,MO)
        d=smin(d,q-.004,.030)
        d=smax(d,-max(m-.0042*(1-.5*abs(2*tt-1)**4),-(d+.020)),.009)
    return d,c

@njit(parallel=True,cache=True)
def eval_full(P,E,LID,SL,MO,E1,E2):
    n=len(P);o=np.empty(n,np.float32);cl=np.empty(n,np.float32)
    for i in prange(n):
        d,c=full(P[i,0],P[i,1],P[i,2],E,LID,SL,MO,E1,E2)
        o[i]=d;cl[i]=c
    return o,cl

@njit(parallel=True,cache=True)
def grid(x0,y0,z0,h,nx,ny,nz,E,LID,SL,MO,E1,E2):
    G=np.empty((nx,ny,nz),np.float32)
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                d,c=full(x0+i*h,y0+j*h,z0+k*h,E,LID,SL,MO,E1,E2)
                G[i,j,k]=min(d,c)
    return G

@njit(cache=True)
def fd(x,y,z,E,LID,SL,MO,E1,E2):
    a,b=full(x,y,z,E,LID,SL,MO,E1,E2);return min(a,b)
@njit(parallel=True,cache=True)
def grad(P,e,E,LID,SL,MO,E1,E2):
    N=np.empty((len(P),3),np.float64)
    for i in prange(len(P)):
        x,y,z=P[i]
        a=fd(x+e,y-e,z-e,E,LID,SL,MO,E1,E2);b=fd(x-e,y-e,z+e,E,LID,SL,MO,E1,E2)
        c=fd(x-e,y+e,z-e,E,LID,SL,MO,E1,E2);d=fd(x+e,y+e,z+e,E,LID,SL,MO,E1,E2)
        gx=a-b-c+d;gy=-a-b+c+d;gz=-a+b-c+d
        l=math.sqrt(gx*gx+gy*gy+gz*gz)+1e-12
        N[i,0]=gx/l;N[i,1]=gy/l;N[i,2]=gz/l
    return N
@njit(parallel=True,cache=True)
def ao(P,N,dirs,R,E,LID,SL,MO,E1,E2):
    o=np.empty(len(P),np.float32)
    for i in prange(len(P)):
        nx,ny,nz=N[i];occ=0.;W=0.
        for j in range(len(dirs)):
            dx,dy,dz=dirs[j];c=dx*nx+dy*ny+dz*nz
            if c<=0.05: continue
            t=.012;s=1.
            for _ in range(14):
                d=fd(P[i,0]+dx*t,P[i,1]+dy*t,P[i,2]+dz*t,E,LID,SL,MO,E1,E2)
                if d<.001: s=0.;break
                s=min(s,8*d/t);t+=max(d,.01)
                if t>R:break
            occ+=c*(s if t<=R else max(s,.0));W+=c
        o[i]=occ/W
    return o
def args(F): return F['eye'],F['lid'],F['slit'],F['mouth'],F['eyeL'],F['eyeR']
