"""Laedt CC0-Fototexturen (ambientCG, Poly Haven) und bereitet sie fuer das Spiel auf.
Aufruf: holen.py <download-ordner> <game/assets>"""
import sys, os, json, base64, subprocess, struct, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
DL,OUT=sys.argv[1:3]; os.makedirs(DL,exist_ok=True)
def curl(u,f):
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f),exist_ok=True); subprocess.run(['curl','-sSfL','-m','170','-o',f+'.teil',u],check=True); os.rename(f+'.teil',f)
    return f
def acg(i,r='2K'):
    d=f'{DL}/{i}_{r}'; z=curl(f'https://ambientcg.com/get?file={i}_{r}-JPG.zip',d+'.zip'); subprocess.run(['unzip','-qo',z,'-d',d],check=True)
ACG=[('Carpet011','2K'),('OfficeCeiling001','2K'),('Wallpaper001A','2K'),('Wallpaper002C','1K'),('Carpet002','1K'),('Plastic010','1K'),('Metal032','1K'),('PaintedMetal004','1K')]
PH=['SchoolChair_01','metal_office_desk','cardboard_box_01','WetFloorSign_01','Television_01','plastic_monobloc_chair_01']
def ph(n):
    j=curl(f'https://api.polyhaven.com/files/{n}',f'{DL}/ph/{n}/files.json'); g=json.load(open(j))['gltf']['1k']['gltf']; curl(g['url'],f'{DL}/ph/{n}/{n}.gltf')
    for p,q in g['include'].items():
        assert '..' not in p and not p.startswith('/'); curl(q['url'],f'{DL}/ph/{n}/{p}')
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda a:acg(*a),ACG)); list(ex.map(ph,PH))
R=lambda i,k,r='1K':cv2.imread(f'{DL}/{i}_{r}/{i}_{r}-JPG_{k}.jpg')
def sp(n,a,q=86): cv2.imwrite(f'{OUT}/tex/{n}.webp',np.clip(a,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
def satz(n,i,r,gr=None,farbe=None,q=86):
    f=lambda a:a if gr is None else cv2.resize(a,(gr,gr),interpolation=cv2.INTER_AREA)
    c=f(R(i,'Color',r)).astype(np.float32); c=farbe(c) if farbe else c; sp(n+'_farbe',c,q); sp(n+'_normal',f(R(i,'NormalGL',r)),90); sp(n+'_rau',f(R(i,'Roughness',r)),80); return c
satz('boden','Carpet011','2K',2048,q=82); satz('decke','OfficeCeiling001','2K',2048)
# Tapete: Papierstruktur aus Wallpaper001A, blasser Druck aus dem Muster von Carpet002
m=cv2.cvtColor(R('Carpet002','Color'),cv2.COLOR_BGR2GRAY).astype(np.float32); m=cv2.GaussianBlur(m,(0,0),2.2); lo,hi=np.percentile(m,[4,92]); m=1-np.clip((m-lo)/(hi-lo),0,1); m=np.clip((m-.35)/.35,0,1)
def druck(c):
    g=cv2.resize(np.tile(m,(3,5)),(c.shape[1],c.shape[0]),interpolation=cv2.INTER_AREA)[...,None]; return c*(1-g*np.array([.12,.062,.05]))
satz('wand','Wallpaper001A','2K',2048,druck)
satz('leiste','Plastic010','1K',512); satz('metall','Metal032','1K',512)
satz('tuer','PaintedMetal004','1K',1024,lambda c:(lambda s:c*0+(cv2.cvtColor(np.clip(c,0,255).astype(np.uint8),cv2.COLOR_BGR2GRAY)[...,None]*.9)*(1-s)+c.max(2,keepdims=True)*np.array([.60,.66,.60])*s)(np.clip((c[...,2:3]-c[...,1:2])/160,0,1)))
g=cv2.cvtColor(R('Wallpaper002C','Color'),cv2.COLOR_BGR2GRAY); r=g.ravel().argsort().argsort().reshape(g.shape)/g.size; r=(r*.55+.45*(g.astype(float)-g.min())/(np.ptp(g)))*255; sp('dreck',np.repeat(r[...,None],3,2),88)
# ---- Poly-Haven-Modelle -> kompaktes Format
IDX={}
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; K={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
for n in PH:
    d=f'{DL}/ph/{n}'; G=json.load(open(f'{d}/{n}.gltf')); bufs=[open(f"{d}/{b['uri']}",'rb').read() for b in G['buffers']]
    def acc(i):
        a=G['accessors'][i];v=G['bufferViews'][a['bufferView']];t=CT[a['componentType']];k=K[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);s=v.get('byteStride',0);b=bufs[v['buffer']];e=np.dtype(t).itemsize*k
        if s and s!=e: return np.stack([np.frombuffer(b,t,k,o+j*s) for j in range(a['count'])])
        return np.frombuffer(b,t,a['count']*k,o).reshape(-1,k)
    P=[];N=[];U=[];I=[];off=0; mats=[]
    def besuch(i,M):
        global off
        q=G['nodes'][i]; L=np.eye(4)
        if 'matrix' in q: L=np.array(q['matrix']).reshape(4,4).T
        else:
            x,y,z,w=q.get('rotation',[0,0,0,1]); Rm=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); L[:3,:3]=Rm*np.array(q.get('scale',[1,1,1])); L[:3,3]=q.get('translation',[0,0,0])
        M=M@L
        if 'mesh' in q:
            for p in G['meshes'][q['mesh']]['primitives']:
                a=p['attributes'];v=acc(a['POSITION']);P.append(v@M[:3,:3].T+M[:3,3]); nn=acc(a['NORMAL'])@np.linalg.inv(M[:3,:3]);N.append(nn/np.linalg.norm(nn,axis=1)[:,None]);U.append(acc(a['TEXCOORD_0']));I.append(acc(p['indices']).ravel().astype(np.uint32)+off);off+=len(v);mats.append(p.get('material',0))
        for c in q.get('children',[]): besuch(c,M)
    off=0
    for r in G['scenes'][G.get('scene',0)]['nodes']: besuch(r,np.eye(4))
    mm=max(set(mats),key=mats.count); sel=[k for k,z in enumerate(mats) if z==mm]
    if len(set(mats))>1: print('  mehrere Materialien',n,[(G['materials'][z]['name'],sum(len(I[k]) for k in range(len(mats)) if mats[k]==z)//3) for z in set(mats)])
    P=np.vstack(P).astype(np.float32);N=np.vstack(N);U=np.vstack(U).astype(np.float32);I=np.concatenate(I)
    ct=(P.min(0)+P.max(0))/2; P-=[ct[0],P[:,1].min(),ct[2]]
    b=struct.pack('<II',len(P),len(I))+P.astype('<f4').tobytes()+U.astype('<f4').tobytes()+np.clip(np.round(np.c_[N,np.zeros(len(N))]*127),-127,127).astype('i1').tobytes()+I.astype('<u4').tobytes(); json.dump(base64.b64encode(b).decode(),open(f'{OUT}/dinge/{n}.b64.json','w'))
    M=G['materials'][mm]; T=lambda r:cv2.imread(f"{d}/{G['images'][G['textures'][r['index']]['source']]['uri']}"); pb=M['pbrMetallicRoughness']; c=T(pb['baseColorTexture']); arm=T(pb['metallicRoughnessTexture']) if 'metallicRoughnessTexture' in pb else None; no=T(M['normalTexture'])
    w=lambda k,a,q:cv2.imwrite(f'{OUT}/dinge/{n}_{k}.webp',a,[cv2.IMWRITE_WEBP_QUALITY,q]); w('farbe',c,84); w('normal',cv2.resize(no,(512,512),interpolation=cv2.INTER_AREA),86)
    if arm is not None: w('rau',cv2.resize(np.dstack([arm[...,0],arm[...,1],arm[...,1]]),(512,512),interpolation=cv2.INTER_AREA),80)
    IDX[n]=dict(gr=np.ptp(P,0).round(3).tolist(),dreiecke=len(I)//3); print(n,IDX[n])
json.dump(IDX,open(f'{OUT}/dinge/index.json','w'))
lin=lambda f:((cv2.imread(f'{OUT}/tex/{f}_farbe.webp')[...,::-1]/255.)**2.2).mean((0,1)).round(3).tolist()
print({k:lin(k) for k in('boden','decke','wand','leiste','tuer')})
