"""work/monster.npz -> kompaktes Binaerformat fuer das Spiel"""
import numpy as np, sys, json, struct, sdf, cv2
d=np.load(sys.argv[1]); out=sys.argv[2]; P,U,I,N,K,bi,bw=[d[k] for k in('P','U','I','N','K','bi','bw')]; F=sdf.features()
ar=cv2.imread(out+'/monster_aorf.webp')[...,::-1]/255.; R=ar.shape[0]; px=np.clip((U*R).astype(int),0,R-1); s=ar[px[:,1],px[:,0]]; L=s[:,2]
X,Y,Z=P.T; ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# Wuchsrichtung: faellt mit der Schwerkraft, am Kopf strahlenfoermig abstehend (wie gezeichnet)
g=np.tile([0,-1.,0],(len(P),1)); g[:,0]+=np.sign(X)*.25; g[:,2]+=-.15
hd=ss(1.98,2.12,Y)[:,None]; rad=P-np.array([0,2.16,.02]); rad/=np.linalg.norm(rad,axis=1)[:,None]; g=g*(1-hd)+(rad+np.array([0,.25,-.35]))*hd
t=g-(g*N).sum(1,keepdims=True)*N; t/=np.linalg.norm(t,axis=1)[:,None]+1e-6
lift=.30+.45*hd[:,0]+.12*ss(1.7,1.95,Y)+.15*(np.abs(X)>.62)*(Y>1.2)
glen=np.clip(L*1.15*(.80+.35*((np.abs(X)>.6)&(Y>1.15)&(Y<1.6))+.25*ss(1.0,.7,Y)*ss(.3,.5,Y)),0,1); glen=np.where(L<.03,0,glen)
lo=P.min(0)-.001; sc=(P.max(0)-lo+.002)
q=lambda a,b:np.clip(np.round(a),*b)
V=[("pos",q((P-lo)/sc*65535,(0,65535)).astype('<u2'),3),("uv",q(U*65535,(0,65535)).astype('<u2'),2),("nrm",q(N*127,(-127,127)).astype('i1'),3),("dir",q(t*127,(-127,127)).astype('i1'),3),
 ("bi",bi.astype('u1'),4),("bw",q(bw*255,(0,255)).astype('u1'),4),("fur",np.stack([q(glen*255,(0,255)),q(lift*255,(0,255)),q(s[:,0]*255,(0,255)),q(K*64,(0,255))],1).astype('u1'),4)]
TV,TN=d['TV'],d['TN']; V+= [("tpos",q((TV-lo)/sc*65535,(0,65535)).astype('<u2'),3),("tnrm",q(TN*127,(-127,127)).astype('i1'),3),("tbone",d['TB'].astype('u1'),1),("idx",I.astype('<u2') if len(P)<65536 else I.astype('<u4'),3),("tidx",d['TI'].astype('<u2'),3)]
b=b'';H=[]
for n,a,k in V:
    b+=b'\0'*(-len(b)%4); H.append(dict(n=n,t=a.dtype.str.strip('<|'),k=k,o=len(b),c=len(a))); b+=a.tobytes()
h=json.dumps(dict(lo=lo.tolist(),sc=sc.tolist(),bones=[[n,p,list(q_)] for n,p,q_ in sdf.BONES],parts=H,eye=F['eye'].tolist(),lid=F['lid'].tolist(),slit=F['slit'].tolist(),eyeL=F['eyeL'].tolist(),eyeR=F['eyeR'].tolist())).encode(); h+=b' '*(-len(h)%4)
import base64; json.dump(base64.b64encode(struct.pack('<I',len(h))+h+b).decode(),open(out+'/monster.b64.json','w')); print('monster.bin',(len(h)+len(b))//1024,'KB')
