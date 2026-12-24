import numpy as np, math
from numba import njit, prange
@njit(inline='always')
def h3(i,j,k,s):
    n=(i*374761393+j*668265263+k*1274126177+s*69069)&0xffffffff
    n=((n^(n>>13))*1274126177)&0xffffffff
    n=((n^(n>>16))*2246822519)&0xffffffff
    return ((n^(n>>15))&0xffffff)/16777215.
@njit(cache=True)
def vn(x,y,z,s):
    i=math.floor(x);j=math.floor(y);k=math.floor(z);x-=i;y-=j;z-=k
    i=int(i);j=int(j);k=int(k)
    u=x*x*x*(x*(x*6-15)+10);v=y*y*y*(y*(y*6-15)+10);w=z*z*z*(z*(z*6-15)+10)
    def l(a,b,t): return a+(b-a)*t
    a=l(l(h3(i,j,k,s),h3(i+1,j,k,s),u),l(h3(i,j+1,k,s),h3(i+1,j+1,k,s),u),v)
    b=l(l(h3(i,j,k+1,s),h3(i+1,j,k+1,s),u),l(h3(i,j+1,k+1,s),h3(i+1,j+1,k+1,s),u),v)
    return l(a,b,w)
@njit(parallel=True,cache=True)
def fbm(P,f,oct,s,ridge=False,gain=.5):
    o=np.empty(len(P),np.float32)
    for q in prange(len(P)):
        a=1.;t=0.;W=0.;g=f
        for i in range(oct):
            v=vn(P[q,0]*g+i*17.3,P[q,1]*g+i*7.1,P[q,2]*g+i*3.7,s+i)
            if ridge: v=1-abs(2*v-1)
            t+=a*v;W+=a;a*=gain;g*=2.03
        o[q]=t/W
    return o
@njit(parallel=True,cache=True)
def worley(P,f,s):
    """liefert F1, F2-F1 (Zellgrenzen)"""
    o=np.empty((len(P),2),np.float32)
    for q in prange(len(P)):
        x=P[q,0]*f;y=P[q,1]*f;z=P[q,2]*f
        i=int(math.floor(x));j=int(math.floor(y));k=int(math.floor(z));a=9.;b=9.
        for di in range(-1,2):
            for dj in range(-1,2):
                for dk in range(-1,2):
                    I=i+di;J=j+dj;K=k+dk
                    dx=I+h3(I,J,K,s)-x;dy=J+h3(I,J,K,s+1)-y;dz=K+h3(I,J,K,s+2)-z
                    d=dx*dx+dy*dy+dz*dz
                    if d<a:b=a;a=d
                    elif d<b:b=d
        o[q,0]=math.sqrt(a);o[q,1]=math.sqrt(b)-math.sqrt(a)
    return o
