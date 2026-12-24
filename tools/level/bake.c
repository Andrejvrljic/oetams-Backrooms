// Licht-Baker fuer Ebene 0: direktes Flaechenlicht + 4 diffuse Lichtspruenge (Radiosity-Gathering, Strahlen per DDA)
// Ausgabe: Lightmap (6 Kanaele: RGB Dauerlicht, 3 Flackergruppen), Hauptlichtrichtung, Probenraster, Wandflaechen
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
#include <omp.h>
#define N 240
#define C 0.3f
#define L 72.f
#define H 2.7f
#define S 2048
#define TX 0.075f
static uint8_t G[N][N]; static float lo[N][N],hi[N][N];
typedef struct{float x,z;int s;}Lamp; static Lamp la[2000]; static int nl;
typedef struct{float a[3],b[3],alb[3];}Box; static Box bx[4000]; static int nb; static short cb[N][N][6]; static uint8_t cn[N][N];
typedef struct{int cx,cz,side,len;float z0,z1;int u,v,w,h;}Face; static Face F[20000]; static int nf; static int fat[N][N][4][2]; static short fof[N][N][4][2];
static float (*E)[6],(*E2)[6],(*D)[3]; // Irradianz, Neu, Richtungsvektor (Weltkoord.)
static float albF[3],albC[3],albW[3],TINT[3]={1.f,.93f,.76f};
static inline uint32_t rn(uint64_t*s){*s=*s*6364136223846793005ULL+1442695040888963407ULL;uint32_t x=((*s>>18)^*s)>>27;int r=*s>>59;return(x>>r)|(x<<((-r)&31));}
static inline float rf(uint64_t*s){return (rn(s)>>8)*(1.f/16777216.f);}
static inline int md(int a){a%=N;return a<0?a+N:a;}
enum{FL,CE,WA,BO,MISS};
typedef struct{int k,cx,cz,side,up,box;float x,y,z,t;}Hit;
// Strahl durch das Raster; o in Weltkoordinaten (x,y=Hoehe,z)
static Hit trace(const float*o,const float*d,float tm){
  Hit h;h.k=MISS;h.t=tm;int ix=(int)floorf(o[0]/C),iz=(int)floorf(o[2]/C);
  int sx=d[0]>0?1:-1,sz=d[2]>0?1:-1;float idx=fabsf(d[0])>1e-7f?1/d[0]:1e9f,idz=fabsf(d[2])>1e-7f?1/d[2]:1e9f;
  float tx=((ix+(sx>0))*C-o[0])*idx,tz=((iz+(sz>0))*C-o[2])*idz,dx=fabsf(C*idx),dz=fabsf(C*idz),t0=0;if(tx<0)tx=0;if(tz<0)tz=0;
  for(int n=0;n<700;n++){
    int cx=md(ix),cz=md(iz);float t1=tx<tz?tx:tz;
    float te=1e9;int k=MISS;
    if(d[1]>1e-7f){te=(hi[cz][cx]-o[1])/d[1];k=CE;}else if(d[1]<-1e-7f){te=(lo[cz][cx]-o[1])/d[1];k=FL;}
    float lim=t1<te?t1:te;if(lim>tm)lim=tm;
    for(int q=0;q<cn[cz][cx];q++){Box*b=&bx[cb[cz][cx][q]];float a=1e-3f,e=lim+1e-4f;float off[3]={(ix-cx)*C,0,(iz-cz)*C};
      // Box kann ueber den Rand ragen: Versatz an Zelle angleichen
      for(int i=0;i<3;i++){float oo=o[i]-off[i];if(i!=1){float m=(b->a[i]+b->b[i])*.5f,c0=((i?cz:cx)+.5f)*C;if(m-c0>L/2)oo+=L;else if(m-c0<-L/2)oo-=L;}
        float inv=fabsf(d[i])>1e-8f?1/d[i]:1e9f;float p=(b->a[i]-oo)*inv,r=(b->b[i]-oo)*inv;if(p>r){float w=p;p=r;r=w;}if(p>a)a=p;if(r<e)e=r;}
      if(a<=e){h.k=BO;h.box=cb[cz][cx][q];h.t=a;h.cx=cx;h.cz=cz;return h;}}
    if(te<=t1){if(te>=tm)return h;if(te<0)te=0;h.k=k;h.t=te;h.x=o[0]+d[0]*te;h.y=o[1]+d[1]*te;h.z=o[2]+d[2]*te;h.cx=cx;h.cz=cz;return h;}
    if(t1>=tm)return h;
    float y=o[1]+d[1]*t1;int side;
    if(tx<tz){ix+=sx;tx+=dx;side=sx>0?0:1;}else{iz+=sz;tz+=dz;side=sz>0?2:3;}
    int ex=md(ix),ez=md(iz);
    if(y<lo[ez][ex]||y>hi[ez][ex]){h.k=WA;h.t=t1;h.x=o[0]+d[0]*t1;h.y=y;h.z=o[2]+d[2]*t1;h.cx=cx;h.cz=cz;h.side=side;h.up=y>hi[ez][ex]&&hi[ez][ex]>lo[ez][ex]+.01f;return h;}
    t0=t1;}
  return h;}
#define FU 32
#define CU 1056
static inline int texF(float x,float z,int c){float f=1/TX;int u=(int)floorf(x*f),v=(int)floorf(z*f);u%=960;v%=960;if(u<0)u+=960;if(v<0)v+=960;return (v+32)*S+u+(c?CU:FU);}
static int texel(const Hit*h){
  if(h->k==FL)return texF(h->x,h->z,0);if(h->k==CE)return texF(h->x,h->z,1);
  int f=fat[h->cz][h->cx][h->side][h->up];if(f<0)return -1;Face*q=&F[f];
  float a=h->side<2?h->z:h->x;a=a/C-floorf(a/C);float s=(fof[h->cz][h->cx][h->side][h->up]+a)*4;int u=(int)s;if(u>=q->w)u=q->w-1;
  int v=(int)((h->y-q->z0)/TX);if(v<0)v=0;if(v>=q->h)v=q->h-1;return (q->v+v)*S+q->u+u;}
static int lampAt(float x,float z){ // Lampenindex an Deckenposition
  extern short lg[N][N];return lg[md((int)floorf(z/C))][md((int)floorf(x/C))];}
short lg[N][N];
static float LE=14.f; static const float albL[3]={.5f,.5f,.5f};
static void direct(const float*p,const float*n,float*e,float*dv,uint64_t*s,float pre){ // n==NULL: Probe (volle Kugel)
  for(int i=0;i<nl;i++){if(!la[i].s)continue;float dx=la[i].x+.6f-p[0],dz=la[i].z+.3f-p[2];dx-=L*roundf(dx/L);dz-=L*roundf(dz/L);
    float r2=dx*dx+dz*dz;if(r2>15*15)continue;int m=r2<9?4:r2<36?2:1,mz=r2<9?3:r2<36?2:1;float acc=0,v[3]={0,0,0};
    for(int a=0;a<m;a++)for(int b=0;b<mz;b++){float d[3]={dx-.6f+1.2f*(a+rf(s))/m,H-.006f-p[1],dz-.3f+.6f*(b+rf(s))/mz};float q=d[0]*d[0]+d[1]*d[1]+d[2]*d[2],t=sqrtf(q);if(d[1]<=.002f)continue;
      d[0]/=t;d[1]/=t;d[2]/=t;float c=n?n[0]*d[0]+n[1]*d[1]+n[2]*d[2]:1;if(c<=0)continue;float w=LE*c*d[1]*.72f/(m*mz)/(q+.01f);
      if(w<1e-5f)continue;Hit h=trace(p,d,t-.01f);if(h.k!=MISS)continue;acc+=w;for(int k=0;k<3;k++)v[k]+=w*d[k];}
    if(la[i].s==1)for(int k=0;k<3;k++)e[k]+=acc*TINT[k]*pre;else e[1+la[i].s]+=acc*pre;for(int k=0;k<3;k++)dv[k]+=v[k]*pre;}}
static void rad(const Hit*h,const float*d,float*r){ // ausgehende Strahldichte am Treffer
  memset(r,0,24);if(h->k==MISS)return;const float*a;int t;
  if(h->k==BO){a=bx[h->box].alb;t=texF((h->cx+.5f)*C,(h->cz+.5f)*C,0);}
  else{if(h->k==CE&&hi[h->cz][h->cx]>2.6f&&lg[h->cz][h->cx]>=0)a=albL;else a=h->k==FL?albF:h->k==CE?albC:albW;t=texel(h);if(t<0)return;}
  float m=(a[0]+a[1]+a[2])/3;for(int k=0;k<3;k++){r[k]=E[t][k]*a[k]/3.14159f;r[k+3]=E[t][k+3]*m/3.14159f;}}
static void gather(const float*p,const float*n,int R,float*e,float*dv,uint64_t*s,int lampsToo){
  float t[3],b[3];if(n){float u[3]={fabsf(n[1])<.9f?0:1,fabsf(n[1])<.9f?1:0,0};t[0]=u[1]*n[2]-u[2]*n[1];t[1]=u[2]*n[0]-u[0]*n[2];t[2]=u[0]*n[1]-u[1]*n[0];float l=sqrtf(t[0]*t[0]+t[1]*t[1]+t[2]*t[2]);for(int k=0;k<3;k++)t[k]/=l;
    b[0]=n[1]*t[2]-n[2]*t[1];b[1]=n[2]*t[0]-n[0]*t[2];b[2]=n[0]*t[1]-n[1]*t[0];}
  int q=(int)sqrtf(R);float ox=rf(s),oy=rf(s);
  for(int i=0;i<q*q;i++){float u=((i%q)+rf(s))/q,v=((i/q)+rf(s))/q,d[3],w;
    if(n){float r=sqrtf(u),f=6.2831853f*(v+ox),c=sqrtf(1-u);float x=r*cosf(f),y=r*sinf(f);for(int k=0;k<3;k++)d[k]=t[k]*x+b[k]*y+n[k]*c;w=3.14159f/(q*q);}
    else{float c=1-2*u,r=sqrtf(1-c*c),f=6.2831853f*(v+ox);d[0]=r*cosf(f);d[1]=c;d[2]=r*sinf(f);w=12.566f/(q*q);}
    Hit h=trace(p,d,60);float r[6];rad(&h,d,r);float lum=0;for(int k=0;k<6;k++){e[k]+=r[k]*w;}lum=(r[0]+r[1]+r[2])/3+(r[3]+r[4]+r[5]);for(int k=0;k<3;k++)dv[k]+=d[k]*lum*w;}}
typedef struct{float p[3],n[3];int t;}Tx; static Tx*T;static int nt;
static const float SN[4][3]={{-1,0,0},{1,0,0},{0,0,-1},{0,0,1}}; // Normale der getroffenen Wand (zeigt in die freie Zelle)
static void blurFace(int u0,int v0,int w,int h,float(*X)[6],float(*Y)[6]){}
int main(int c,char**v){
  FILE*f=fopen(v[1],"rb");fread(G,1,N*N,f);fread(&nl,4,1,f);for(int i=0;i<nl;i++){fread(&la[i],12,1,f);}fread(albF,4,3,f);fread(albC,4,3,f);fread(albW,4,3,f);fread(&nb,4,1,f);fread(bx,sizeof(Box),nb,f);fclose(f);
  int R1=atoi(v[3]);
  for(int z=0;z<N;z++)for(int x=0;x<N;x++){int g=G[z][x];lo[z][x]=g==3?1.05f:0;hi[z][x]=g==2?2.25f:H;if(g==1){lo[z][x]=0;hi[z][x]=0;}lg[z][x]=-1;}
  for(int i=0;i<nl;i++){int x=(int)roundf(la[i].x/C),z=(int)roundf(la[i].z/C);for(int a=0;a<2;a++)for(int b=0;b<4;b++)lg[md(z+a)][md(x+b)]=i;}
  for(int i=0;i<nb;i++)for(int z=(int)floorf(bx[i].a[2]/C);z<=(int)floorf(bx[i].b[2]/C);z++)for(int x=(int)floorf(bx[i].a[0]/C);x<=(int)floorf(bx[i].b[0]/C);x++){int a=md(z),b=md(x);if(cn[a][b]<6)cb[a][b][cn[a][b]++]=i;}
  // Wandflaechen sammeln (side: 0 -> Nachbar +x, 1 -> -x, 2 -> +z, 3 -> -z)
  memset(fat,-1,sizeof fat);
  for(int sd=0;sd<4;sd++)for(int a=0;a<N;a++)for(int up=0;up<2;up++){
    Face cur;int on=0;int st=0;
    // Startpunkt suchen, an dem keine Flaeche ueber den Rand laeuft ist unnoetig: Umbruch bei 0 erzeugt nur eine Naht
    for(int b=0;b<=N;b++){float z0=0,z1=0;int x=sd<2?a:b,z=sd<2?b:a;
      if(b<N&&hi[z][x]>lo[z][x]){int nx=md(x+(sd==0)-(sd==1)),nz=md(z+(sd==2)-(sd==3));float l=lo[nz][nx],h=hi[nz][nx];int solid=h<=l;
        if(!up){z0=lo[z][x];z1=solid?hi[z][x]:l;}else if(!solid){z0=h;z1=hi[z][x];}}
      int have=b<N&&z1>z0+.01f;
      if(on&&(!have||fabsf(z0-cur.z0)>.01f||fabsf(z1-cur.z1)>.01f||cur.len*4>=1900)){F[nf++]=cur;on=0;}
      if(have){if(!on){cur=(Face){x,z,sd,0,z0,z1,0,0,0,0};on=1;}fat[z][x][sd][up]=nf;fof[z][x][sd][up]=cur.len;cur.len++;}}}
  // Regal-Packen
  int px=2,py=1028,ph=0;for(int pass=0;pass<3;pass++)for(int i=0;i<nf;i++){Face*q=&F[i];int h=(int)roundf((q->z1-q->z0)/TX);int cl=h>30?0:h>12?1:2;if(cl!=pass)continue;q->w=q->len*4;q->h=h;if(px+q->w+4>S){px=2;py+=ph+4;ph=0;}q->u=px;q->v=py;px+=q->w+4;if(h>ph)ph=h;}
  // luecken besser nutzen waere moeglich; pruefen
  if(py+ph+2>S){fprintf(stderr,"Lightmap zu klein: %d\n",py+ph);return 1;}
  fprintf(stderr,"flaechen %d, bis zeile %d\n",nf,py+ph);
  E=calloc(S*S,24);E2=calloc(S*S,24);D=calloc(S*S,12);T=malloc(sizeof(Tx)*S*S);
  for(int k=0;k<2;k++)for(int z=0;z<960;z++)for(int x=0;x<960;x++){int cx=x/4,cz=z/4;if(hi[cz][cx]<=lo[cz][cx])continue;Tx q={{(x+.5f)*TX,k?hi[cz][cx]-.002f:lo[cz][cx]+.002f,(z+.5f)*TX},{0,k?-1:1,0},(z+32)*S+x+(k?CU:FU)};T[nt++]=q;}
  for(int i=0;i<nf;i++){Face*q=&F[i];for(int b=0;b<q->h;b++)for(int a=0;a<q->w;a++){float al=((q->side<2?q->cz:q->cx)*4+a+.5f)*TX,y=q->z0+(b+.5f)*TX;Tx t;t.p[1]=y;float pl=q->side==0?(q->cx+1)*C-.002f:q->side==1?q->cx*C+.002f:q->side==2?(q->cz+1)*C-.002f:q->cz*C+.002f;
    if(q->side<2){t.p[0]=pl;t.p[2]=al;}else{t.p[2]=pl;t.p[0]=al;}memcpy(t.n,SN[q->side],12);t.t=(q->v+b)*S+q->u+a;T[nt++]=t;}}
  fprintf(stderr,"texel %d\n",nt);
  float(*DE)[6]=calloc(S*S,24);
  double t0=omp_get_wtime();
  #pragma omp parallel for schedule(dynamic,512)
  for(int i=0;i<nt;i++){uint64_t s=i*7919ULL+13;rn(&s);direct(T[i].p,T[i].n,DE[T[i].t],D[T[i].t],&s,1);}
  memcpy(E,DE,S*S*24);fprintf(stderr,"direkt %.1fs\n",omp_get_wtime()-t0);
  int B=4;for(int b=0;b<B;b++){int R=b==B-1?R1:R1/4;int last=b==B-1;
    memset(E2,0,S*S*24);float(*DV)[3]=calloc(S*S,12);
    #pragma omp parallel for schedule(dynamic,512)
    for(int i=0;i<nt;i++){uint64_t s=i*104729ULL+b*77+1;rn(&s);gather(T[i].p,T[i].n,R,E2[T[i].t],DV[T[i].t],&s,0);}
    #pragma omp parallel for
    for(int i=0;i<S*S;i++){for(int k=0;k<6;k++)E[i][k]=DE[i][k]+E2[i][k];if(last)for(int k=0;k<3;k++)D[i][k]+=DV[i][k];}
    free(DV);fprintf(stderr,"sprung %d %.1fs\n",b+1,omp_get_wtime()-t0);}
  // Proben 120x120x3
  int PN=120;float(*P)[9]=calloc(PN*PN*3,36);float hs[3]={.45f,1.3f,2.1f};
  #pragma omp parallel for schedule(dynamic,16)
  for(int i=0;i<PN*PN*3;i++){int x=i%PN,z=(i/PN)%PN,y=i/PN/PN;float p[3]={(x+.5f)*.6f,hs[y],(z+.5f)*.6f};uint64_t s=i*31337ULL;rn(&s);
    int cx=(int)(p[0]/C),cz=(int)(p[2]/C);int ok=0;for(int r=0;r<4&&!ok;r++)for(int a=-r;a<=r&&!ok;a++)for(int b=-r;b<=r&&!ok;b++){int q=md(cz+a),w=md(cx+b);if(lo[q][w]<p[1]&&hi[q][w]>p[1]){ok=1;if(r){p[0]=(w+.5f)*C;p[2]=(q+.5f)*C;}}}
    if(!ok)continue;float e[6]={0},d[3]={0};direct(p,NULL,e,d,&s,1);gather(p,NULL,256,e,d,&s,0);for(int k=0;k<6;k++)P[i][k]=e[k];for(int k=0;k<3;k++)P[i][6+k]=d[k];}
  f=fopen(v[2],"wb");fwrite(&nf,4,1,f);fwrite(F,sizeof(Face),nf,f);fwrite(E,24,S*S,f);fwrite(D,12,S*S,f);fwrite(P,36,PN*PN*3,f);uint8_t*M=calloc(S*S,1);for(int i=0;i<nt;i++)M[T[i].t]=1;fwrite(M,1,S*S,f);fclose(f);
  fprintf(stderr,"fertig %.1fs\n",omp_get_wtime()-t0);return 0;}
