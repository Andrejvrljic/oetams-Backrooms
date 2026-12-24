"""level.json -> bake -> Lightmaps/Proben fuer das Spiel.  Aufruf: run_bake.py <bake-binary> <levelordner> <tmpdir> [strahlen]"""
import json, sys, struct, subprocess, numpy as np, cv2, os
exe,lv,tmp=sys.argv[1:4]; R=sys.argv[4] if len(sys.argv)>4 else '196'
J=json.load(open(lv+'/level.json')); N=J['N']; S=2048
alb=dict(boden=(.27,.215,.105),decke=(.60,.56,.44),wand=(.56,.47,.215))
if os.path.exists(lv+'/albedo.json'): alb.update(json.load(open(lv+'/albedo.json')))
boxes=J.get('boxen',[])
with open(tmp+'/in.bin','wb') as f:
    f.write(np.frombuffer(J['grid'].encode(),np.uint8).__sub__(48).tobytes()); f.write(struct.pack('<i',len(J['lampen'])))
    for x,z,s in J['lampen']: f.write(struct.pack('<ffi',x,z,s))
    for k in('boden','decke','wand'): f.write(struct.pack('<3f',*alb[k]))
    f.write(struct.pack('<i',len(boxes)))
    for b in boxes: f.write(struct.pack('<9f',*b))
if R!='0': subprocess.run([exe,tmp+'/in.bin',tmp+'/out.bin',R],check=True)
b=open(tmp+'/out.bin','rb').read(); nf=struct.unpack_from('<i',b)[0]; o=4
F=np.frombuffer(b,np.dtype([('cx','i4'),('cz','i4'),('side','i4'),('len','i4'),('z0','f4'),('z1','f4'),('u','i4'),('v','i4'),('w','i4'),('h','i4')]),nf,o); o+=nf*40
E=np.frombuffer(b,'<f4',S*S*6,o).reshape(S,S,6).copy(); o+=S*S*24
D=np.frombuffer(b,'<f4',S*S*3,o).reshape(S,S,3).copy(); o+=S*S*12
P=np.frombuffer(b,'<f4',120*120*3*9,o).reshape(3,120,120,9); o+=120*120*3*36
M=np.frombuffer(b,np.uint8,S*S,o).reshape(S,S).astype(np.float32)
# --- je Karte entrauschen (normierte Unschaerfe nur innerhalb gueltiger Texel derselben Flaeche)
def blur(a,m,s):
    k=cv2.GaussianBlur(m,(0,0),s,borderType=cv2.BORDER_REPLICATE)
    return cv2.GaussianBlur(a*m[...,None],(0,0),s,borderType=cv2.BORDER_REPLICATE)/np.maximum(k,1e-4)[...,None]
X=np.concatenate([E,D],2); Y=X.copy()
for u in(32,1056):
    pad=lambda a:np.pad(a[32:992,u:u+960],[(32,32),(32,32)]+[(0,0)]*(a.ndim-2),mode='wrap')
    a,m=pad(X),pad(M); bl=blur(a,m,.8); bl=np.where(m[...,None]>0,bl,0)
    # in Waende hinein fortsetzen, damit bilinear nichts dunkel wird
    mm=(m>0).astype(np.float32)
    for _ in range(3):
        k=np.ones((3,3),np.float32); c=cv2.filter2D(mm,-1,k); q=np.dstack([cv2.filter2D(bl[...,i]*mm,-1,k) for i in range(9)]); nw=(mm==0)&(c>0); bl[nw]=q[nw]/c[nw][:,None]; mm[nw]=1
    Y[0:1024,u-32:u+992]=bl
for f in F:
    s=np.s_[f['v']:f['v']+f['h'],f['u']:f['u']+f['w']]; a=cv2.GaussianBlur(X[s],(0,0),.8,borderType=cv2.BORDER_REPLICATE)
    if a.ndim==2: a=a[...,None]
    y0,y1,x0,x1=f['v']-2,f['v']+f['h']+2,f['u']-2,f['u']+f['w']+2; Y[y0:y1,x0:x1]=np.pad(a.reshape(f['h'],f['w'],9),[(2,2),(2,2),(0,0)],mode='edge')
E,D=Y[...,:6],Y[...,6:]
mx=float(np.percentile(E[M>0][:,:3],99.95)); enc=lambda a:(np.sqrt(np.clip(a/mx,0,1))*255+np.random.default_rng(0).random(a.shape)).clip(0,255).astype(np.uint8)
gm=mx*.6
cv2.imwrite(lv+'/licht.webp',enc(E[...,:3])[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,93])
cv2.imwrite(lv+'/flacker.webp',enc(E[...,3:]/.6)[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,88])
lum=E[...,:3].mean(2)+E[...,3:].sum(2); d=D/np.maximum(lum,1e-5)[...,None]*.5; l=np.linalg.norm(d,axis=2,keepdims=True); d/=np.maximum(l,1)
d=cv2.resize(d,(1024,1024),interpolation=cv2.INTER_AREA); cv2.imwrite(lv+'/richtung.webp',((d*.5+.5)*255).round().astype(np.uint8)[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,93])
p1=enc(P[...,:3]/4); p2=enc(P[...,3:6]/4/.6); pl=P[...,:3].mean(-1)+P[...,3:6].sum(-1); pd=((np.clip(P[...,6:]/np.maximum(pl,1e-5)[...,None],-1,1)*.5+.5)*255).round().astype(np.uint8)
import base64; json.dump(base64.b64encode(np.concatenate([p1,p2,pd],-1).tobytes()).decode(),open(lv+'/proben.b64.json','w'))
json.dump(dict(max=mx,gmax=gm,flaechen=[[int(f[k]) for k in('cx','cz','side','len')]+[round(float(f['z0']),3),round(float(f['z1']),3)]+[int(f[k]) for k in('u','v','w','h')] for f in F]),open(lv+'/flaechen.json','w'),separators=(',',':'))
print('max',mx,'median boden',np.median(E[32:992,32:992,:3][M[32:992,32:992]>0],0)); os.system(f'ls -la {lv}')
cv2.imwrite(tmp+'/lm.png',(np.clip(E[...,:3]/mx*2,0,1)**(1/2.2)*255).astype(np.uint8)[::2,::2,::-1])
