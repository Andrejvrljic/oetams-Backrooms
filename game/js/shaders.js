// Alle GLSL-Programme. Beleuchtung: vorberechnete GI-Lightmap + Lichtrichtung, Taschenlampe mit Schatten, Verdeckung durch das Monster.
export const LICHT = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uCam; uniform float uTime, uMax, uPower; uniform vec3 uFlick; uniform vec4 uDim;
uniform vec3 uFPos, uFDir; uniform vec3 uFCol; uniform mat4 uFMat; uniform highp sampler2D tFSh; uniform sampler2D tLampen;
uniform vec4 uOcc[12]; uniform vec3 uFog; uniform vec3 uTint;
const float H=2.7, L=72.0, PI=3.14159265;
float sq(float x){return x*x;}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.;a*=.5;}return s;}
float D_GGX(float nh,float a){float a2=a*a;float d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
float V_S(float nv,float nl,float a){float k=a*.5;return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k)+1e-4);}
vec3 F_S(vec3 f0,float vh){return f0+(1.-f0)*pow(1.-vh,5.);}
vec3 spec(vec3 n,vec3 v,vec3 l,float r,vec3 f0){float a=max(r*r,.002);vec3 h=normalize(v+l);float nl=max(dot(n,l),0.),nv=max(dot(n,v),1e-3);
  return D_GGX(max(dot(n,h),0.),a)*V_S(nv,nl,a)*nl*F_S(f0,max(dot(v,h),0.));}
// In der Naehe des Monsters geht dem Licht die Kraft aus
float dimAt(vec3 p){vec2 d=p.xz-uDim.xy;return 1.-uDim.w*(1.-smoothstep(uDim.z*.25,uDim.z,length(d)));}
// Spiegelung der Deckenlampen: Strahl bis zur Decke verfolgen und die Lampenkarte unscharf nachschlagen
vec3 lampRefl(vec3 p,vec3 r,float rough){ if(r.y<.03) return vec3(0); float t=(H-p.y)/r.y; vec2 q=(p.xz+r.xz*t)/L;
  float lod=log2(1.+rough*rough*t*46.); vec4 e=textureLod(tLampen,q,min(lod,6.)); float f=exp(-t*.11);
  return uTint*(e.r*uPower+dot(e.gba,uFlick))*14.*f*dimAt(p); }
float flashShadow(vec3 p,float bias){ vec4 q=uFMat*vec4(p,1); q.xyz/=q.w; q.xyz=q.xyz*.5+.5; if(any(lessThan(q.xy,vec2(0)))||any(greaterThan(q.xy,vec2(1))))return 1.;
  float s=0.; vec2 px=1./vec2(textureSize(tFSh,0)); float a=hash(gl_FragCoord.xy)*6.283; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  float n=.05,f=40.; float zr=2.*n*f/(f+n-(q.z*2.-1.)*(f-n));
  for(int i=0;i<6;i++){ float g=float(i)*2.4; vec2 o=R*vec2(cos(g),sin(g))*sqrt((float(i)+.5)/6.)*2.2*px; float d=texture(tFSh,q.xy+o).r; float zd=2.*n*f/(f+n-(d*2.-1.)*(f-n)); s+=step(zr-bias,zd); }
  return s/6.; }
vec3 flash(vec3 p,out vec3 l,float bias){ l=uFPos-p; float d=length(l); l/=d; if(uFCol.r<=0.) return vec3(0);
  float c=dot(-l,uFDir); float ang=acos(clamp(c,-1.,1.)); float k=smoothstep(.52,.30,ang)*.35+smoothstep(.30,.05,ang)*.55+exp(-sq(ang/.075))*.7+.10*exp(-sq((ang-.23)/.018));
  if(k<=.002) return vec3(0); return uFCol*k/(d*d+.35)*flashShadow(p,bias+.004*d); }
// Weiche Verdeckung des Raumlichts durch die Koerperkugeln des Monsters
float monsterAO(vec3 p,vec3 n,vec3 ld){ float o=1.; for(int i=0;i<12;i++){ vec4 s=uOcc[i]; if(s.w<=0.) continue; vec3 d=s.xyz-p; float r2=dot(d,d); if(r2>9.) continue; float r=sqrt(r2); d/=r;
    float a=sq(s.w)/max(r2,sq(s.w)); float amb=max(dot(n,d)*.8+.2,0.)*a; float c=max(dot(ld,d),0.); float dir=smoothstep(sqrt(max(0.,1.-a))-.35,1.02,c)*step(0.,c)*min(1.,a*3.);
    o*=1.-clamp(.62*amb+.45*dir*exp(-r*.35),0.,.96);} return o; }
vec3 nebel(vec3 c,vec3 p){ float d=distance(p,uCam); float f=1.-exp(-sq(d*.036)); c=mix(c,uFog,f*.75); return mix(c,uFog*.55,smoothstep(24.,34.,d)); }
`;

export const RAUM_VS = /* glsl */`
precision highp float;
in vec3 position; in vec3 normal; in vec4 tangent; in vec2 uv; in vec2 uv2; in float aT;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec2 uOff;
out vec3 vP; out vec3 vW; out vec3 vN; out vec4 vT; out vec2 vUV; out vec2 vL; flat out float vTy;
void main(){ vec4 w=modelMatrix*vec4(position,1); vP=w.xyz; vW=position; vN=normal; vT=tangent; vUV=uv; vL=uv2; vTy=aT; gl_Position=projectionMatrix*viewMatrix*w; }`;

export const RAUM_FS = LICHT + /* glsl */`
in vec3 vP; in vec3 vW; in vec3 vN; in vec4 vT; in vec2 vUV; in vec2 vL; flat in float vTy; out vec4 o;
uniform sampler2D tLM,tFl,tDi; uniform sampler2D tA,tNo,tR; uniform sampler2D tDreck;
uniform vec4 uMat; // Skala, Normalenstaerke, Rauheit-Faktor, -
uniform vec3 uFarbe; uniform vec3 uMittel;
#if TYP==0
// Teppich: hexagonales Zufallskacheln (Mikkelsen) - keine sichtbare Wiederholung
void hexTile(vec2 st,out vec3 A,out vec3 NN,out float R){ mat2 toS=mat2(1.,0.,-.57735027,1.15470054); vec2 sk=toS*st*1.35; ivec2 b=ivec2(floor(sk)); vec3 t=vec3(fract(sk),0); t.z=1.-t.x-t.y; float s=step(0.,-t.z),s2=2.*s-1.;
  vec3 w=vec3(-t.z*s2,s-t.y*s2,s-t.x*s2); vec2 v1=vec2(b)+s,v2=vec2(b)+vec2(s,1.-s),v3=vec2(b)+vec2(1.-s,s); w=pow(w,vec3(6.)); w/=w.x+w.y+w.z;
  vec2 dx=dFdx(st),dy=dFdy(st); vec2 a=st+hash2(v1),c=st+hash2(v2),d=st+hash2(v3);
  A=textureGrad(tA,a,dx,dy).rgb*w.x+textureGrad(tA,c,dx,dy).rgb*w.y+textureGrad(tA,d,dx,dy).rgb*w.z;
  NN=textureGrad(tNo,a,dx,dy).rgb*w.x+textureGrad(tNo,c,dx,dy).rgb*w.y+textureGrad(tNo,d,dx,dy).rgb*w.z; R=textureGrad(tR,a,dx,dy).r*w.x+textureGrad(tR,c,dx,dy).r*w.y+textureGrad(tR,d,dx,dy).r*w.z; }
#endif
void main(){
  vec3 N=normalize(vN),T=normalize(vT.xyz),B=cross(N,T)*vT.w,V=normalize(uCam-vP); float dist=distance(uCam,vP);
  vec3 a,nm; float r; vec2 uv=vUV*uMat.x; float nass=0.,ao=1.;
#if TYP==0
  hexTile(uv,a,nm,r);
  float gr=texture(tDreck,vW.xz/7.2,2.2).r; float g2=texture(tDreck,vW.zx/2.4+.37,1.).r; float zone=vnoise(vW.xz/72.*10.+3.);
  nass=smoothstep(.58,.84,zone*.78+gr*.26); // feuchte Stellen im Teppich
  a*=mix(1.,.44,nass)*mix(.86,1.08,smoothstep(.2,.8,gr))*mix(.93,1.04,g2); r=mix(r,.34,nass*.85); 
#elif TYP==1
  // Deckenplatten 0,6 m: jede Platte bekommt eigenen Ausschnitt, Drehung und Vergilbung
  vec2 id=floor(vW.xz/.6),f=fract(vW.xz/.6); vec2 h=hash2(id+5.); vec2 q=f; if(h.x>.5) q.x=1.-q.x; if(h.y>.5) q.y=1.-q.y; if(hash(id)>.5) q=q.yx;
  vec2 off=floor(hash2(id+9.)*uMat.w); vec2 s=(off+q)/uMat.w; vec2 dx=dFdx(vW.xz/.6)/uMat.w,dy=dFdy(vW.xz/.6)/uMat.w;
  a=textureGrad(tA,s,dx,dy).rgb; nm=textureGrad(tNo,s,dx,dy).rgb; r=textureGrad(tR,s,dx,dy).r;
  if(hash(id)>.5) nm.xy=nm.yx; if(h.x>.5) nm.x=1.-nm.x; if(h.y>.5) nm.y=1.-nm.y;
  float al=hash(id+31.); a*=mix(.86,1.06,al); vec2 e=min(f,1.-f)*.6; float ed=min(e.x,e.y);
  // Wasserflecken aus der Dreck-Textur auf einzelnen Platten
  float fle=step(.90,hash(id+77.)); float w=texture(tDreck,f*.30+hash2(id)*.6,2.5).r; float ring=smoothstep(.40,.52,w)*(1.-.55*smoothstep(.54,.70,w)); a=mix(a,a*vec3(.62,.44,.22),fle*ring*.55);
  // T-Schienen
  float px=dist*.0012; float bar=1.-smoothstep(.0115-px,.0125+px,ed); float fu=smoothstep(.018+px,.012,ed)*(1.-bar); a=mix(a,a*.93,bar); a*=1.-.55*fu*min(1.,8./(dist+4.)); nm=mix(nm,vec3(.5,.5,1),bar); r=mix(r,.42,bar);
  nm.xy+=(hash2(id+3.)-.5)*.035;
#elif TYP==2
  // Tapetenbahnen 0,53 m mit Versatz und feiner Stosskante
  float bahn=floor(vUV.x/.53); float bx=fract(vUV.x/.53); vec2 q=vec2(vUV.x,vUV.y+hash(vec2(bahn,vTy))*uMat.w);
  a=texture(tA,q*uMat.x).rgb; nm=texture(tNo,q*uMat.x).rgb; r=texture(tR,q*uMat.x).r;
  float naht=smoothstep(.0035+dist*.0006,.0,min(bx,1.-bx)*.53)*min(1.,3./dist);
  float gr=texture(tDreck,vec2(vUV.x*.13+vTy*.13,vUV.y*.11),2.6).r, g2=texture(tDreck,vec2(vUV.x*.55,vUV.y*.07+vTy*.3),1.4).r, g3=texture(tDreck,vec2(vUV.x*.035+vTy*.37,.31)).r;
  float unten=smoothstep(.75,.0,vP.y),oben=smoothstep(2.15,2.7,vP.y); float feu=smoothstep(.52,1.02,gr*.62+.50*unten*g2+.34*oben*g2+.42*(g3-.45));
  a*=mix(.93,1.05,gr); a=mix(a,a*vec3(.66,.53,.32),feu*.85); a*=1.-.16*unten*smoothstep(.3,.8,g2); a*=1.-.35*naht; r=mix(r,.42,feu*.5);
#else
  a=texture(tA,uv).rgb; nm=texture(tNo,uv).rgb; r=texture(tR,uv).r; float gr=texture(tDreck,vUV*.45).r; a*=mix(.72,1.05,gr);
#endif
  a=a*uFarbe; nm=nm*2.-1.; nm.xy*=uMat.y; vec3 n=normalize(T*nm.x+B*nm.y+N*max(nm.z,.1)); r=clamp(r*uMat.z,.08,1.);
  vec3 lm=texture(tLM,vL).rgb; lm*=lm*uMax; vec3 fl=texture(tFl,vL).rgb; fl*=fl*uMax*.6;
  vec3 E=lm*uPower+uTint*dot(fl,uFlick); E*=dimAt(vP);
  vec3 dv=texture(tDi,vL).rgb*2.-1.; float dl=clamp(length(dv),0.,1.); vec3 ld=dv/max(dl,1e-3);
  float gN=max(dot(N,ld),.12); float k=mix(1.,clamp(dot(n,ld),0.,1.)/gN,min(dl*1.15,.92)); 
  float mo=monsterAO(vP,N,ld); E*=clamp(k,0.,2.2)*mo;
  vec3 c=a*E/PI; vec3 f0=vec3(.04);
  vec3 Ep=E/gN*dl; c+=spec(n,V,ld,max(r,.35),f0)*Ep*.5;
  float nv=max(dot(n,V),0.); vec3 F=f0+(max(vec3(1.-r),f0)-f0)*pow(1.-nv,5.);
  vec3 R=reflect(-V,n); vec3 rl=lampRefl(vP,R,r)*mo; float vis=smoothstep(.0,.6,max(E.r,E.g));
  c+=rl*F*vis*mix(.55,1.,nass); 
  vec3 l; vec3 FL=flash(vP,l,.02); if(FL.r>0.){ float nl=max(dot(n,l),0.); c+=FL*(a/PI*nl+spec(n,V,l,max(r,.2),f0)); }
  c+=a*uFCol*.0011/(1.+.10*dist*dist)*max(0.,dot(-V,uFDir)); // Streulicht der Lampe im Raum
  o=vec4(nebel(c,vP),1); }`;

export const TIEFE_FS = `precision highp float; out vec4 o; void main(){ o=vec4(1); }`;

export const LAMPE_FS = LICHT + /* glsl */`
in vec3 vP; in vec3 vW; in vec3 vN; in vec4 vT; in vec2 vUV; in vec2 vL; flat in float vTy; out vec4 o; uniform sampler2D tA; uniform sampler2D tDreck;
void main(){ float an=vTy<.5?0.:vTy<1.5?uPower:vTy<2.5?uFlick.x:vTy<3.5?uFlick.y:uFlick.z; an*=dimAt(vP);
  vec2 p=vUV; float rohr=exp(-sq((p.y-.27)/.085))+exp(-sq((p.y-.73)/.085)); float ende=smoothstep(0.,.07,p.x)*smoothstep(1.,.93,p.x);
  vec3 V=normalize(uCam-vP); float d=distance(uCam,vP); vec2 w=fract(vW.xz*62.)-.5; float pr=mix(1.-.20*smoothstep(.2,.5,max(abs(w.x),abs(w.y))),.93,smoothstep(1.5,5.,d));
  float dr=texture(tDreck,vW.xz*.7).r; float g=mix(.72,1.,smoothstep(.25,.6,dr));
  vec3 e=uTint*vec3(1.,1.0,1.04)*(8.+10.*rohr*ende)*pr*g*an; float cs=max(dot(V,vec3(0,-1,0)),0.); e*=mix(.62,1.,cs);
  vec3 aus=vec3(.42,.40,.33)*(.55+.25*rohr*ende)*pr*g; vec3 l; vec3 FL=flash(vP,l,.03); vec3 c=e+aus*(uFog*1.4+FL*max(-l.y,0.)/PI);
  o=vec4(nebel(c,vP),1); }`;

// ------------------------------------------------------------------ Monster
const HAUT = /* glsl */`
uniform mat4 uB[20]; uniform mat4 viewMatrix, projectionMatrix;
mat4 sk(vec4 bi,vec4 bw){ bw/=dot(bw,vec4(1)); return uB[int(bi.x+.5)]*bw.x+uB[int(bi.y+.5)]*bw.y+uB[int(bi.z+.5)]*bw.z+uB[int(bi.w+.5)]*bw.w; }`;
export const M_LICHT = LICHT + /* glsl */`
uniform vec3 uPC[3],uPD[3];
void probe(vec3 p,out vec3 S,out vec3 D){ float h=clamp((p.y-.45)/.85,0.,1.94); int i=int(h); float f=h-float(i); S=mix(uPC[i],uPC[min(i+1,2)],f); D=mix(uPD[i],uPD[min(i+1,2)],f); }
vec3 irr(vec3 n,vec3 S,vec3 D){ return S*max(.25+.5*dot(n,D),.02); }`;

export const MONSTER_VS = /* glsl */`precision highp float; precision highp int;
in vec3 position,normal,fdir; in vec2 uv; in vec4 bi,bw,fur; ${HAUT}
uniform float uShells,uFurL; uniform vec3 uVel;
out vec3 vP,vNg; out vec2 vUV; out vec3 vM0,vM1,vM2; out float vH; out vec3 vTg; out float vK; out float vLen;
void main(){ mat4 M=sk(bi,bw); vM0=M[0].xyz;vM1=M[1].xyz;vM2=M[2].xyz; vUV=uv; vK=fur.w; vec3 p=position;
#ifdef SHELL
  float h=(float(gl_InstanceID)+1.)/uShells; vH=h; float len=fur.x*uFurL; vLen=fur.x; float li=.35+.5*fur.y; vec3 dir=normalize(normal*li+fdir*(1.-li)*h*1.6);
  p+=(normal*(.32+.30*fur.y)*h+fdir*h*h*.62)*len; vTg=normalize(mat3(M)*(normal*(.4)+fdir*(.35+1.1*h)));
#else
  vH=0.; vTg=vec3(0); vLen=fur.x;
#endif
  vec4 w=M*vec4(p,1); vNg=normalize(mat3(M)*normal); vP=w.xyz;
#ifdef SHELL
  vP+=(uVel+vec3(0,-.012,0))*h*h*fur.x; w.xyz=vP;
#endif
  gl_Position=projectionMatrix*viewMatrix*w; }`;

export const MONSTER_FS = M_LICHT + /* glsl */`
in vec3 vP,vNg; in vec2 vUV; in vec3 vM0,vM1,vM2; in float vH; in vec3 vTg; in float vK; in float vLen; out vec4 o;
uniform sampler2D tA,tNo,tR,tHaar; uniform float uWut;
float kk(vec3 T,vec3 V,vec3 L,float e){ float a=dot(T,normalize(V+L)); return pow(max(1.-a*a,0.),e*.5); }
void main(){ vec3 V=normalize(uCam-vP); vec3 S,D; probe(vP,S,D); S*=dimAt(vP); vec3 orm=texture(tR,vUV).rgb; vec3 a=texture(tA,vUV).rgb; a*=a*(.6+.4*a); // ~sRGB -> linear, leicht gesaettigt
  vec3 ld=normalize(D+vec3(0,1e-3,0)); vec3 l; 
#ifdef SHELL
  vec2 q=vUV*uHT/vK*1.; vec4 s=texture(tHaar,q); float clump=s.b; float hh=vH; float keep=s.r*(.62+.38*clump); float al=(keep-hh)/max(fwidth(keep)*1.2,.02)+.5; float rand=smoothstep(.04,.52,vLen); if(al<.35||rand<.04||s.r*.55+s.a*.45>rand*1.25) discard; // ausgefranster Haaransatz al=clamp(al,0.,1.);
  vec3 T=normalize(vTg); vec3 N=normalize(vNg); float dep=mix(.16,1.,pow(hh,1.15)); a=mix(a,vec3(dot(a,vec3(.3,.6,.1)))*vec3(1.14,.98,.62),.08+.24*clump); vec3 col=a*mix(.58,1.42,s.g)*mix(.80,1.10,clump)*mix(vec3(.62,.50,.36),vec3(1.08,1.04,.96),hh); 
  if(s.a>.80) col*=.16; // einzelne schwarze Haare wie in der Zeichnung
  float ao=orm.r*dep; vec3 E=irr(normalize(mix(N,vec3(0,1,0),.12)),S,D)*ao; vec3 c=col*E/PI*1.25;
  float sh=kk(T,V,ld,46.); float sh2=kk(normalize(T+N*.12),V,ld,12.); c+=(vec3(.050)*sh+col*.16*sh2)*S*.5*ao*smoothstep(-.2,.5,dot(N,ld)+.2);
  vec3 F=flash(vP,l,.07); if(F.r>0.){ float w=clamp((dot(N,l)+.45)/1.45,0.,1.); float tl=dot(T,l); float df=sqrt(max(0.,1.-tl*tl)); c+=F*dep*(col/PI*w*df*1.15+vec3(.045)*kk(T,V,l,60.)*w+col*.14*kk(normalize(T+N*.14),V,l,14.)*w); 
     }
  float rim=pow(1.-max(dot(N,V),0.),3.); c+=col*S*.035*rim*dep; o=vec4(nebel(c,vP),al);
#else
  vec3 on=texture(tNo,vUV).rgb*2.-1.; vec3 N=normalize(vM0*on.x+vM1*on.y+vM2*on.z); float fell=smoothstep(.12,.45,orm.b); a*=mix(1.,.42,fell); float r=mix(orm.g,.85,fell); 
  float ao=orm.r; vec3 E=irr(N,S,D)*ao; float dick=1.-fell; 
  vec3 c=a*E/PI; c+=a*vec3(.55,.16,.08)*irr(-N,S,D)*ao*.10*dick/PI*3.; // Unterhautstreuung
  vec3 f0=vec3(.045); float nv=max(dot(N,V),1e-3); c+=spec(N,V,ld,max(r,.22),f0)*S*length(D)*ao*.9*dick;
  vec3 R=reflect(-V,N); vec3 Fr=f0+(max(vec3(1.-r),f0)-f0)*pow(1.-nv,5.); c+=(lampRefl(vP,R,r)*.8+irr(R,S,D)/PI*.8)*Fr*ao*dick;
  vec3 F=flash(vP,l,.03); if(F.r>0.){ float nl=dot(N,l); vec3 w=clamp((vec3(nl)+vec3(.35,.12,.06)*dick)/(1.+vec3(.35,.12,.06)*dick),0.,1.); c+=F*(a/PI*w+spec(N,V,l,max(r,.16),f0))*mix(1.,ao,.6); }
  o=vec4(nebel(c,vP),1);
#endif
}`.replace('uniform float uWut;', 'uniform float uWut,uHT;');

export const STRAHN_VS = /* glsl */`precision highp float; precision highp int;
in vec2 position; in vec3 iP; in vec3 iN; in vec3 iD; in vec3 iC; in vec4 iBi,iBw,iK; in vec2 iUV; ${HAUT}
uniform sampler2D tA; uniform vec3 uCam,uVel; uniform float uPx,uTime,uSicht; out vec3 vP,vT2,vN2; out vec3 vC; out float vA; out float vt; out float vAO;
// iK: Laenge(m), Abstehen, Zufall, Typ (0 gelb, 1 schwarz, 2 Wimper)
void main(){ mat4 M=sk(iBi,iBw); mat3 R=mat3(M); vec3 p=(M*vec4(iP,1)).xyz; vec3 n=normalize(R*iN),d=normalize(R*iD); float t=position.y,z=iK.z; float len=iK.x; vec3 b=cross(n,d);
  float a=z*6.283*7.; vec3 st=normalize(n*iK.y+d*(1.-iK.y)+b*(fract(z*91.7)-.5)*.30+n*(fract(z*37.1)-.5)*.20);
  float dr=iK.w>1.5?0.:.55*(1.-iK.y*.7); float cu=iK.w>1.5?.0:.05;
  vec3 q=p+st*len*t+vec3(0,-1,0)*len*t*t*dr+(b*sin(t*5.+a)+n*cos(t*4.+a*1.3))*len*cu*t+(R*iC)*smoothstep(0.,1.,t)*.78+(uVel+vec3(sin(uTime*1.7+a),0,cos(uTime*1.3+a))*.004)*t*t*len*9.;
  if(iK.w>1.5) q+=n*len*t*t*.55; // Wimpern biegen nach aussen
  vec3 T=normalize(st+vec3(0,-1,0)*2.*t*dr+(b*cos(t*5.+a)*5.-n*sin(t*4.+a*1.3)*4.)*cu*t); vec3 V=uCam-q; float dist=length(V); vec3 side=normalize(cross(T,V));
  float w=(iK.w>1.5?.0021:iK.w>=1.?.00080:.00048)*(1.-.85*t*t); float mn=dist*uPx*.38; vA=pow(clamp(w/mn,0.,1.),.60); w=max(w,mn); if(iK.x<=0.) w=0.;
  q+=side*w*position.x; vP=q; vT2=T; vN2=n; vt=t; vec3 c=textureLod(tA,iUV,1.).rgb; c*=c; float r=fract(z*13.7);
  float bt=fract(iK.w)*2.; float lu=dot(c,vec3(.3,.6,.1)); // Ton je Bueschel und je Haar: von verfilztem Ocker bis zu ausgeblichenen Spitzen
  vec3 hc=mix(c,vec3(lu)*vec3(1.14,.98,.62),.20+.38*r*r); vec3 wz=hc*vec3(.42,.31,.20),sp=mix(hc*vec3(.96,.88,.80),hc*1.12+vec3(.050,.044,.018),smoothstep(.35,1.,r*.6+bt*.5));
  float schmutz=smoothstep(.75,.05,iP.y)*.45+.35*smoothstep(.72,.98,fract(bt*7.3));
  vC=iK.w>=1.?vec3(.020,.016,.012):mix(wz,sp,smoothstep(.05,.85,t))*mix(.62,1.16,bt)*(.66+.52*r)*mix(vec3(1),vec3(.52,.42,.34),schmutz); vAO=mix(.20,1.,smoothstep(0.,.70,t));
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1); }`;
export const STRAHN_FS = M_LICHT + /* glsl */`
in vec3 vP,vT2,vN2,vC; in float vA,vt,vAO; out vec4 o; float kk(vec3 T,vec3 V,vec3 L,float e){ float a=dot(T,normalize(V+L)); return pow(max(1.-a*a,0.),e*.5); }
void main(){ vec3 V=normalize(uCam-vP),T=normalize(vT2),N=normalize(vN2); vec3 S,D; probe(vP,S,D); S*=dimAt(vP); vec3 ld=normalize(D+vec3(0,1e-3,0)); vec3 l;
  vec3 c=vC*irr(normalize(N+vec3(0,.3,0)),S,D)/PI*1.25*vAO; c+=(vec3(.05)*kk(T,V,ld,60.)+vC*.2*kk(T,V,ld,14.))*S*.5*vAO*clamp(dot(N,ld)+.6,0.,1.);
  vec3 F=flash(vP,l,.09); if(F.r>0.){ float tl=dot(T,l); float w=clamp((dot(N,l)+.6)/1.6,0.,1.); c+=F*vAO*(vC/PI*sqrt(max(0.,1.-tl*tl))*w*1.2+(vec3(.06)*kk(T,V,l,70.)+vC*.18*kk(T,V,l,16.))*w); }
  o=vec4(nebel(c,vP),vA); }`;

export const AUGE_FS = M_LICHT + /* glsl */`
in vec3 vP,vNg; in vec2 vUV; in vec3 vM0,vM1,vM2; in float vH; in vec3 vTg; in float vK,vLen; out vec4 o; uniform sampler2D tA; uniform vec3 uCol; uniform float uGlanz,uGlut;
void main(){ vec3 N=normalize(vNg),V=normalize(uCam-vP); vec3 S,D; probe(vP,S,D); S*=dimAt(vP); vec3 ld=normalize(D+vec3(0,1e-3,0)),l;
#ifdef AUGE
  vec3 a=texture(tA,vUV).rgb; a*=a; vec2 eq=(vUV-.5)*2.; float ao=.70*smoothstep(1.02,.42,length(eq*vec2(1.12,1.)))*smoothstep(-.95,-.25,eq.y)*.95+.02; float r=.07;
#else
  vec3 a=uCol; float ao=.8; float r=.5;
#endif
  vec3 c=a*irr(N,S,D)*ao/PI*1.3+a*uGlut; vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.); float F=.04+.96*pow(1.-nv,5.); c+=(lampRefl(vP,R,r)*.55+irr(R,S,D)/PI*.7)*F*uGlanz+spec(N,V,ld,max(r,.16),vec3(.05))*S*.5*uGlanz;
  vec3 FL=flash(vP,l,.05); if(FL.r>0.) c+=FL*(a/PI*max(dot(N,l),0.)*1.2+spec(N,V,l,max(r,.12),vec3(.05))*uGlanz);
  o=vec4(nebel(c,vP),1); }`;

// ------------------------------------------------------------------ Einfache Gegenstaende (Probenlicht)
export const DING_VS = /* glsl */`precision highp float; in vec3 position,normal; in vec2 uv; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; out vec3 vP,vN; out vec2 vUV;
void main(){ vec4 w=modelMatrix*vec4(position,1); vP=w.xyz; vN=mat3(modelMatrix)*normal; vUV=uv; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const DING_FS = M_LICHT + /* glsl */`
in vec3 vP,vN; in vec2 vUV; out vec4 o; uniform sampler2D tA,tNo,tR; uniform vec4 uMat; uniform vec3 uFarbe,uGlow; uniform float uMetall,uAlpha,uAO;
void main(){ vec3 N0=normalize(vN),V=normalize(uCam-vP); vec2 uv=vUV*uMat.x; vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(uv),d2=dFdy(uv); vec3 t=cross(dp2,N0)*d1.x+cross(N0,dp1)*d2.x,b=cross(dp2,N0)*d1.y+cross(N0,dp1)*d2.y; float im=inversesqrt(max(max(dot(t,t),dot(b,b)),1e-12));
  vec3 nm=texture(tNo,uv).rgb*2.-1.; vec3 N=normalize(t*im*nm.x*uMat.y+b*im*nm.y*uMat.y+N0*nm.z); vec3 a=texture(tA,uv).rgb*uFarbe; float r=clamp(texture(tR,uv).r*uMat.z,.06,1.);
  vec3 S,D; probe(vP,S,D); S*=dimAt(vP); vec3 ld=normalize(D+vec3(0,1e-3,0)),l; vec3 f0=mix(vec3(.04),a,uMetall); float ao=mix(1.,smoothstep(-.02,.5,vP.y)*.6+.4,uAO); vec3 E=irr(N,S,D)*ao; vec3 c=a*(1.-uMetall)*E/PI;
  float nv=max(dot(N,V),1e-3); vec3 F=f0+(max(vec3(1.-r),f0)-f0)*pow(1.-nv,5.); vec3 R=reflect(-V,N); c+=(lampRefl(vP,R,r)*.7+irr(R,S,D)/PI)*F*ao+spec(N,V,ld,max(r,.2),f0)*S*length(D)*.6*ao;
  vec3 FL=flash(vP,l,.03); if(FL.r>0.) c+=FL*(a*(1.-uMetall)/PI*max(dot(N,l),0.)+spec(N,V,l,max(r,.12),f0)); c+=uGlow; o=vec4(nebel(c,vP),uAlpha); }`;

// ------------------------------------------------------------------ Nachbearbeitung
export const VOLL_VS = `precision highp float; in vec3 position; out vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0,1); }`;
export const DOWN_FS = `precision highp float; in vec2 u; out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float erst;
vec3 s(vec2 q){ vec3 c=min(texture(t,q).rgb,vec3(60.)); if(any(isnan(c))) c=vec3(0); if(erst>.5){ float l=max(c.r,max(c.g,c.b)); c*=1./(1.+l*.06);} return c; }
void main(){ vec3 a=s(u)*.125; a+=(s(u+px*vec2(-1,-1))+s(u+px*vec2(1,-1))+s(u+px*vec2(-1,1))+s(u+px*vec2(1,1)))*.125; a+=(s(u+px*vec2(-2,-2))+s(u+px*vec2(2,-2))+s(u+px*vec2(-2,2))+s(u+px*vec2(2,2)))*.03125; a+=(s(u+px*vec2(0,-2))+s(u+px*vec2(0,2))+s(u+px*vec2(-2,0))+s(u+px*vec2(2,0)))*.0625; o=vec4(a,1); }`;
export const UP_FS = `precision highp float; in vec2 u; out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float k;
void main(){ vec3 a=texture(t,u).rgb*4.; a+=(texture(t,u+px*vec2(-1,0)).rgb+texture(t,u+px*vec2(1,0)).rgb+texture(t,u+px*vec2(0,1)).rgb+texture(t,u+px*vec2(0,-1)).rgb)*2.; a+=texture(t,u+px*vec2(-1,-1)).rgb+texture(t,u+px*vec2(1,-1)).rgb+texture(t,u+px*vec2(-1,1)).rgb+texture(t,u+px*vec2(1,1)).rgb; o=vec4(a/16.*k,1); }`;
export const ENDE_FS = `precision highp float; in vec2 u; out vec4 o; uniform sampler2D t,tB; uniform vec2 uRes; uniform float uZeit,uBel,uKorn,uAb,uRot,uBlende,uStoer,uKam;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 agx(vec3 c){ // AgX-Tonemapping (T. Sobotka, Naeherung B. Wrensch)
  mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  c=M*max(c,1e-10); c=clamp((log2(c)+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
  float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.32)); l=dot(c,vec3(.2126,.7152,.0722)); c=l+1.18*(c-l);
  mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  return pow(clamp(I*c,0.,1.),vec3(2.2)); }
void main(){ vec2 q=u-.5; float as=uRes.x/uRes.y; vec2 r=q*vec2(as,1.); float r2=dot(r,r); float d=1.+uKam*(.055*r2+.03*r2*r2); vec2 p=q*d*(1.-.045*uKam)+.5;
  if(uStoer>0.){ float z=floor(p.y*90.); float n=h(vec2(z,floor(uZeit*24.))); p.x+=(n-.5)*.05*uStoer*step(.72,n)+.004*uStoer*sin(p.y*40.+uZeit*30.); }
  float ca=(.0012*uKam+.012*uStoer)*(.3+r2*2.); vec3 c=vec3(texture(t,p+q*ca).r,texture(t,p).g,texture(t,p-q*ca).b); if(any(isnan(c))) c=vec3(0);
  vec3 b=texture(tB,p).rgb; c=mix(c,b,.055); c*=uBel; c*=1.-smoothstep(.10,1.25,r2)*.62; c=mix(c,vec3(dot(c,vec3(.6,.3,.1)))*vec3(1.,.12,.08),uRot);
  c=agx(c); c=pow(c,vec3(1./2.2)); float lu=dot(c,vec3(.3,.6,.1));
  vec2 g=floor(u*uRes/max(1.,uRes.y/900.)); float gz=fract(uZeit*7.13)*91.; float n=h(g+gz)+h(g*1.7+gz+13.)-1.; c+=n*uKorn*mix(.042,.014,lu)*vec3(1.,.95,1.1); 
  c*=1.-uAb; c=mix(c,vec3(1.,.99,.93),uBlende); o=vec4(c,1); }`;
