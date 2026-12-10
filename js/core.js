/* Parça Oturtucu: 3B geometri, hizalama, renge göre bölme, onarım, STL ve 3MF okuma/yazma. Tarayıcıya ve three.js'e bağlı değildir. */
"use strict";
const Core = (() => {
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];};
  const mv=(R,p)=>[R[0]*p[0]+R[1]*p[1]+R[2]*p[2],R[3]*p[0]+R[4]*p[1]+R[5]*p[2],R[6]*p[0]+R[7]*p[1]+R[8]*p[2]];
  const mm=(A,B)=>{const C=new Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)C[i*3+j]=A[i*3]*B[j]+A[i*3+1]*B[3+j]+A[i*3+2]*B[6+j];return C;};
  const perp=n=>norm(cross(n,Math.abs(n[0])<0.9?[1,0,0]:[0,1,0]));
  function axisAngle(k,t){
    const c=Math.cos(t),s=Math.sin(t),C=1-c,[x,y,z]=k;
    return [c+x*x*C,x*y*C-z*s,x*z*C+y*s, y*x*C+z*s,c+y*y*C,y*z*C-x*s, z*x*C-y*s,z*y*C+x*s,c+z*z*C];
  }
  function rotFromTo(a,b){
    const c=dot(a,b);
    if(c<-0.999999) return axisAngle(perp(a),Math.PI);
    const v=cross(a,b),s=Math.hypot(v[0],v[1],v[2]);
    if(s<1e-12) return [1,0,0,0,1,0,0,0,1];
    return axisAngle([v[0]/s,v[1]/s,v[2]/s],Math.atan2(s,c));
  }

  function parseSTL(buf){
    if(buf.byteLength>=84){
      const dv=new DataView(buf),n=dv.getUint32(80,true);
      if(n>0&&84+50*n===buf.byteLength){
        const pos=new Float32Array(n*9);
        for(let i=0;i<n;i++){const o=84+50*i+12;for(let k=0;k<9;k++)pos[i*9+k]=dv.getFloat32(o+4*k,true);}
        return pos;
      }
    }
    const txt=new TextDecoder().decode(buf),re=/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g,arr=[];let m;
    while((m=re.exec(txt)))arr.push(+m[1],+m[2],+m[3]);
    if(!arr.length||arr.length%9||arr.some(Number.isNaN))throw new Error("Bu dosya STL olarak okunamadı.");
    return new Float32Array(arr);
  }

  function bbox(pos){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<pos.length;i+=3)for(let k=0;k<3;k++){const v=pos[i+k];if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}
    return {lo,hi,size:sub(hi,lo)};
  }

  function topology(pos){
    const n=pos.length/9,bb=bbox(pos),diag=Math.hypot(...bb.size)||1,q=1/(diag*1e-5);
    /* Aynı noktadaki köşeler tek numara alır. Metin anahtarlı Map yerine sayısal açık adresli tablo: 10 milyon üçgende ~10 kat hızlı, az bellek. */
    const vid=new Int32Array(n*3);let count=0,sz=1;while(sz<n*6)sz<<=1;
    const tab=new Int32Array(sz).fill(-1),KX=new Int32Array(n*3),KY=new Int32Array(n*3),KZ=new Int32Array(n*3),mask=sz-1;
    for(let i=0;i<n*3;i++){
      const x=Math.round(pos[i*3]*q),y=Math.round(pos[i*3+1]*q),z=Math.round(pos[i*3+2]*q);
      let s=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&mask,id=-1;
      while(true){const u=tab[s];if(u<0){id=count++;tab[s]=id;KX[id]=x;KY[id]=y;KZ[id]=z;break;}if(KX[u]===x&&KY[u]===y&&KZ[u]===z){id=u;break;}s=(s+1)&mask;}
      vid[i]=id;
    }
    const nrm=new Float32Array(n*3),area=new Float32Array(n);
    for(let t=0;t<n;t++){
      const o=t*9,ux=pos[o+3]-pos[o],uy=pos[o+4]-pos[o+1],uz=pos[o+5]-pos[o+2],vx=pos[o+6]-pos[o],vy=pos[o+7]-pos[o+1],vz=pos[o+8]-pos[o+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.sqrt(x*x+y*y+z*z);
      area[t]=l/2;if(l>0){nrm[t*3]=x/l;nrm[t*3+1]=y/l;nrm[t*3+2]=z/l;}
    }
    /* Kenar eşleme de sayısal tabloda: her kenar ilk görüldüğünde kaydedilir, ikinci görülüşte iki üçgen komşu olur, üçüncüsü (çok yüzlü kenar) yok sayılır. */
    const adj=new Int32Array(n*3).fill(-1);let es=1;while(es<n*6)es<<=1;
    const ET=new Int32Array(es).fill(-1),EA=new Int32Array(n*3),EB=new Int32Array(n*3),EV=new Int32Array(n*3),em=es-1;let ne=0;
    for(let t=0;t<n;t++)for(let e=0;e<3;e++){
      const a0=vid[t*3+e],b0=vid[t*3+(e+1)%3];if(a0===b0)continue;const a=a0<b0?a0:b0,b=a0<b0?b0:a0;
      let s=(Math.imul(a,73856093)^Math.imul(b,19349663))&em;
      while(true){const u=ET[s];if(u<0){ET[s]=ne;EA[ne]=a;EB[ne]=b;EV[ne]=t*3+e;ne++;break;}
        if(EA[u]===a&&EB[u]===b){const prev=EV[u];if(prev>=0){adj[t*3+e]=(prev/3)|0;adj[prev]=t;EV[u]=-1;}break;}s=(s+1)&em;}
    }
    return {n,nrm,area,adj,bb};
  }

  function growRegion(pos,topo,seed,tolDeg){
    const {n,nrm,area,adj}=topo,cosT=Math.cos(tolDeg*Math.PI/180);
    const sn=[nrm[seed*3],nrm[seed*3+1],nrm[seed*3+2]];
    const inR=new Uint8Array(n),stack=[seed],tris=[];inR[seed]=1;
    while(stack.length){
      const t=stack.pop();tris.push(t);
      for(let e=0;e<3;e++){
        const nb=adj[t*3+e];if(nb<0||inR[nb])continue;
        /* Komşudan komşuya bak: yumuşak eğri yüzey bütün seçilir, keskin kenarda durur. Tohumdan 80°'den fazla sapma. */
        const d=nrm[nb*3]*nrm[t*3]+nrm[nb*3+1]*nrm[t*3+1]+nrm[nb*3+2]*nrm[t*3+2];
        if(d>=cosT&&nrm[nb*3]*sn[0]+nrm[nb*3+1]*sn[1]+nrm[nb*3+2]*sn[2]>=0.1736){inR[nb]=1;stack.push(nb);}
      }
    }
    let A=0;const c=[0,0,0],nn=[0,0,0],bnd=[];
    for(const t of tris){
      const o=t*9,a=area[t];A+=a;
      for(let k=0;k<3;k++){c[k]+=a*(pos[o+k]+pos[o+3+k]+pos[o+6+k])/3;nn[k]+=a*nrm[t*3+k];}
      for(let e=0;e<3;e++){
        const nb=adj[t*3+e];
        if(nb<0||!inR[nb]){const p=o+e*3,r=o+((e+1)%3)*3;bnd.push(pos[p],pos[p+1],pos[p+2],pos[r],pos[r+1],pos[r+2]);}
      }
    }
    if(!(A>0))return null;
    return {tris:Int32Array.from(tris),area:A,centroid:[c[0]/A,c[1]/A,c[2]/A],normal:norm(nn),boundary:new Float32Array(bnd)};
  }

  function samples(bnd,target){
    let L=0;for(let i=0;i<bnd.length;i+=6)L+=Math.hypot(bnd[i+3]-bnd[i],bnd[i+4]-bnd[i+1],bnd[i+5]-bnd[i+2]);
    const step=L/target||1,out=[];
    for(let i=0;i<bnd.length;i+=6){
      const d=[bnd[i+3]-bnd[i],bnd[i+4]-bnd[i+1],bnd[i+5]-bnd[i+2]],k=Math.max(1,Math.round(Math.hypot(...d)/step));
      for(let j=0;j<k;j++){const f=(j+0.5)/k;out.push([bnd[i]+d[0]*f,bnd[i+1]+d[1]*f,bnd[i+2]+d[2]*f]);}
    }
    return out;
  }

  /* Bütün ağı yüzeylere böler (growRegion ile aynı ölçüt). Her yüzey için bir tohum üçgen ve alan döner. */
  function segment(pos,topo,tolDeg){
    const {n,nrm,area,adj}=topo,cosT=Math.cos(tolDeg*Math.PI/180),lab=new Int32Array(n).fill(-1),out=[],st=[];
    for(let s=0;s<n;s++){if(lab[s]>=0||!(area[s]>0))continue;
      const id=out.length,sn=[nrm[s*3],nrm[s*3+1],nrm[s*3+2]];let A=0;lab[s]=id;st.push(s);
      while(st.length){const t=st.pop();A+=area[t];
        for(let e=0;e<3;e++){const nb=adj[t*3+e];if(nb<0||lab[nb]>=0)continue;
          if(nrm[nb*3]*nrm[t*3]+nrm[nb*3+1]*nrm[t*3+1]+nrm[nb*3+2]*nrm[t*3+2]>=cosT&&nrm[nb*3]*sn[0]+nrm[nb*3+1]*sn[1]+nrm[nb*3+2]*sn[2]>=0.1736){lab[nb]=id;st.push(nb);}}}
      out.push({seed:s,area:A});}
    return out;
  }
  /* Yüzeyin dış hattının imzası: merkezden kenara uzaklıklar, sıralı ve alanın kareköküne bölünmüş. Dönüş ve konumdan bağımsız. */
  function shapeSig(reg){
    const n=reg.normal,u=perp(n),v=cross(n,u),d=samples(reg.boundary,96).map(p=>{const q=sub(p,reg.centroid);return Math.hypot(dot(q,u),dot(q,v));}).sort((a,b)=>a-b);
    const s=Math.sqrt(reg.area)||1,K=24,sig=[];for(let i=0;i<K;i++)sig.push((d[Math.min(d.length-1,Math.floor((i+0.5)/K*d.length))]||0)/s);
    return sig;
  }
  function matchScore(a,sa,b,sb){let d=0;for(let i=0;i<sa.length;i++)d+=Math.abs(sa[i]-sb[i]);return Math.abs(Math.log(b.area/a.area))+2*d/sa.length;}
  /* Parçanın yüzeyini gövdeninkine yüz yüze getirir, sonra kenar hatlarını çakıştıran dönüş açısını arar. */
  function fit(regA,regB){
    const nA=regA.normal,u=perp(nA),v=cross(nA,u);
    const R1=rotFromTo(regB.normal,[-nA[0],-nA[1],-nA[2]]);
    const A2=samples(regA.boundary,160).map(p=>{const d=sub(p,regA.centroid);return [dot(d,u),dot(d,v)];});
    const B2=samples(regB.boundary,160).map(p=>{const d=mv(R1,sub(p,regB.centroid));return [dot(d,u),dot(d,v)];});
    const near=(P,Q)=>{let s=0;for(const p of P){let m=Infinity;for(const q of Q){const dx=p[0]-q[0],dy=p[1]-q[1],d=dx*dx+dy*dy;if(d<m)m=d;}s+=m;}return s/P.length;};
    const score=deg=>{const t=deg*Math.PI/180,c=Math.cos(t),s=Math.sin(t),Br=B2.map(p=>[p[0]*c-p[1]*s,p[0]*s+p[1]*c]);return near(Br,A2)+near(A2,Br);};
    const coarse=[];let best=0,bs=Infinity;
    for(let d=-180;d<180;d+=2){const s=score(d);coarse.push([d,s]);if(s<bs){bs=s;best=d;}}
    for(let d=best-2;d<=best+2;d+=0.1){const s=score(d);if(s<bs){bs=s;best=d;}}
    const scale=Math.sqrt(regA.area),tol=(0.01*scale)**2;
    const ambiguous=coarse.some(([d,s])=>{let g=Math.abs(d-best)%360;if(g>180)g=360-g;return g>15&&s<=bs+tol;});
    return {R1,u,v,theta:best,rms:Math.sqrt(bs/2),scale,ambiguous,areaRatio:regB.area/regA.area};
  }

  /* Bağlantı: çocuk modelin koordinatlarını ebeveyninkine taşır. n,u,v,c ince ayarın ekseni ve merkezi (ebeveyn koordinatında). */
  const tp=R=>[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const mul=(A,B)=>({R:mm(A.R,B.R),t:add(mv(A.R,B.t),A.t)});
  const inv=M=>{const R=tp(M.R),t=mv(R,M.t);return {R,t:[-t[0],-t[1],-t[2]]};};
  /* Ölçek içeren dönüşümlerin tam tersi (tabla yerleşiminde model büyütülmüşse inv yanlış sonuç verir). */
  const ginv3=M=>{const m=M.R,[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,det=a*A+b*B+c*C;if(Math.abs(det)<1e-12)return inv(M);
    const R=[A/det,-(b*i-c*h)/det,(b*f-c*e)/det,B/det,(a*i-c*g)/det,-(a*f-c*d)/det,C/det,-(a*h-b*g)/det,(a*e-b*d)/det],t=M.t;
    return {R,t:[-(R[0]*t[0]+R[1]*t[1]+R[2]*t[2]),-(R[3]*t[0]+R[4]*t[1]+R[5]*t[2]),-(R[6]*t[0]+R[7]*t[1]+R[8]*t[2])]};};
  /* Değme: merkezler çakıştırıldıktan sonra parçayı yüzey normali boyunca, iki yüzey tam değene kadar kaydırır.
     Kubbede gömülmeyi, çanakta havada kalmayı önler. Yüzeyler, normale dik düzlemde örtüştükleri yerlerde karşılaştırılır. */
  function regionPoints(pos,reg,max){
    const n=reg.tris.length,step=Math.max(1,Math.ceil(n*3/max)),out=[];
    for(let k=0;k<n*3;k+=step){const t=reg.tris[(k/3)|0],o=t*9+(k%3)*3;out.push([pos[o],pos[o+1],pos[o+2]]);}
    for(let k=0;k<n;k+=step){const o=reg.tris[k]*9;out.push([(pos[o]+pos[o+3]+pos[o+6])/3,(pos[o+1]+pos[o+4]+pos[o+7])/3,(pos[o+2]+pos[o+5]+pos[o+8])/3]);}
    return out;
  }
  function contactLift(regA,posA,regB,posB,R,t,n,u,v){
    const A=regionPoints(posA,regA,6000).map(p=>{const d=sub(p,regA.centroid);return [dot(d,u),dot(d,v),dot(d,n)];});
    const B=regionPoints(posB,regB,6000).map(p=>{const w=add(mv(R,p),t),d=sub(w,regA.centroid);return [dot(d,u),dot(d,v),dot(d,n)];});
    if(!A.length||!B.length)return 0;
    const c=Math.max(Math.sqrt(regA.area/A.length)*1.5,1e-3),grid=new Map(),K=(i,j)=>i+","+j;
    for(const p of A){const k=K(Math.floor(p[0]/c),Math.floor(p[1]/c)),h=grid.get(k);if(h===undefined||p[2]>h)grid.set(k,p[2]);}
    let lift=-Infinity,hits=0;
    for(const p of B){const i=Math.floor(p[0]/c),j=Math.floor(p[1]/c);let h=grid.get(K(i,j));
      if(h===undefined)for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const g=grid.get(K(i+di,j+dj));if(g!==undefined&&(h===undefined||g>h))h=g;}
      if(h===undefined)continue;hits++;if(h-p[2]>lift)lift=h-p[2];}
    return hits>=3&&Number.isFinite(lift)?lift:0;
  }
  function joint(f,regA,regB,depth,posA,posB){
    const n=regA.normal.slice(),R=mm(axisAngle(n,f.theta*Math.PI/180),f.R1);let t=sub(regA.centroid,mv(R,regB.centroid));
    if(posA&&posB){const lift=contactLift(regA,posA,regB,posB,R,t,n,f.u,f.v);t=add(t,[n[0]*lift,n[1]*lift,n[2]*lift]);}
    return {R,t,n,u:f.u,v:f.v,c:regA.centroid.slice(),spin:0,depth:depth||0,du:0,dv:0};
  }
  function jointM(j){
    /* Dönüş, oturma yüzeyinin merkezi etrafında: önce kendi ekseni (açı), sonra iki eğim. */
    const D=Math.PI/180,Rs=mm(axisAngle(j.u,(j.tiltA||0)*D),mm(axisAngle(j.v,(j.tiltB||0)*D),axisAngle(j.n,j.spin*D))),d=mv(Rs,sub(j.t,j.c)),t=[0,0,0];
    for(let k=0;k<3;k++)t[k]=d[k]+j.c[k]-j.n[k]*j.depth+j.u[k]*j.du+j.v[k]*j.dv;
    return {R:mm(Rs,j.R),t};
  }
  /* Çok noktalı bağlantı: ilk çift yüz yüze getirir (düzlem ve derinlik), bütün çiftlerin merkezleri o düzlemde
     en küçük kareler ile hizalanır (dönüş + kayma). Dönen sapma: noktaların düzlemdeki ortalama uzaklığı. */
  function jointPairs(pairs,depth){
    const A0=pairs[0].ra,B0=pairs[0].rb,n=A0.normal.slice(),u=perp(n),v=cross(n,u),R1=rotFromTo(B0.normal,[-n[0],-n[1],-n[2]]);
    const a=[],b=[];
    for(const p of pairs){const d=sub(p.ra.centroid,A0.centroid),e=mv(R1,sub(p.rb.centroid,B0.centroid));a.push([dot(d,u),dot(d,v)]);b.push([dot(e,u),dot(e,v)]);}
    const m=a.length,ma=[0,1].map(k=>a.reduce((s,x)=>s+x[k],0)/m),mb=[0,1].map(k=>b.reduce((s,x)=>s+x[k],0)/m);
    let s1=0,s2=0;for(let i=0;i<m;i++){const ax=a[i][0]-ma[0],ay=a[i][1]-ma[1],bx=b[i][0]-mb[0],by=b[i][1]-mb[1];s1+=bx*ay-by*ax;s2+=bx*ax+by*ay;}
    const th=m>1?Math.atan2(s1,s2):0,c=Math.cos(th),s=Math.sin(th),tx=ma[0]-(c*mb[0]-s*mb[1]),ty=ma[1]-(s*mb[0]+c*mb[1]);
    let err=0;for(let i=0;i<m;i++){const x=c*b[i][0]-s*b[i][1]+tx-a[i][0],y=s*b[i][0]+c*b[i][1]+ty-a[i][1];err+=x*x+y*y;}
    const R=mm(axisAngle(n,th),R1),t=add(sub(A0.centroid,mv(R,B0.centroid)),add([u[0]*tx,u[1]*tx,u[2]*tx],[v[0]*ty,v[1]*ty,v[2]*ty]));
    return {joint:{R,t,n,u,v,c:A0.centroid.slice(),spin:0,depth:depth||0,du:0,dv:0,pairs},rms:Math.sqrt(err/m)};
  }
  function reverse(j){
    const X=inv(jointM(j));
    return {R:X.R,t:X.t,n:mv(X.R,j.n),u:mv(X.R,j.u),v:mv(X.R,j.v),c:add(mv(X.R,j.c),X.t),spin:0,depth:0,du:0,dv:0};
  }
  function apply(pos,M,C){
    const out=new (C||Float32Array)(pos.length),R=M.R,t=M.t;
    for(let i=0;i<pos.length;i+=3){const x=pos[i],y=pos[i+1],z=pos[i+2];
      out[i]=R[0]*x+R[1]*y+R[2]*z+t[0];out[i+1]=R[3]*x+R[4]*y+R[5]*z+t[1];out[i+2]=R[6]*x+R[7]*y+R[8]*z+t[2];}
    return out;
  }
  function merge(a,b){const o=new Float32Array(a.length+b.length);o.set(a);o.set(b,a.length);return o;}

  function writeSTL(pos){
    const n=pos.length/9,buf=new ArrayBuffer(84+50*n),dv=new DataView(buf);
    dv.setUint32(80,n,true);
    for(let t=0;t<n;t++){
      const o=t*9,a=[pos[o],pos[o+1],pos[o+2]],b=[pos[o+3],pos[o+4],pos[o+5]],c=[pos[o+6],pos[o+7],pos[o+8]];
      const x=norm(cross(sub(b,a),sub(c,a))),w=84+50*t;
      for(let k=0;k<3;k++)dv.setFloat32(w+4*k,x[k],true);
      for(let k=0;k<9;k++)dv.setFloat32(w+12+4*k,pos[o+k],true);
    }
    return new Uint8Array(buf);
  }
  let crcT;
  function crcUpd(c,u8){
    if(!crcT){crcT=new Uint32Array(256);for(let i=0;i<256;i++){let x=i;for(let k=0;k<8;k++)x=x&1?0xEDB88320^(x>>>1):x>>>1;crcT[i]=x>>>0;}}
    for(let i=0;i<u8.length;i++)c=crcT[(c^u8[i])&255]^(c>>>8);return c;
  }
  function crc32(u8){return (crcUpd(0xFFFFFFFF,u8)^0xFFFFFFFF)>>>0;}
  /* ---- zip okuma/yazma (3MF bir zip'tir) ---- */
  const pipe=async(u8,S)=>new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new S("deflate-raw"))).arrayBuffer());
  function zipOpen(buf){
    const dv=new DataView(buf),n=buf.byteLength;let e=-1;
    for(let i=n-22;i>=Math.max(0,n-22-65535);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
    if(e<0)throw new Error("3MF dosyası açılamadı.");
    const cnt=dv.getUint16(e+10,true),map=new Map(),td=new TextDecoder();let o=dv.getUint32(e+16,true);
    for(let k=0;k<cnt;k++){
      const nl=dv.getUint16(o+28,true);
      map.set(td.decode(new Uint8Array(buf,o+46,nl)),{m:dv.getUint16(o+10,true),cs:dv.getUint32(o+20,true),lo:dv.getUint32(o+42,true)});
      o+=46+nl+dv.getUint16(o+30,true)+dv.getUint16(o+32,true);
    }
    return {names:[...map.keys()],async read(name){
      const f=map.get(name)||map.get(name.replace(/^\//,""));if(!f)return null;
      const d=new Uint8Array(buf,f.lo+30+dv.getUint16(f.lo+26,true)+dv.getUint16(f.lo+28,true),f.cs);
      return f.m===0?d.slice():pipe(d,DecompressionStream);
    }};
  }
  async function zipBuild(entries,compress){
    const parts=[],central=[],te=new TextEncoder();let off=0,cs=0;
    for(const en of entries){
      /* Büyük dosyalar parça parça (Uint8Array dizisi) gelebilir: tek dev metin tarayıcının sınırını aşar. */
      const chunks=Array.isArray(en.data)?en.data:[en.data];let c=0xFFFFFFFF,size=0;for(const ch of chunks){c=crcUpd(c,ch);size+=ch.length;}
      const crc=(c^0xFFFFFFFF)>>>0,nm=te.encode(en.name),m=compress?8:0;let body;
      if(compress){const cs=new CompressionStream("deflate-raw"),res=new Response(cs.readable).arrayBuffer(),w=cs.writable.getWriter();
        for(const ch of chunks)await w.write(ch);await w.close();body=new Uint8Array(await res);}
      else body=chunks.length===1?chunks[0]:cat(chunks);
      en.data={length:size};
      const lh=new DataView(new ArrayBuffer(30)),ch=new DataView(new ArrayBuffer(46));
      lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,m,true);lh.setUint32(14,crc,true);
      lh.setUint32(18,body.length,true);lh.setUint32(22,en.data.length,true);lh.setUint16(26,nm.length,true);
      ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,m,true);ch.setUint32(16,crc,true);
      ch.setUint32(20,body.length,true);ch.setUint32(24,en.data.length,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
      parts.push(new Uint8Array(lh.buffer),nm,body);central.push(new Uint8Array(ch.buffer),nm);off+=30+nm.length+body.length;cs+=46+nm.length;
    }
    const eo=new DataView(new ArrayBuffer(22));
    eo.setUint32(0,0x06054b50,true);eo.setUint16(8,entries.length,true);eo.setUint16(10,entries.length,true);eo.setUint32(12,cs,true);eo.setUint32(16,off,true);
    return [...parts,...central,new Uint8Array(eo.buffer)];
  }
  function cat(chunks){let n=0;chunks.forEach(c=>n+=c.length);const o=new Uint8Array(n);let p=0;chunks.forEach(c=>{o.set(c,p);p+=c.length;});return o;}

  /* ---- 3MF (Bambu Studio / OrcaSlicer projesi) ---- */
  const attr=(tag,name)=>{const m=new RegExp('(?:^|\\s)'+name+'="([^"]*)"').exec(tag);return m?m[1]:null;};
  const unesc=s=>s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
  const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const T3=s=>s?s.trim().split(/\s+/).map(Number):[1,0,0,0,1,0,0,0,1,0,0,0];
  /* 3MF dönüşümü satır vektörüyle çalışır: önce a, sonra b. */
  function tMul(a,b){
    const r=new Array(12);
    for(let i=0;i<4;i++)for(let j=0;j<3;j++)r[i*3+j]=a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]+(i===3?b[9+j]:0);
    return r;
  }
  function parseModel(text){
    const objs=new Map(),re=/<object\b([^>]*)>([\s\S]*?)<\/object>/g,rx=/\sx="([^"]*)"/,ry=/\sy="([^"]*)"/,rz=/\sz="([^"]*)"/;
    const r1=/\sv1="([^"]*)"/,r2=/\sv2="([^"]*)"/,r3=/\sv3="([^"]*)"/,rp=/\s(?:paint_color|slic3rpe:mmu_segmentation)="([^"]*)"/;
    let m;
    while((m=re.exec(text))){
      const id=attr(m[1],"id"),body=m[2];
      if(/<mesh\b/.test(body)){
        const v=[],t=[],paint=[];let k,any=false;
        const rv=/<vertex\b([^>]*)>/g,rt=/<triangle\b([^>]*)>/g;
        while((k=rv.exec(body)))v.push(+rx.exec(k[1])[1],+ry.exec(k[1])[1],+rz.exec(k[1])[1]);
        while((k=rt.exec(body))){t.push(+r1.exec(k[1])[1],+r2.exec(k[1])[1],+r3.exec(k[1])[1]);const p=rp.exec(k[1]);paint.push(p?p[1]:"");if(p)any=true;}
        objs.set(id,{verts:Float64Array.from(v),tris:Uint32Array.from(t),paint:any?paint:null});
      }else objs.set(id,{comps:[...body.matchAll(/<component\b([^>]*)>/g)].map(c=>({path:attr(c[1],"p:path"),id:attr(c[1],"objectid"),t:T3(attr(c[1],"transform"))}))});
    }
    const items=[...text.matchAll(/<item\b([^>]*)>/g)].map(c=>({id:attr(c[1],"objectid"),t:T3(attr(c[1],"transform"))}));
    return {objs,items};
  }
  /* Büyük model dosyası (tarayıcının en uzun metin sınırı ~512 MB; 900 MB'lık modeller var) metne çevrilmeden, bayt bayt okunur.
     Sadece kullandığımız etiketler: object, vertex, triangle, component, item. */
  function parseModelBytes(u8){
    const objs=new Map(),items=[],td=new TextDecoder(),n=u8.length;let cur=null;
    const is=(p,s)=>{for(let k=0;k<s.length;k++)if(u8[p+k]!==s.charCodeAt(k))return false;return true;};
    const num=(p,e)=>{let neg=false;if(u8[p]===45){neg=true;p++;}else if(u8[p]===43)p++;let v=0,d;while(p<e&&(d=u8[p]-48)>=0&&d<=9){v=v*10+d;p++;}
      if(u8[p]===46){p++;let f=0,s=1;while(p<e&&(d=u8[p]-48)>=0&&d<=9){f=f*10+d;s*=10;p++;}v+=f/s;}
      if(u8[p]===101||u8[p]===69){p++;let es=1;if(u8[p]===45){es=-1;p++;}else if(u8[p]===43)p++;let x=0;while(p<e&&(d=u8[p]-48)>=0&&d<=9){x=x*10+d;p++;}v*=Math.pow(10,es*x);}
      return neg?-v:v;};
    const grow=(a,need)=>{if(need<=a.length)return a;const b=new a.constructor(Math.max(need,a.length*2));b.set(a);return b;};
    const finish=()=>{if(!cur)return;if(cur.comps.length&&!cur.nv)objs.set(cur.id,{comps:cur.comps});
      else objs.set(cur.id,{verts:cur.V.slice(0,cur.nv*3),tris:cur.T.slice(0,cur.nt*3),paint:cur.any?cur.paint:null});cur=null;};
    let i=0;
    while(true){i=u8.indexOf(60,i);if(i<0)break;const s=i+1;let k=s;while(k<n){const b=u8[k];if(b===32||b===62||b===47||b===9||b===10||b===13)break;k++;}
      if(u8[s]===47){if(is(s+1,"object")&&k-s===7)finish();i=k;continue;}
      const L=k-s,e=u8.indexOf(62,k);if(e<0)break;
      if(cur&&L===6&&is(s,"vertex")){cur.V=grow(cur.V,cur.nv*3+3);let p=k;
        while(p<e){while(p<e&&(u8[p]===32||u8[p]===9||u8[p]===10||u8[p]===13))p++;const a=p;while(p<e&&u8[p]!==61)p++;if(p>=e)break;const nm=u8[a],q=p+2;let r=q;while(r<e&&u8[r]!==34)r++;
          if(p-a===1){const o=nm===120?0:nm===121?1:nm===122?2:-1;if(o>=0)cur.V[cur.nv*3+o]=num(q,r);}p=r+1;}
        cur.nv++;}
      else if(cur&&L===8&&is(s,"triangle")){cur.T=grow(cur.T,cur.nt*3+3);let p=k,pc="";
        while(p<e){while(p<e&&(u8[p]===32||u8[p]===9||u8[p]===10||u8[p]===13))p++;const a=p;while(p<e&&u8[p]!==61)p++;if(p>=e)break;const q=p+2;let r=q;while(r<e&&u8[r]!==34)r++;
          if(p-a===2&&u8[a]===118){const o=u8[a+1]-49;if(o>=0&&o<3)cur.T[cur.nt*3+o]=num(q,r);}
          else if((p-a===11&&is(a,"paint_color"))||(p-a===25&&is(a,"slic3rpe:mmu_segmentation"))){pc=td.decode(u8.subarray(q,r));if(pc)cur.any=true;}
          p=r+1;}
        cur.paint.push(pc);cur.nt++;}
      else if(L===6&&is(s,"object")){finish();const tag=td.decode(u8.subarray(s,e));cur={id:attr(tag,"id"),V:new Float64Array(3072),nv:0,T:new Uint32Array(3072),nt:0,paint:[],any:false,comps:[]};}
      else if(cur&&L===9&&is(s,"component")){const tag=td.decode(u8.subarray(s,e));cur.comps.push({path:attr(tag,"p:path"),id:attr(tag,"objectid"),t:T3(attr(tag,"transform"))});}
      else if(L===4&&is(s,"item")){const tag=td.decode(u8.subarray(s,e));items.push({id:attr(tag,"objectid"),t:T3(attr(tag,"transform"))});}
      i=e+1;}
    finish();return {objs,items};
  }
  async function parse3MF(buf){
    const zip=zipOpen(buf),td=new TextDecoder(),txt=async n=>{const d=await zip.read(n);return d?td.decode(d):null;};
    const rootName=zip.names.find(n=>/^\/?3D\/[^/]+\.model$/i.test(n));if(!rootName)throw new Error("3MF içinde model bulunamadı.");
    const cache=new Map(),model=async p=>{p=p.replace(/^\//,"");if(!cache.has(p)){const d=await zip.read(p);if(d===null)throw new Error("3MF eksik: "+p);cache.set(p,d.length>64e6?parseModelBytes(d):parseModel(td.decode(d)));}return cache.get(p);};
    const root=await model(rootName),set=new Map(),cfg=await txt("Metadata/model_settings.config");
    if(cfg){let m;const re=/<object\b([^>]*)>([\s\S]*?)<\/object>/g,meta=s=>Object.fromEntries([...s.matchAll(/<metadata key="([^"]+)" value="([^"]*)"/g)].map(x=>[x[1],unesc(x[2])]));
      while((m=re.exec(cfg))){const parts=new Map();let p;const rp=/<part\b([^>]*)>([\s\S]*?)<\/part>/g;
        while((p=rp.exec(m[2])))parts.set(attr(p[1],"id"),{...meta(p[2]),subtype:attr(p[1],"subtype")||"normal_part",
          extra:[...p[2].matchAll(/<metadata key="([^"]+)" value="([^"]*)"/g)].map(x=>[x[1],unesc(x[2])]).filter(([k])=>!/^(name|matrix|extruder|source_)/.test(k))});
        set.set(attr(m[1],"id"),{...meta(m[2].split("<part")[0]),parts});}}
    async function resolve(path,id,T,acc){
      const o=(await model(path)).objs.get(id);if(!o)return;
      if(o.comps){for(const c of o.comps)await resolve(c.path||path,c.id,tMul(c.t,T),acc);return;}
      const v=new Float64Array(o.verts.length);
      for(let i=0;i<v.length;i+=3){const x=o.verts[i],y=o.verts[i+1],z=o.verts[i+2];
        v[i]=x*T[0]+y*T[3]+z*T[6]+T[9];v[i+1]=x*T[1]+y*T[4]+z*T[7]+T[10];v[i+2]=x*T[2]+y*T[5]+z*T[8]+T[11];}
      const det=T[0]*(T[4]*T[8]-T[5]*T[7])-T[1]*(T[3]*T[8]-T[5]*T[6])+T[2]*(T[3]*T[7]-T[4]*T[6]);
      let tris=o.tris;if(det<0){tris=Uint32Array.from(o.tris);for(let i=0;i<tris.length;i+=3){const s=tris[i+1];tris[i+1]=tris[i+2];tris[i+2]=s;}}
      acc.push({id,verts:v,tris,paint:det<0?null:o.paint});
    }
    /* Montaj bilgisi (Bambu Studio / OrcaSlicer montaj görünümü): her nesnenin takılı haldeki konumu.
       asm = nesnenin tabladaki halinden montajdaki haline götüren dönüşüm. */
    const asmT=new Map();
    if(cfg)for(const m of cfg.matchAll(/<assemble_item\s+object_id="(\d+)"\s+(instance_id|volume_id)="0"\s+transform="([^"]+)"/g)){const e=asmT.get(m[1])||{};e[m[2]]=T3(m[3]);asmT.set(m[1],e);}
    const fromT=T=>({R:[T[0],T[3],T[6],T[1],T[4],T[7],T[2],T[5],T[8]],t:[T[9],T[10],T[11]]});
    const starts=root.items.length?root.items:[...root.objs.keys()].map(id=>({id,t:T3()})),items=[];
    for(const it of starts){
      const acc=[],s=set.get(it.id)||{parts:new Map()};await resolve(rootName,it.id,it.t,acc);if(!acc.length)continue;
      const name=s.name||("nesne "+it.id),A=asmT.get(it.id);
      /* asmSet: montajdaki ölçek. Tasarımcı bazı parçaları (ör. kesilmiş bir şapka) ayrı ölçekle, ayrı bir küme olarak montajlamış olabilir;
         farklı ölçekteki kümeler ayrı birleştirilir, birbirinin içine konmaz. */
      /* asm = I ∘ V0 ∘ C0⁻¹ ∘ B⁻¹: I montajdaki nesne duruşu, V0 ilk hacmin montajdaki dönüşümü, C0 aynı hacmin dosyadaki bileşen dönüşümü
         (köşelere zaten uygulanmış: ölçeklenmiş bağlantı pimi gibi hacimlerde ikinci kez uygulanmasın), B tabladaki yerleşim. */
      const ro=(await model(rootName)).objs.get(it.id),C0=ro&&ro.comps&&ro.comps.length?fromT(ro.comps[0].t):{R:[1,0,0,0,1,0,0,0,1],t:[0,0,0]};
      let asm=null,asmSet="",dowel=false;if(A&&A.instance_id){const I=fromT(A.instance_id),V=A.volume_id?fromT(A.volume_id):C0;asm=mul(I,mul(V,mul(ginv3(C0),ginv3(fromT(it.t)))));
        /* kesme aracının bağlantı pimi (dowel): montajda yeri kaydedilmez (hepsi nesnenin merkezinde durur); deliğine elle takılır */
        dowel=/-dowel-/i.test(name)||(Math.hypot(...V.t)<1e-6&&Math.abs(Math.hypot(V.R[0],V.R[3],V.R[6])-1)>1e-3);
        const r=I.R,det=r[0]*(r[4]*r[8]-r[5]*r[7])-r[1]*(r[3]*r[8]-r[5]*r[6])+r[2]*(r[3]*r[7]-r[4]*r[6]);asmSet=Math.cbrt(Math.abs(det)).toFixed(3);}
      items.push({name,asm,asmSet,dowel,colored:true,parts:acc.map(a=>{const ps=s.parts.get(a.id)||{};return {name:ps.name||name,verts:a.verts,tris:a.tris,paint:a.paint,extruder:+(ps.extruder||s.extruder||1)||1,subtype:ps.subtype||"normal_part",extra:ps.extra||[]};})});
    }
    const project=await zip.read("Metadata/project_settings.config");let colours=null;
    if(project)try{colours=JSON.parse(td.decode(project)).filament_colour||null;}catch(_){}
    return {items,project,colours};
  }
  /* Boyama dizgisi: üçgenin alt bölünme ağacı. Ekranda göstermek için en çok alan kaplayan filamenti bul; dosyaya dizgi aynen yazılır. */
  function paintState(s){
    if(!s)return 0;let i=s.length-1;const w={};
    const nib=()=>i<0?0:parseInt(s[i--],16);
    (function node(a){
      const c=nib(),split=c&3;
      if(!split){let st=c>>2;if(st===3){let n=nib();st=3+n;while(n===15){n=nib();st+=n;}}w[st]=(w[st]||0)+a;return;}
      for(let k=0;k<=split;k++)node(a/(split+1));
    })(1);
    let best=0,bw=0;for(const k in w)if(+k>0&&w[k]>bw){bw=w[k];best=+k;}
    return bw>=0.5?best:0;
  }
  /* Boya dizgisindeki filament numaralarını değiştirir (ağaç yapısı ve bölünme bilgisi aynen kalır). map[eski]=yeni, 0 = boyasız. */
  /* zero verilirse boyanmamış (0) bölgeler de o filamente çevrilir (parçalar tek gövdede birleşirken kendi renklerini korusun diye). */
  function remapPaint(s,map,zero){
    if(!s)return s;let i=s.length-1;const out=[];const nib=()=>i<0?0:parseInt(s[i--],16);
    const leaf=st=>{if(st<3){out.push(st<<2);return;}out.push(12);let r=st-3;while(r>=15){out.push(15);r-=15;}out.push(r);};
    (function node(){const c=nib(),split=c&3;
      if(!split){let st=c>>2;if(st===3){let n=nib();st=3+n;while(n===15){n=nib();st+=n;}}leaf(st>0?(map[st]!==undefined?map[st]:st):(zero||0));return;}
      out.push(c);for(let k=0;k<=split;k++)node();})();
    return out.reverse().map(x=>x.toString(16).toUpperCase()).join("");
  }
  /* Üçgen yönleri ters kaydedilmiş (hacmi negatif çıkan) ağları düzeltir; yoksa yüzeyler içe bakıyor sanılır ve parça modelin içine oturur. */
  function orient(pos){
    let v=0;for(let i=0;i<pos.length;i+=9){const a=i,b=i+3,c=i+6;
      v+=pos[a]*(pos[b+1]*pos[c+2]-pos[b+2]*pos[c+1])-pos[a+1]*(pos[b]*pos[c+2]-pos[b+2]*pos[c])+pos[a+2]*(pos[b]*pos[c+1]-pos[b+1]*pos[c]);}
    if(v>=0)return {pos,flipped:false};
    const o=new Float32Array(pos);for(let i=0;i<o.length;i+=9)for(let k=0;k<3;k++){const x=o[i+3+k];o[i+3+k]=o[i+6+k];o[i+6+k]=x;}
    return {pos:o,flipped:true};
  }
  /* aynı konumdaki köşeleri birleştir (sayısal açık hash; dizgi anahtarlı Map'ten çok daha hızlı) */
  function weld(pos){
    const n=pos.length/3,f=new Float32Array(pos),u=new Uint32Array(f.buffer),t=new Uint32Array(n);let sz=1;while(sz<2*n)sz<<=1;
    const tab=new Int32Array(sz).fill(-1),mask=sz-1,first=new Int32Array(n),ids=new Int32Array(n);let nv=0;
    for(let i=0;i<n;i++){const x=u[3*i],y=u[3*i+1],z=u[3*i+2];let s=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&mask;
      while(true){const q=tab[s];if(q<0){tab[s]=i;first[nv]=i;ids[i]=nv++;break;}if(u[3*q]===x&&u[3*q+1]===y&&u[3*q+2]===z){ids[i]=ids[q];break;}s=(s+1)&mask;}
      t[i]=ids[i];}
    const v=new Float64Array(nv*3);for(let k=0;k<nv;k++){const i=first[k];v[3*k]=f[3*i];v[3*k+1]=f[3*i+1];v[3*k+2]=f[3*i+2];}
    return {verts:v,tris:t};
  }
  function soup(parts){
    let n=0;parts.forEach(p=>n+=p.tris.length);const o=new Float32Array(n*3);let k=0;
    parts.forEach(p=>{for(let i=0;i<p.tris.length;i++){const a=p.tris[i]*3;o[k++]=p.verts[a];o[k++]=p.verts[a+1];o[k++]=p.verts[a+2];}});return o;
  }
  /* Tek nesne, her parça kendi filamentiyle: OrcaSlicer ve Bambu Studio bunu çok parçalı tek model olarak açar. */
  async function build3MF(parts,opt){
    const te=new TextEncoder(),nf=v=>String(+v.toPrecision(9)),plate=opt.plate||256,uid=(a,b)=>`${String(a).padStart(8,"0")}-${b}-4c03-9d28-80fed5dfa1dc`;
    const isSolid=p=>!p.subtype||p.subtype==="normal_part";
    /* opt.layFlat: her ayrı nesne en geniş düz yüzü (çoğu zaman kesim yüzü) tablaya gelecek şekilde döndürülür */
    if(opt.layFlat&&opt.separate){const by=new Map();parts.forEach((p,k)=>{const g=p.obj||0;if(!by.has(g))by.set(g,[]);by.get(g).push(k);});
      parts=parts.slice();for(const ks of by.values()){const sol=ks.filter(k=>isSolid(parts[k]));if(!sol.length)continue;const L=layFlat(sol.map(k=>parts[k]));
        if(Math.abs(L.R[0]-1)+Math.abs(L.R[4]-1)+Math.abs(L.R[8]-1)<1e-9)continue;ks.forEach(k=>{parts[k]={...parts[k],verts:apply(parts[k].verts,{R:L.R,t:[0,0,0]},Float64Array)};});}}
    /* Nesneler: normalde hepsi tek nesne (dilimleyici birleştirir). opt.separate ise her model ayrı nesne olur ve tablaya yan yana dizilir
       (renge göre bölünmüş, ayrı basılacak parçalar için). */
    const gkeys=[],groups=new Map();parts.forEach((p,k)=>{const g=opt.separate?(p.obj||0):0;if(!groups.has(g)){groups.set(g,[]);gkeys.push(g);}groups.get(g).push(k);});
    const G=gkeys.map(g=>{const ks=groups.get(g),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],sol=ks.filter(k=>isSolid(parts[k]));
      (sol.length?sol:ks).forEach(k=>{const v=parts[k].verts;for(let i=0;i<v.length;i++){const a=i%3;if(v[i]<lo[a])lo[a]=v[i];if(v[i]>hi[a])hi[a]=v[i];}});
      return {ks,c:[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]],w:hi[0]-lo[0],d:hi[1]-lo[1],name:(parts[ks[0]].objName||opt.name||"birlesik")};});
    /* yerleşim: tek nesne ortada; ayrı nesneler sıra sıra, 6 mm arayla */
    const pm=opt.plates===true?"each":(opt.plates||""),perPlate=!!pm&&G.length>1;
    if(G.length===1){G[0].pos=[plate/2,plate/2];}
    else if(perPlate&&pm==="colour"){/* renk renk tablalar: aynı renkli nesneler bir tablaya yan yana (raf usulü) dizilir, sığmayan sonraki tabla */
      const M=6,gap=5,colOf=g=>{const p=g.ks.map(k=>parts[k]).find(isSolid)||parts[g.ks[0]];return p.extruder||1;};
      const byC=new Map();G.forEach(g=>{const c=colOf(g);if(!byC.has(c))byC.set(c,[]);byC.get(c).push(g);});
      const plates=[];[...byC.keys()].sort((a,b)=>a-b).forEach(c=>{const list=byC.get(c).sort((a,b)=>b.d-a.d||b.w-a.w);let cur=null;
        for(const g of list){const fit=()=>{if(!cur)return false;let {x,y,row}=cur;if(x>M&&x+g.w>plate-M){x=M;y+=row+gap;row=0;}if(y+g.d>plate-M&&y>M)return false;cur.x=x;cur.y=y;cur.row=row;return true;};
          if(!fit()){cur={x:M,y:M,row:0,items:[],c};plates.push(cur);}
          g.local=[cur.x+g.w/2,cur.y+g.d/2];cur.x+=g.w+gap;cur.row=Math.max(cur.row,g.d);cur.items.push(g);}});
      const cols=Math.ceil(Math.sqrt(plates.length)-1e-9);
      plates.forEach((pl,pi)=>{const c=pi%cols,r=Math.floor(pi/cols),ox=c*plate*1.2,oy=-r*plate*1.2;
        /* tabla içinde ortala */const W=Math.max(...pl.items.map(g=>g.local[0]+g.w/2))+M,H=Math.max(...pl.items.map(g=>g.local[1]+g.d/2))+M,dx=Math.max(0,(plate-W)/2),dy=Math.max(0,(plate-H)/2);
        pl.items.forEach(g=>{g.plate=pi+1;g.plateName=(opt.colourName?opt.colourName(pl.c):"Renk "+pl.c);g.pos=[ox+g.local[0]+dx,oy+g.local[1]+dy];});});
      G.plateCount=plates.length;}
    else if(perPlate){/* her nesne kendi tablasında: Bambu/Orca tablaları ızgarası (aralarında tabla boyunun beşte biri) */
      const cols=Math.ceil(Math.sqrt(G.length)-1e-9);G.forEach((g,gi)=>{const c=gi%cols,r=Math.floor(gi/cols);g.plate=gi+1;g.pos=[c*plate*1.2+plate/2,-r*plate*1.2+plate/2];});}
    else{const gap=6;let x=0,y=0,row=0;const rows=[[]];G.forEach(g=>{if(x>0&&x+g.w>plate){x=0;y+=row+gap;row=0;rows.push([]);}g.pos=[x+g.w/2,y+g.d/2];x+=g.w+gap;row=Math.max(row,g.d);rows[rows.length-1].push(g);});
      const W=Math.max(...G.map(g=>g.pos[0]+g.w/2)),H=Math.max(...G.map(g=>g.pos[1]+g.d/2));G.forEach(g=>{g.pos=[g.pos[0]+plate/2-W/2,g.pos[1]+plate/2-H/2];});}
    if(opt.onLayout)opt.onLayout(G.map(g=>({name:g.name,plate:g.plate||1})));
    const gOf=new Int32Array(parts.length);G.forEach((g,gi)=>g.ks.forEach(k=>gOf[k]=gi));
    const ns='xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';
    /* Her parça kendi iç dosyasına yazılır (Bambu Studio gibi); metin küçük parçalar halinde kodlanır. */
    const files=parts.map((p,k)=>{const c=G[gOf[k]].c;
      const out=[];let buf=[],n=0;const flush=()=>{if(buf.length){out.push(te.encode(buf.join("")));buf=[];n=0;}},put=s=>{buf.push(s);if(++n>=50000)flush();};
      put('<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" '+ns+'>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n');
      put(`  <object id="${k+1}" p:UUID="${uid(k+1,"81cb")}" type="model">\n   <mesh>\n    <vertices>\n`);
      for(let i=0;i<p.verts.length;i+=3)put(`     <vertex x="${nf(p.verts[i]-c[0])}" y="${nf(p.verts[i+1]-c[1])}" z="${nf(p.verts[i+2]-c[2])}"/>\n`);
      put("    </vertices>\n    <triangles>\n");
      for(let i=0;i<p.tris.length;i+=3){const pc=p.paint&&p.paint[i/3];put(`     <triangle v1="${p.tris[i]}" v2="${p.tris[i+1]}" v3="${p.tris[i+2]}"${pc?` paint_color="${pc}"`:""}/>\n`);}
      put("    </triangles>\n   </mesh>\n  </object>\n </resources>\n <build/>\n</model>\n");flush();
      return {name:`3D/Objects/object_${k+1}.model`,data:out};
    });
    const P=parts.length,rid=gi=>P+1+gi;
    const rootXml='<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" '+ns+'>\n <metadata name="Application">BambuStudio-01.09.00.00</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n'
      +G.map((g,gi)=>`  <object id="${rid(gi)}" p:UUID="${uid(rid(gi),"61cb")}" type="model">\n   <components>\n`
        +g.ks.map(k=>`    <component p:path="/3D/Objects/object_${k+1}.model" objectid="${k+1}" p:UUID="${uid(k+1,"b206")}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>\n`).join("")+`   </components>\n  </object>\n`).join("")
      +` </resources>\n <build p:UUID="${uid(0,"2c7c")}">\n`
      +G.map((g,gi)=>`  <item objectid="${rid(gi)}" p:UUID="${uid(rid(gi),"3d8f")}" transform="1 0 0 0 1 0 0 0 1 ${nf(g.pos[0])} ${nf(g.pos[1])} 0" printable="1"/>\n`).join("")
      +` </build>\n</model>\n`;
    const cfg='<?xml version="1.0" encoding="UTF-8"?>\n<config>\n'
      +G.map((g,gi)=>{const ps=g.ks.map(k=>parts[k]),faces=ps.reduce((s,p)=>s+p.tris.length/3,0);
        return `  <object id="${rid(gi)}">\n    <metadata key="name" value="${esc(g.name)}"/>\n    <metadata key="extruder" value="${(ps.find(isSolid)||ps[0]).extruder}"/>\n    <metadata face_count="${faces}"/>\n`
        +g.ks.map(k=>{const p=parts[k];return `    <part id="${k+1}" subtype="${esc(p.subtype||"normal_part")}">\n      <metadata key="name" value="${esc(p.name)}"/>\n      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n      <metadata key="extruder" value="${p.extruder}"/>\n`+(p.extra||[]).map(([k2,v])=>`      <metadata key="${esc(k2)}" value="${esc(v)}"/>\n`).join("")+`      <mesh_stat face_count="${p.tris.length/3}" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>\n    </part>\n`;}).join("")
        +"  </object>\n";}).join("")
      +(perPlate?[...new Set(G.map(g=>g.plate))].sort((a,b)=>a-b).map(pid=>`  <plate>\n    <metadata key="plater_id" value="${pid}"/>\n    <metadata key="plater_name" value="${esc(G.find(g=>g.plate===pid).plateName||G.find(g=>g.plate===pid).name)}"/>\n    <metadata key="locked" value="false"/>\n`
        +G.map((g,gi)=>g.plate!==pid?"":`    <model_instance>\n      <metadata key="object_id" value="${rid(gi)}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="${1000+gi}"/>\n    </model_instance>\n`).join("")+`  </plate>\n`).join(""):"")
      +"</config>\n";
    const entries=[
      {name:"[Content_Types].xml",data:te.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n</Types>\n')},
      {name:"_rels/.rels",data:te.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>\n')},
      {name:"3D/3dmodel.model",data:te.encode(rootXml)},
      {name:"3D/_rels/3dmodel.model.rels",data:te.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'+files.map((f,k)=>` <Relationship Target="/${f.name}" Id="rel-${k+1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n`).join("")+'</Relationships>\n')},
      ...files,
      {name:"Metadata/model_settings.config",data:te.encode(cfg)}];
    if(opt.project)entries.push({name:"Metadata/project_settings.config",data:opt.project});
    return cat(await zipBuild(entries,true));
  }
  /* Silindir ağı (a'dan b'ye, yarıçap r): pim ve pim deliği için. */
  function cylMesh(a,b,r,seg=24){
    const ax=sub(b,a),L=Math.hypot(...ax),n=ax.map(x=>x/L),u=perp(n),v=cross(n,u),V=[],T=[];
    for(let i=0;i<seg;i++){const t=2*Math.PI*i/seg,c=Math.cos(t)*r,s=Math.sin(t)*r;for(const base of [a,b])V.push(base[0]+u[0]*c+v[0]*s,base[1]+u[1]*c+v[1]*s,base[2]+u[2]*c+v[2]*s);}
    const ca=V.length/3;V.push(...a);const cb=V.length/3;V.push(...b);
    for(let i=0;i<seg;i++){const j=(i+1)%seg,a0=2*i,b0=2*i+1,a1=2*j,b1=2*j+1;T.push(a0,a1,b1,a0,b1,b0,ca,a1,a0,cb,b0,b1);}
    return {verts:Float64Array.from(V),tris:Uint32Array.from(T)};
  }
  /* Parça payı: her köşe, köşe normali boyunca g mm içeri (yeni dizi döner) */
  function shrinkMesh(verts,tris,g){const Vp=Float64Array.from(verts),Tp=tris,N=new Float64Array(Vp.length);
    for(let t=0;t<Tp.length;t+=3){const a=3*Tp[t],b=3*Tp[t+1],c=3*Tp[t+2],n=cross([Vp[b]-Vp[a],Vp[b+1]-Vp[a+1],Vp[b+2]-Vp[a+2]],[Vp[c]-Vp[a],Vp[c+1]-Vp[a+1],Vp[c+2]-Vp[a+2]]);for(const i of [a,b,c])for(let k=0;k<3;k++)N[i+k]+=n[k];}
    for(let i=0;i<Vp.length;i+=3){const L=Math.hypot(N[i],N[i+1],N[i+2])||1;for(let k=0;k<3;k++)Vp[i+k]-=N[i+k]/L*g;}return Vp;}
  /* Renge göre bölme (kakma): renk bölgesi yüzeyden içeri `depth` mm kalınlıkta ayrı bir parça olur; gövdede aynı biçimde bir yuva kalır.
     Bölge yüzeyi + içe kaydırılmış kopyası + kenar duvarları = kapalı parça; gövde = kalan yüzey + yuva tabanı + duvarlar (ters). Boolean gerekmez.
     Her parçaya içe doğru pim(ler), gövdeye toleranslı delik (negatif parça) eklenir. */
  /* Renge göre bölme (sektörde yaygın akış: renk bölgelerini temizle → bölgeleri ayır → açık sınırları kapakla mühürle → bağlantı pimi ekle).
     1) Renk temizliği: hiçbir komşusu kendi renginde olmayan tek başına üçgenler komşularının çoğunluğuna katılır.
     2) Adalar: tek bir bölgenin içinde kalan küçük bölge (kafadaki göz, burun) önce o bölgeye katılır; kafa gözleriyle çıkar, gözler bir alt seviyede
        kafadan kesilir. Ana bölgenin adaları (gövdedeki kol, düğme) doğrudan kesilir.
     3) Soyma: parçalar küçükten büyüğe tek tek ayrılır. Her seferinde parça ile KALAN model arasındaki sınır halkası tek bir kapakla kapatılır;
        kapak parçaya ters, kalana düz eklenir → iki taraf da kapalı katı ve kesim yüzleri birebir aynı. Kalana eklenen kapak, o halkada
        kalanın hangi bölgesi varsa ona katılır (kafa sonra soyulurken şapkanın kapağı kafanın tepesi olur).
     4) Sığ bölge (kapaktan en uzak noktası < kakma kalınlığı): yüzeyden içeri kakma, gövdede yuva.
     5) Bağlantı: her kesim yüzünün ortasına, parçadan komşuya doğru pim; komşuya toleranslı delik (negatif parça). */
  async function colorSplit(part,opt){
    const d=opt.depth||1.5;let minA=opt.minArea||4;const w=weld(soup([part])),V0=Array.from(w.verts),T0=Array.from(w.tris),nt0=T0.length/3;
    const col=[];for(let t=0;t<nt0;t++){const s=part.paint&&part.paint[t];col.push((s&&paintState(s))||part.extruder);}
    let vol=0;for(let t=0;t<nt0;t++){const a=3*T0[3*t],b=3*T0[3*t+1],c=3*T0[3*t+2];vol+=V0[a]*(V0[b+1]*V0[c+2]-V0[b+2]*V0[c+1])-V0[a+1]*(V0[b]*V0[c+2]-V0[b+2]*V0[c])+V0[a+2]*(V0[b]*V0[c+1]-V0[b+1]*V0[c]);}
    if(vol<0)for(let t=0;t<nt0;t++){const x=T0[3*t+1];T0[3*t+1]=T0[3*t+2];T0[3*t+2]=x;}
    const stats={cut:0,inlay:0,left:0,small:0,planar:0};
    const triInfo=(V,T,t)=>{const a=3*T[3*t],b=3*T[3*t+1],c=3*T[3*t+2],n=cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]),L=Math.hypot(...n);return {A:L/2,n:L?n.map(x=>x/L):[0,0,0],m:[(V[a]+V[b]+V[c])/3,(V[a+1]+V[b+1]+V[c+1])/3,(V[a+2]+V[b+2]+V[c+2])/3]};};
    /* komşuluk: her üçgen kenarının karşısındaki üçgen (açık hash, tipli diziler; Map'ten ~10 kat hızlı). opp[3t+e] = komşu üçgen ya da -1 */
    const adjacency=(T,nv)=>{const m=T.length,opp=new Int32Array(m).fill(-1);let sz=1;while(sz<2*m)sz<<=1;const tab=new Int32Array(sz).fill(-1),mask=sz-1;
      for(let hE=0;hE<m;hE++){const a=T[hE],b=T[hE%3===2?hE-2:hE+1],lo=a<b?a:b,hi=a<b?b:a;let s=((lo*73856093)^(hi*19349663))&mask;
        while(true){const q=tab[s];if(q<0){tab[s]=hE;break;}const qa=T[q],qb=T[q%3===2?q-2:q+1];if(((qa===lo&&qb===hi)||(qa===hi&&qb===lo))&&opp[q]<0&&(q/3|0)!==(hE/3|0)){opp[q]=hE/3|0;opp[hE]=q/3|0;break;}s=(s+1)&mask;}}
      return opp;};
    /* halka kapağı: [i,j,k] üçgenleri halka yönünde; gerekirse merkeze yeni köşe (V'ye eklenir) */
    function capLoop(V,L){const n=[0,0,0],c=[0,0,0];for(let i=0;i<L.length;i++){const p=L[i]*3,q=L[(i+1)%L.length]*3;n[0]+=(V[p+1]-V[q+1])*(V[p+2]+V[q+2]);n[1]+=(V[p+2]-V[q+2])*(V[p]+V[q]);n[2]+=(V[p]-V[q])*(V[p+1]+V[q+1]);for(let k=0;k<3;k++)c[k]+=V[p+k]/L.length;}
      const nn=Math.hypot(...n);if(nn<1e-9)return null;const N=n.map(x=>x/nn),u=perp(N),v=cross(N,u),P2=L.map(i=>[(V[3*i]-c[0])*u[0]+(V[3*i+1]-c[1])*u[1]+(V[3*i+2]-c[2])*u[2],(V[3*i]-c[0])*v[0]+(V[3*i+1]-c[1])*v[1]+(V[3*i+2]-c[2])*v[2]]);
      let rin=Infinity;P2.forEach(p=>{rin=Math.min(rin,Math.hypot(...p));});
      /* düz halka → kulak kesme (düz kapak). Eğri/kıvrık halka ya da kesme başarısızsa → zar kapak: halkanın içe doğru kopyaları,
         sonra iç noktalar komşularının ortalamasına çekilir (sabun zarı gibi pürüzsüz, sivri tepe yok). */
      let flat=0,rad=0;L.forEach(i=>{flat=Math.max(flat,Math.abs((V[3*i]-c[0])*N[0]+(V[3*i+1]-c[1])*N[1]+(V[3*i+2]-c[2])*N[2]));rad=Math.max(rad,Math.hypot(V[3*i]-c[0],V[3*i+1]-c[1],V[3*i+2]-c[2]));});
      const ear=flat<0.03*rad?earClip(P2):null;let tris;if(ear)tris=ear.map(([i,j,k])=>[L[i],L[j],L[k]]);
      else{/* Zar kapak (Blender'daki grid fill gibi): halka bir diskin kenarı sayılır, içi harmonik uzantıyla doldurulur.
           Halkanın şekli Fourier bileşenlerine ayrılır; içeride n. bileşen r^n ile söner: kenarın kıvrımları içeri doğru yumuşar,
           ortada sivri tepe ya da koni oluşmaz. İç halkalar içe doğru seyrekleşir, halkalar fermuar gibi üçgenlenir. */
        const m=L.length,th=new Float64Array(m);let per=0;for(let i=0;i<m;i++){th[i]=per;const p=3*L[i],q=3*L[(i+1)%m];per+=Math.hypot(V[q]-V[p],V[q+1]-V[p+1],V[q+2]-V[p+2]);}
        for(let i=0;i<m;i++)th[i]=th[i]/per*2*Math.PI;
        /* katsayılar: halka yay uzunluğuna göre eşit aralıklı yeniden örneklenir (düzensiz aralık yüksek bileşenleri bozuyordu) */
        const MU=Math.max(64,Math.min(1024,2*m)),U=[];{let j=0;for(let s=0;s<MU;s++){const t=s/MU*2*Math.PI;while(j+1<m&&th[j+1]<=t)j++;const t0=th[j],t1=j+1<m?th[j+1]:2*Math.PI,f=t1>t0?(t-t0)/(t1-t0):0,p=3*L[j],q=3*L[(j+1)%m];U.push([V[p]+(V[q]-V[p])*f,V[p+1]+(V[q+1]-V[p+1])*f,V[p+2]+(V[q+2]-V[p+2])*f]);}}
        const NF=Math.min(Math.floor(MU/4),128),A=[],B=[],a0=[0,0,0];for(const u of U)for(let d=0;d<3;d++)a0[d]+=u[d]/MU;
        for(let n=1;n<=NF;n++){const an=[0,0,0],bn=[0,0,0];for(let s=0;s<MU;s++){const t=s/MU*2*Math.PI*n,cs=Math.cos(t)*2/MU,sn=Math.sin(t)*2/MU;for(let d=0;d<3;d++){an[d]+=U[s][d]*cs;bn[d]+=U[s][d]*sn;}}A.push(an);B.push(bn);}
        const at=(r,ph)=>{const o=a0.slice();let rn=1;for(let n=1;n<=NF;n++){rn*=r;if(rn<1e-6)break;const cs=Math.cos(n*ph),sn=Math.sin(n*ph);for(let d=0;d<3;d++)o[d]+=rn*(A[n-1][d]*cs+B[n-1][d]*sn);}return o;};
        const Rm=per/(2*Math.PI),eL=per/m,K=Math.max(4,Math.min(48,Math.round(Rm/Math.max(eL*1.5,Rm/48))));
        const rings=[{ids:L,ph:Array.from(th)}];
        for(let k=1;k<K;k++){const r=1-k/K,mk=Math.max(8,Math.round(m*Math.min(1,r*1.15))),ids=[],ph=[];
          for(let i=0;i<mk;i++){const f=i/mk*2*Math.PI,pt=at(r,f);ids.push(V.length/3);V.push(pt[0],pt[1],pt[2]);ph.push(f);}rings.push({ids,ph});}
        const ci=V.length/3;V.push(a0[0],a0[1],a0[2]);
        tris=[];
        for(let k=0;k+1<rings.length;k++){const Ra=rings[k],Rb=rings[k+1],na=Ra.ids.length,nb=Rb.ids.length;
          /* fermuar: iki halkada da açı sırasıyla ilerle; önce başlangıç noktalarını eşle */
          let j0=0,bd=Infinity;for(let j=0;j<nb;j++){let d=Math.abs(Rb.ph[j]-Ra.ph[0]);d=Math.min(d,2*Math.PI-d);if(d<bd){bd=d;j0=j;}}
          let i=0,j=0;const pa=x=>x<na?Ra.ph[x]:Ra.ph[x-na]+2*Math.PI,pb=x=>{const v=Rb.ph[(j0+x)%nb]+(j0+x>=nb?2*Math.PI:0);return v<Ra.ph[0]-Math.PI?v+2*Math.PI:v;};
          while(i<na||j<nb){const A1=Ra.ids[i%na],A2=Ra.ids[(i+1)%na],B1=Rb.ids[(j0+j)%nb],B2=Rb.ids[(j0+j+1)%nb];
            if(j>=nb||(i<na&&pa(i+1)<=pb(j+1))){tris.push([A1,A2,B1]);i++;}else{tris.push([A1,B2,B1]);j++;}}}
        const Z=rings[rings.length-1].ids;for(let i=0;i<Z.length;i++)tris.push([Z[i],Z[(i+1)%Z.length],ci]);}
      return {N,c,rin,tris};}
    async function level(M,forceBase,depthLeft){
      let {V,T,C}=M;
      const nv0=V.length/3;
      /* 1) temizlik */
      {const op=adjacency(T,nv0),nbs=t=>{const o=[];for(let e=0;e<3;e++){const x=op[3*t+e];if(x>=0)o.push(x);}return o;};
        for(let pass=0;pass<2;pass++){const nc=C.slice();for(let t=0;t<T.length/3;t++){const cnt=new Map();for(const o of nbs(t))cnt.set(C[o],(cnt.get(C[o])||0)+1);if(cnt.get(C[t]))continue;let best=C[t],bn=0;cnt.forEach((n,c)=>{if(n>bn&&n>=2){bn=n;best=c;}});nc[t]=best;}C=nc;}}
      /* 1b) kesim çizgisini yumuşat: renk sınırındaki köşeler, sınır boyunca komşularının ortasına doğru (yüzeye teğet) kayar → tırtıksız çizgi */
      if(opt.smooth===true){const op0=adjacency(T,nv0),deg=new Map(),nbr=new Map();
        for(let hE=0;hE<T.length;hE++){const t=hE/3|0,o=op0[hE];if(o<0||o<t||C[o]===C[t])continue;const a=T[hE],b=T[hE%3===2?hE-2:hE+1];for(const [x,y] of [[a,b],[b,a]]){deg.set(x,(deg.get(x)||0)+1);let s=nbr.get(x);if(!s)nbr.set(x,s=[]);s.push(y);}}
        const VN=new Float64Array(V.length);for(let t=0;t<T.length/3;t++){const f=triInfo(V,T,t);for(let e=0;e<3;e++){const i=3*T[3*t+e];for(let k=0;k<3;k++)VN[i+k]+=f.n[k]*f.A;}}
        /* keskin köşe/kenardaki köşeler (kutunun köşesi gibi) yerinde kalır: komşu yüz normalleri ortalamadan 25°'den fazla sapıyorsa */
        const sharp=new Uint8Array(V.length/3);for(let t=0;t<T.length/3;t++){const f=triInfo(V,T,t);for(let e=0;e<3;e++){const i=T[3*t+e],p=3*i,nl=Math.hypot(VN[p],VN[p+1],VN[p+2])||1;if((f.n[0]*VN[p]+f.n[1]*VN[p+1]+f.n[2]*VN[p+2])/nl<0.9)sharp[i]=1;}}
        const pts=[...deg.keys()].filter(x=>deg.get(x)===2&&!sharp[x]);
        for(let it=0;it<6;it++){const upd=[];for(const x of pts){const [a,b]=nbr.get(x),p=3*x;const m=[0,1,2].map(k=>(V[3*a+k]+V[3*b+k])/2-V[p+k]),nl=Math.hypot(VN[p],VN[p+1],VN[p+2])||1,nn=[VN[p]/nl,VN[p+1]/nl,VN[p+2]/nl],dn=m[0]*nn[0]+m[1]*nn[1]+m[2]*nn[2];
            upd.push([p,[0,1,2].map(k=>0.5*(m[k]-dn*nn[k]))]);}for(const [p,dv] of upd)for(let k=0;k<3;k++)V[p+k]+=dv[k];}}
      /* 2) bölgeler ve adalar → gruplar */
      const nt=T.length/3,op1=adjacency(T,nv0),nbs=t=>{const o=[];for(let e=0;e<3;e++){const x=op1[3*t+e];if(x>=0)o.push(x);}return o;};
      const area=[];for(let t=0;t<nt;t++)area.push(triInfo(V,T,t).A);
      const reg=new Int32Array(nt).fill(-1),R=[];
      for(let s=0;s<nt;s++){if(reg[s]>=0)continue;const id=R.length,list=[s];reg[s]=id;let A=0;for(let q=0;q<list.length;q++){const t=list[q];A+=area[t];for(const o of nbs(t))if(reg[o]<0&&C[o]===C[s]){reg[o]=id;list.push(o);}}R.push({id,col:C[s],tris:list,area:A});}
      if(R.length<2)return [{V,T,C,colour:C[0],pins:[],holes:[]}];
      const nb=R.map(()=>new Set());for(let t=0;t<nt;t++)for(const o of nbs(t))if(reg[o]!==reg[t])nb[reg[t]].add(reg[o]);
      /* ana bölge: üst seviyede modelin tablaya basan bölümü (en alttaki %4'lük dilimde en çok alanı olan bölge; kardan adamda beyaz gövde,
         şapka+atkının örgü yüzeyi daha büyük olsa da). Alt seviyede o parçanın kendi rengi. */
      let baseR=null;
      if(forceBase==null){let zmin=Infinity,zmax=-Infinity;for(let i=2;i<V.length;i+=3){if(V[i]<zmin)zmin=V[i];if(V[i]>zmax)zmax=V[i];}const lim=zmin+0.04*(zmax-zmin),low=new Map();
        for(let t=0;t<nt;t++){const a=3*T[3*t],b=3*T[3*t+1],c=3*T[3*t+2];if(Math.min(V[a+2],V[b+2],V[c+2])<=lim)low.set(reg[t],(low.get(reg[t])||0)+area[t]);}
        const best=[...low.entries()].sort((x,y)=>y[1]-x[1])[0];if(best)baseR=R[best[0]];}
      if(!baseR)baseR=R.filter(r=>forceBase==null||r.col===forceBase).sort((a,b)=>b.area-a.area)[0]||R.slice().sort((a,b)=>b.area-a.area)[0];
      const par=R.map(r=>r.id),find=x=>par[x]===x?x:(par[x]=find(par[x])),garea=x=>R.filter(q=>find(q.id)===x).reduce((s,q)=>s+q.area,0);
      for(let it=0;it<4;it++)R.forEach(r=>{if(find(r.id)!==r.id||r.id===baseR.id)return;const ns=[...new Set([...nb[r.id]].map(find))].filter(x=>x!==r.id);
        if(ns.length===1&&ns[0]!==find(baseR.id)&&garea(r.id)<garea(ns[0]))par[r.id]=ns[0];});
      const gid=new Map(),G=[];R.forEach(r=>{const g=find(r.id);if(!gid.has(g)){gid.set(g,G.length);G.push({col:R[g].col,area:0});}G[gid.get(g)].area+=r.area;});
      let gOf=[];for(let t=0;t<nt;t++)gOf.push(gid.get(find(reg[t])));
      const baseG=gOf[baseR.tris[0]];
      const order=G.map((g,i)=>i).filter(i=>i!==baseG&&(forceBase==null||G[i].col!==forceBase)).sort((a,b)=>G[a].area-G[b].area); /* parçanın kendi rengindeki ayrı adacıklar o parçada kalır */
      const out=[null],pieceOf=new Map([[baseG,0]]),conns=[];
      const planeCuts=(g,loops,bad,lift=0)=>{
        if(bad||!loops.length||loops.length>4)return null;
        let V2=V.slice(),T2=T.slice(),C2=C.slice(),G2=gOf.slice();const planes=[];
        for(const lp of loops){const L=lp.L,n=[0,0,0],c=[0,0,0];for(let i=0;i<L.length;i++){const p=L[i]*3,q=L[(i+1)%L.length]*3;n[0]+=(V[p+1]-V[q+1])*(V[p+2]+V[q+2]);n[1]+=(V[p+2]-V[q+2])*(V[p]+V[q]);n[2]+=(V[p]-V[q])*(V[p+1]+V[q+1]);for(let k=0;k<3;k++)c[k]+=V[p+k]/L.length;}
          const nn=Math.hypot(...n);if(nn<1e-9)return null;const N=n.map(x=>x/nn);let rad=0,flat=0;L.forEach(i=>{rad=Math.max(rad,Math.hypot(V[3*i]-c[0],V[3*i+1]-c[1],V[3*i+2]-c[2]));flat=Math.max(flat,Math.abs((V[3*i]-c[0])*N[0]+(V[3*i+1]-c[1])*N[1]+(V[3*i+2]-c[2])*N[2]));});
          if(flat>0.45*rad)return null;const cl=c.map((x,k)=>x+N[k]*Math.min(lift,0.15*rad,1.5));planes.push({N,c:cl,rad,L});}
        const barrier=new Set();
        for(const pl of planes){const nt2=T2.length/3,nv2=V2.length/3,op=adjacency(T2,nv2),D=new Float64Array(nv2);
          for(let i=0;i<nv2;i++){let d=(V2[3*i]-pl.c[0])*pl.N[0]+(V2[3*i+1]-pl.c[1])*pl.N[1]+(V2[3*i+2]-pl.c[2])*pl.N[2];if(Math.abs(d)<1e-7)d=1e-7;D[i]=d;}
          const crosses=t=>{const a=D[T2[3*t]]>0,b=D[T2[3*t+1]]>0,c=D[T2[3*t+2]]>0;return a!==b||b!==c;};
          const inL=new Set(pl.L),seen=new Uint8Array(nt2),X=[],q=[];
          for(let t=0;t<nt2;t++)if(crosses(t)&&(G2[t]===g||inL.has(T2[3*t])||inL.has(T2[3*t+1])||inL.has(T2[3*t+2]))){seen[t]=1;q.push(t);}
          if(!q.length)return null;
          const lim2=(2.2*pl.rad)**2;
          while(q.length){const t=q.pop();X.push(t);for(let e=0;e<3;e++){const o=op[3*t+e];if(o<0||seen[o]||!crosses(o))continue;
            const a=3*T2[3*o];if((V2[a]-pl.c[0])**2+(V2[a+1]-pl.c[1])**2+(V2[a+2]-pl.c[2])**2>lim2)continue;seen[o]=1;q.push(o);}}
          const ev=new Map(),mid=(a,b)=>{const k=a<b?a*nv2+b:b*nv2+a;let j=ev.get(k);if(j===undefined){const f=D[a]/(D[a]-D[b]);j=V2.length/3;V2.push(V2[3*a]+(V2[3*b]-V2[3*a])*f,V2[3*a+1]+(V2[3*b+1]-V2[3*a+1])*f,V2[3*a+2]+(V2[3*b+2]-V2[3*a+2])*f);ev.set(k,j);}return j;};
          for(const t of X){let p=T2[3*t],q1=T2[3*t+1],r=T2[3*t+2];
            /* tek başına taraftaki köşe başa gelecek şekilde döndür (yön korunur) */
            const sp=D[p]>0,sq=D[q1]>0,sr=D[r]>0;if(sq!==sp&&sq!==sr){[p,q1,r]=[q1,r,p];}else if(sr!==sp&&sr!==sq){[p,q1,r]=[r,p,q1];}
            const e1=mid(p,q1),e2=mid(p,r);T2[3*t]=p;T2[3*t+1]=e1;T2[3*t+2]=e2;T2.push(e1,q1,r,e1,r,e2);C2.push(C2[t],C2[t]);G2.push(G2[t],G2[t]);
            barrier.add(e1<e2?e1+","+e2:e2+","+e1);}}
        /* parça: g'nin, bütün düzlemlerin parça tarafında kalan üçgenlerinden başlayıp kesim çizgilerini geçmeden yayılan bölüm */
        const nt3=T2.length/3,op3=adjacency(T2,V2.length/3),vis=new Uint8Array(nt3),q=[];
        const side=t=>{const a=3*T2[3*t],b=3*T2[3*t+1],c=3*T2[3*t+2],m=[(V2[a]+V2[b]+V2[c])/3,(V2[a+1]+V2[b+1]+V2[c+1])/3,(V2[a+2]+V2[b+2]+V2[c+2])/3];return planes.every(pl=>(m[0]-pl.c[0])*pl.N[0]+(m[1]-pl.c[1])*pl.N[1]+(m[2]-pl.c[2])*pl.N[2]>0);};
        for(let t=0;t<nt3;t++)if(G2[t]===g&&side(t)){vis[t]=1;q.push(t);}
        if(!q.length)return null;let cnt=0;
        while(q.length){const t=q.pop();cnt++;for(let e=0;e<3;e++){const o=op3[3*t+e];if(o<0||vis[o])continue;const a=T2[3*t+e],b=T2[3*t+(e+1)%3];if(barrier.has(a<b?a+","+b:b+","+a))continue;vis[o]=1;q.push(o);}}
        if(cnt>=nt3*0.98)return null; /* kesim kapanmadı, her yere yayıldı */
        /* sızıntı denetimi: düzlem kesimi kapanmadıysa parça başka renklerin büyük alanlarını yutar (kardan adamın gövdesi atkıya geçmişti).
           Parçaya giren yabancı alan ya da dışarıda kalan kendi alanı, bölgenin %25'ini aşarsa bu kesim reddedilir, eski yönteme düşülür. */
        {let own=0,foreign=0,lost=0;for(let t=0;t<nt3;t++){const a=3*T2[3*t],b=3*T2[3*t+1],c=3*T2[3*t+2],n=cross([V2[b]-V2[a],V2[b+1]-V2[a+1],V2[b+2]-V2[a+2]],[V2[c]-V2[a],V2[c+1]-V2[a+1],V2[c+2]-V2[a+2]]),A=Math.hypot(...n)/2;
            if(vis[t]){if(G2[t]===g)own+=A;else foreign+=A;}else if(G2[t]===g)lost+=A;}
          if(foreign>0.25*(own+lost)||lost>0.25*(own+lost))return null;
          /* taşma ölçüsü: parçaya giren başka renkli yüzeyin düzlemden en yüksek noktası (örgü kabartması gibi) */
          var fArea=foreign,fOwn=own,fLost=lost,fH=0,fReach=0;for(const k of barrier){for(const i of k.split(",")){const a=3*i;for(const pl of planes){const r=Math.hypot(V2[a]-pl.c[0],V2[a+1]-pl.c[1],V2[a+2]-pl.c[2])/pl.rad;if(r>fReach&&r<3)fReach=r;}}}for(let t=0;t<nt3;t++){if(!vis[t]||G2[t]===g)continue;for(let e=0;e<3;e++){const i=3*T2[3*t+e];for(const pl of planes){const dd=(V2[i]-pl.c[0])*pl.N[0]+(V2[i+1]-pl.c[1])*pl.N[1]+(V2[i+2]-pl.c[2])*pl.N[2];if(dd>fH)fH=dd;}}}}
        /* g'nin parçaya girmeyen kırıntıları komşu gruba, parçaya giren başka renkli kırıntılar parça rengine */
        for(let t=0;t<nt3;t++){if(vis[t]){if(G2[t]!==g){G2[t]=g;C2[t]=G[g].col;}}else if(G2[t]===g)G2[t]=-1;}
        for(let pass=0;pass<20;pass++){let left=0;for(let t=0;t<nt3;t++){if(G2[t]!==-1)continue;const cn=new Map();for(let e=0;e<3;e++){const o=op3[3*t+e];if(o>=0&&G2[o]>=0&&G2[o]!==g)cn.set(G2[o],(cn.get(G2[o])||0)+1);}
          if(cn.size){const bg=[...cn.entries()].sort((a,b)=>b[1]-a[1])[0][0];G2[t]=bg;C2[t]=G[bg].col;}else left++;}if(!left)break;}
        for(let t=0;t<nt3;t++)if(G2[t]===-1){G2[t]=baseG;C2[t]=G[baseG].col;}
        return {V:V2,T:T2,C:C2,G:G2,fArea,fOwn,fLost,fH,fReach};};
      /* 3) soyma */
      for(const g of order){
        if(G[g].area<minA){stats.small++;continue;}
        let n,tris,bnd,loops,bad;const inG=t=>gOf[t]===g;
        const scan=()=>{n=T.length/3;const op2=adjacency(T,V.length/3);tris=[];for(let t=0;t<n;t++)if(inG(t))tris.push(t);
          bnd=[];for(const t of tris)for(let e=0;e<3;e++){const a=T[3*t+e],b=T[3*t+(e+1)%3],o=op2[3*t+e];if(o<0||!inG(o))bnd.push([a,b,o<0?-1:gOf[o]]);}
          const nxt=new Map();bnd.forEach((x,i)=>{let l=nxt.get(x[0]);if(!l)nxt.set(x[0],l=[]);l.push(i);});
          loops=[];bad=false;const used=new Uint8Array(bnd.length);for(let s=0;s<bnd.length;s++){if(used[s])continue;const L=[],side=[];let cur=s,guard=0;
            while(guard++<=bnd.length){used[cur]=1;L.push(bnd[cur][0]);side.push(bnd[cur][2]);const end=bnd[cur][1];if(end===bnd[s][0])break;const cs=(nxt.get(end)||[]).filter(i=>!used[i]);if(!cs.length){bad=true;break;}cur=cs[0];}loops.push({L,side});}};
        scan();if(!tris.length)continue;
        /* sınırı yoksa zaten ayrı, kapalı bir kabuk (ör. atkı kesilince kafa gövdeden ayrıldı): olduğu gibi parça olur */
        if(!bnd.length){const P0={V:[],T:[],C:[],colour:G[g].col,pins:[],holes:[]},vm=new Map(),pv0=i=>{let j=vm.get(i);if(j===undefined){j=P0.V.length/3;vm.set(i,j);P0.V.push(V[3*i],V[3*i+1],V[3*i+2]);}return j;};
          let cx=0,cy=0,cz=0,A=0;const keepT=[],keepC=[],keepG=[];for(let t=0;t<n;t++){if(inG(t)){P0.T.push(pv0(T[3*t]),pv0(T[3*t+1]),pv0(T[3*t+2]));P0.C.push(C[t]);const f=triInfo(V,T,t);A+=f.A;cx+=f.A*f.m[0];cy+=f.A*f.m[1];cz+=f.A*f.m[2];}else{keepT.push(T[3*t],T[3*t+1],T[3*t+2]);keepC.push(C[t]);keepG.push(gOf[t]);}}
          P0.centroid=[cx/A,cy/A,cz/A];P0.normal=[0,0,1];P0.mode="cut";T=keepT;C=keepC;gOf=keepG;const pid0=out.length;out.push(P0);pieceOf.set(g,pid0);if(opt.onPiece)await opt.onPiece({colour:G[g].col,mode:"cut"});
          conns.forEach(k=>{if(k.toGroup===g)k.toPiece=pid0;});continue;}
        /* Yerel düzlem kesimi (Meshmixer/PrusaSlicer "düzlemle kes" gibi): her sınır halkasına en uygun düzlem bulunur, model sadece o halkanın
           geçtiği "boyun" bölgesinde bu düzlemle kesilir. Kesim yüzü tam düz olur, renk sınırının tırtığı ve kavisli kapak sorunları ortadan kalkar.
           Olmazsa (halka çok kıvrık, kesim kapanmıyor) eski yönteme (halka kapağı) düşülür. */
        if(opt.planeCut!==false){let r=planeCuts(g,loops,bad);
          /* kesim düzlemi, renk sınırının dibindeki pürüzleri (örgü kabartması, boya taşması) parçaya katıyorsa düzlem o yükseklik kadar
             parçaya doğru kaydırılır: kenar temiz çıkar, düğmenin en dibindeki ince şerit gövdede kalır */
          /* düzlem renk sınırının dibinde yüzeye neredeyse teğetse kesim çizgisi sınırdan çok dışarı taşar (kesit halka yarıçapının %15'inden fazla) */
          if(r&&r.fReach>1.15&&r.fH>0.05){let best=r;for(const f of [1,1.6,2.4]){const r2=planeCuts(g,loops,bad,r.fH*f+0.05);if(r2&&r2.fReach<best.fReach&&r2.fLost<0.35*(r2.fOwn+r2.fLost))best=r2;if(best.fReach<=1.1)break;}r=best;}
          if(r){V=r.V;T=r.T;C=r.C;gOf=r.G;scan();stats.planar++;}}
        let cx=0,cy=0,cz=0,nx=0,ny=0,nz=0,A=0;/* bellek: üçgen başına nesne tutulmaz, gerektiğinde hesaplanır */const V_i=V,T_i=T,info={forEach(cb){for(let q=0;q<tris.length;q++)cb(triInfo(V_i,T_i,tris[q]),q);}},infoAt=q=>triInfo(V_i,T_i,tris[q]);info.forEach(f=>{A+=f.A;cx+=f.A*f.m[0];cy+=f.A*f.m[1];cz+=f.A*f.m[2];nx+=f.A*f.n[0];ny+=f.A*f.n[1];nz+=f.A*f.n[2];});
        const nL=Math.hypot(nx,ny,nz)||1,pid=out.length,P={V:[],T:[],C:[],colour:G[g].col,pins:[],holes:[],centroid:[cx/A,cy/A,cz/A],normal:[nx/nL,ny/nL,nz/nL]};
        const vmap=new Map(),pv=i=>{let j=vmap.get(i);if(j===undefined){j=P.V.length/3;vmap.set(i,j);P.V.push(V[3*i],V[3*i+1],V[3*i+2]);}return j;};
        const Vtry=V.slice(),caps=(!bad&&loops.length&&loops.length<=8)?loops.map(lp=>{const c=capLoop(Vtry,lp.L);if(!c)return null;const cnt=new Map();lp.side.forEach(s=>cnt.set(s,(cnt.get(s)||0)+1));c.nbg=[...cnt.entries()].sort((a,b)=>b[1]-a[1])[0][0];return c;}):null;
        const capsOk=caps&&!caps.some(x=>!x);
        let thick=0;if(capsOk)for(const t of tris)for(let e=0;e<3;e++){const i=3*T[3*t+e];let m=Infinity;for(const cp of caps)m=Math.min(m,Math.abs((V[i]-cp.c[0])*cp.N[0]+(V[i+1]-cp.c[1])*cp.N[1]+(V[i+2]-cp.c[2])*cp.N[2]));thick=Math.max(thick,m);}
        const allBase=bnd.every(x=>x[2]===baseG);
        if(capsOk&&thick>=Math.max(d,1)){stats.cut++;P.mode="cut";V=Vtry;
          const keepT=[],keepC=[],keepG=[];for(let t=0;t<n;t++){if(inG(t)){P.T.push(pv(T[3*t]),pv(T[3*t+1]),pv(T[3*t+2]));P.C.push(C[t]);}else{keepT.push(T[3*t],T[3*t+1],T[3*t+2]);keepC.push(C[t]);keepG.push(gOf[t]);}}
          for(const cp of caps){for(const [a,b,c] of cp.tris){P.T.push(pv(c),pv(b),pv(a));P.C.push(G[g].col);keepT.push(a,b,c);keepC.push(cp.nbg>=0?G[cp.nbg].col:G[baseG].col);keepG.push(cp.nbg>=0?cp.nbg:baseG);}
            conns.push({from:pid,toGroup:cp.nbg,c:cp.c,dir:cp.N.map(x=>-x),rin:cp.rin,thick});}
          T=keepT;C=keepC;gOf=keepG;out.push(P);pieceOf.set(g,pid);if(opt.onPiece)await opt.onPiece({colour:G[g].col,mode:"cut"});
        }else if(allBase&&(()=>{/* çok ince/küçük bölge (ağız çizgisi, kirpik) kakılamaz: gövdede boya olarak kalır */
            if(A<12)return false;const bv=[...new Set(bnd.map(x=>x[0]))],bs=Math.max(1,Math.floor(bv.length/300)),bp=bv.filter((_,i)=>i%bs===0);let w=0;const ts=Math.max(1,Math.floor(tris.length/400));
            for(let q=0;q<tris.length;q+=ts){const m=infoAt(q).m;let dm=Infinity;for(const i of bp)dm=Math.min(dm,Math.hypot(m[0]-V[3*i],m[1]-V[3*i+1],m[2]-V[3*i+2]));w=Math.max(w,dm);}return w>=1.2;})()){stats.inlay++;P.mode="inlay";
          const RN=new Map();tris.forEach((t,q)=>{const f=infoAt(q);for(let e=0;e<3;e++){const i=T[3*t+e];let r=RN.get(i);if(!r)RN.set(i,r=[0,0,0]);r[0]+=f.n[0]*f.A;r[1]+=f.n[1]*f.A;r[2]+=f.n[2]*f.A;}});
          RN.forEach(r=>{const L=Math.hypot(...r)||1;r[0]/=L;r[1]/=L;r[2]/=L;});
          const off=i=>{const r=RN.get(i);return [V[3*i]-r[0]*d,V[3*i+1]-r[1]*d,V[3*i+2]-r[2]*d];},omap=new Map(),bomap=new Map();
          const po=i=>{let j=omap.get(i);if(j===undefined){j=P.V.length/3;omap.set(i,j);P.V.push(...off(i));}return j;};
          const keepT=[],keepC=[],keepG=[],bo=i=>{let j=bomap.get(i);if(j===undefined){j=V.length/3;bomap.set(i,j);V.push(...off(i));}return j;};
          for(let t=0;t<n;t++){if(!inG(t)){keepT.push(T[3*t],T[3*t+1],T[3*t+2]);keepC.push(C[t]);keepG.push(gOf[t]);}}
          for(const t of tris){const a=T[3*t],b=T[3*t+1],c=T[3*t+2];P.T.push(pv(a),pv(b),pv(c),po(a),po(c),po(b));P.C.push(C[t],G[g].col);keepT.push(bo(a),bo(b),bo(c));keepC.push(G[baseG].col);keepG.push(baseG);}
          for(const [a,b] of bnd){P.T.push(pv(b),pv(a),po(a),pv(b),po(a),po(b));P.C.push(G[g].col,G[g].col);keepT.push(bo(a),a,b,bo(b),bo(a),b);keepC.push(G[baseG].col,G[baseG].col);keepG.push(baseG,baseG);}
          const bv=[...new Set(bnd.map(x=>x[0]))],bs=Math.max(1,Math.floor(bv.length/400)),bpts=bv.filter((_,i)=>i%bs===0).map(i=>[V[3*i],V[3*i+1],V[3*i+2]]);
          let best=null;const ts=Math.max(1,Math.floor(tris.length/800));for(let q=0;q<tris.length;q+=ts){const f=infoAt(q);let dm=Infinity;for(const p of bpts)dm=Math.min(dm,Math.hypot(f.m[0]-p[0],f.m[1]-p[1],f.m[2]-p[2]));if(!best||dm>best.dm)best={m:f.m,n:f.n,dm};}
          if(best)conns.push({from:pid,toGroup:baseG,c:best.m.map((x,k)=>x-best.n[k]*d),dir:best.n.map(x=>-x),rin:best.dm,thick:d});
          T=keepT;C=keepC;gOf=keepG;out.push(P);pieceOf.set(g,pid);if(opt.onPiece)await opt.onPiece({colour:G[g].col,mode:"inlay"});
        }else stats.left++;
      }
      out[0]={V,T,C,colour:G[baseG].col,pins:[],holes:[]};
      if(opt.pinDia>0&&opt.pinLen>0)for(const k of conns){const to=pieceOf.get(k.toGroup);if(to===undefined)continue;const dia=Math.min(opt.pinDia,2*(k.rin-0.8));if(dia<1.6)continue;
        const n=k.dir,P=k.c,up=Math.min(2,Math.max(0.5,k.thick*0.5)),cl=opt.clearance||0.2,len=opt.pinLen;
        const L=++linkSeq;
        /* pinOnBody: pim karşı tarafa (gövdeye) dikilir, delik parçaya açılır; böylece parça kesim yüzüyle tablaya yatabilir */
        if(opt.pinOnBody&&k.thick>=len+2){const m=n.map(x=>-x);
          out[to].pins.push(Object.assign(cylMesh([P[0]-m[0]*up,P[1]-m[1]*up,P[2]-m[2]*up],[P[0]+m[0]*len,P[1]+m[1]*len,P[2]+m[2]*len],dia/2),{link:L}));
          out[k.from].holes.push(Object.assign(cylMesh([P[0]-m[0]*0.05,P[1]-m[1]*0.05,P[2]-m[2]*0.05],[P[0]+m[0]*(len+0.3),P[1]+m[1]*(len+0.3),P[2]+m[2]*(len+0.3)],dia/2+cl),{link:L}));continue;}
        out[k.from].pins.push(Object.assign(cylMesh([P[0]-n[0]*up,P[1]-n[1]*up,P[2]-n[2]*up],[P[0]+n[0]*len,P[1]+n[1]*len,P[2]+n[2]*len],dia/2),{link:L}));
        out[to].holes.push(Object.assign(cylMesh([P[0]-n[0]*0.05,P[1]-n[1]*0.05,P[2]-n[2]*0.05],[P[0]+n[0]*(len+0.3),P[1]+n[1]*(len+0.3),P[2]+n[2]*(len+0.3)],dia/2+cl),{link:L}));}
      /* bellek: gövde kullanılmayan köşelerinden arındırılır, bu katın büyük dizileri bırakılır (alt kat bölünürken üst kat bellekte kalmasın) */
      {const P0=out[0],map=new Int32Array(P0.V.length/3).fill(-1),NV=[],NT=new Array(P0.T.length);
        for(let i=0;i<P0.T.length;i++){const v=P0.T[i];if(map[v]<0){map[v]=NV.length/3;NV.push(P0.V[3*v],P0.V[3*v+1],P0.V[3*v+2]);}NT[i]=map[v];}P0.V=NV;P0.T=NT;}
      V=T=C=gOf=null;M=null;
      /* her parça kendi içinde yeniden bölünür (adalar) */
      if(depthLeft>0){const res=[];for(let pi=0;pi<out.length;pi++){const p=out[pi];out[pi]=null;if(new Set(p.C).size<2){res.push([p]);continue;}
        const sub=await level({V:p.V,T:p.T,C:p.C.slice()},p.colour,depthLeft-1);sub[0].pins.push(...p.pins);sub[0].holes.push(...p.holes);sub[0].centroid=p.centroid;sub[0].normal=p.normal;sub[0].mode=p.mode;res.push(sub);}return res.flat();}
      return out;
    }
    /* renk sınırını içeri çek (opt.shrink mm): boyası biraz taşmış küçük bölgeler, daha büyük komşusuyla olan sınırından bu kadar
       içeri doğru daraltılır (sınırdan yüzey boyunca ölçülen mesafe). Taşan boya kırpılır, kesim temiz yüzeyden geçer. */
    if(opt.shrink>0){const X=opt.shrink,nv=V0.length/3,op=adjacency(T0,nv),reg=new Int32Array(nt0).fill(-1),RA=[];
      for(let s=0;s<nt0;s++){if(reg[s]>=0)continue;const id=RA.length,q=[s];reg[s]=id;let A=0;for(let k=0;k<q.length;k++){const t=q[k];A+=triInfo(V0,T0,t).A;for(let e=0;e<3;e++){const o=op[3*t+e];if(o>=0&&reg[o]<0&&col[o]===col[s]){reg[o]=id;q.push(o);}}}RA.push(A);}
      const vs=new Int32Array(nv+1);for(let i=0;i<T0.length;i++)vs[T0[i]+1]++;for(let i=0;i<nv;i++)vs[i+1]+=vs[i];const vt=new Int32Array(T0.length),fill=vs.slice();for(let i=0;i<T0.length;i++)vt[fill[T0[i]]++]=i/3|0;
      const dist=new Float64Array(nv).fill(Infinity),lab=new Int32Array(nv).fill(-1),to=new Int32Array(nv).fill(0),H=[];
      const push=(d,v)=>{H.push([d,v]);let i=H.length-1;while(i>0){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}};
      const pop=()=>{const top=H[0],last=H.pop();if(H.length){H[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<H.length&&H[l][0]<H[m][0])m=l;if(r<H.length&&H[r][0]<H[m][0])m=r;if(m===i)break;[H[m],H[i]]=[H[i],H[m]];i=m;}}return top;};
      for(let t=0;t<nt0;t++)for(let e=0;e<3;e++){const o=op[3*t+e];if(o<0||reg[o]===reg[t]||RA[reg[t]]>=RA[reg[o]])continue;
        for(const v of [T0[3*t+e],T0[3*t+(e+1)%3]])if(dist[v]>0){dist[v]=0;lab[v]=reg[t];to[v]=col[o];push(0,v);}}
      while(H.length){const [d,v]=pop();if(d>dist[v])continue;for(let k=vs[v];k<vs[v+1];k++){const t=vt[k];if(reg[t]!==lab[v])continue;for(let e=0;e<3;e++){const u=T0[3*t+e];if(u===v)continue;
          const nd=d+Math.hypot(V0[3*u]-V0[3*v],V0[3*u+1]-V0[3*v+1],V0[3*u+2]-V0[3*v+2]);if(nd<X&&nd<dist[u]){dist[u]=nd;lab[u]=lab[v];to[u]=to[v];push(nd,u);}}}}
      let n=0;for(let t=0;t<nt0;t++){const a=T0[3*t],b=T0[3*t+1],c=T0[3*t+2];if(lab[a]===reg[t]&&lab[b]===reg[t]&&lab[c]===reg[t]){col[t]=to[a];n++;}}stats.shrunk=n;}
    const parts=await level({V:V0,T:T0,C:col},null,3);
    /* aynı üç köşeyi ters yönde paylaşan üçgen çiftleri (kapak ile şerit bölgenin üst üste gelen yüzleri) birbirini götürür */
    const cancel=p=>{const m=new Map(),T=p.T,C=p.C,keep=new Uint8Array(T.length/3).fill(1);
      /* aynı köşe üçlüsü: önce köşe toplamıyla kaba eşleştir, sonra tam karşılaştır */
      const same=(t,q)=>{const A=[T[3*t],T[3*t+1],T[3*t+2]].sort((x,y)=>x-y),B=[T[3*q],T[3*q+1],T[3*q+2]].sort((x,y)=>x-y);return A[0]===B[0]&&A[1]===B[1]&&A[2]===B[2];};
      const ori=t=>{const a=T[3*t],b=T[3*t+1],c=T[3*t+2];return ((a<b?1:0)+(b<c?1:0)+(c<a?1:0))===2?1:0;};
      for(let t=0;t<T.length/3;t++){const k=T[3*t]+T[3*t+1]+T[3*t+2]+Math.imul(T[3*t],T[3*t+1])%1000003+Math.imul(T[3*t+1],T[3*t+2])%1000003+Math.imul(T[3*t+2],T[3*t])%1000003;let l=m.get(k);
        if(l){const o=ori(t),j=l.findIndex(q=>keep[q]&&ori(q)!==o&&same(t,q));if(j>=0){keep[l[j]]=0;keep[t]=0;l.splice(j,1);continue;}l.push(t);}else m.set(k,[t]);}
      const NT=[],NC=[];for(let t=0;t<T.length/3;t++)if(keep[t]){NT.push(T[3*t],T[3*t+1],T[3*t+2]);NC.push(C[t]);}p.T=NT;p.C=NC;};
    parts.forEach(cancel);
    /* her parçanın sadece kullandığı köşeleri tut */
    const pack=p=>{const map=new Map(),V=[],T=[];for(const i of p.T){let j=map.get(i);if(j===undefined){j=V.length/3;map.set(i,j);V.push(p.V[3*i],p.V[3*i+1],p.V[3*i+2]);}T.push(j);}return {verts:Float64Array.from(V),tris:Uint32Array.from(T)};};
    const pieces=parts.map((p,i)=>({col:p.colour,mode:p.mode||"body",...pack(p),cols:Int32Array.from(p.C),pins:p.pins,holes:p.holes,centroid:p.centroid||[0,0,0],normal:p.normal||[0,0,1],uid:"p"+i}));
    /* kilit çözme: birbirini hapseden parçalar (kafa, şapka ile atkının arasında) birleştirilip renk dikişine oturan düz kesimlerle yeniden bölünür */
    if(opt.unlock!==false){const st=await Unlock.unlock(pieces,{pinDia:opt.pinDia,pinLen:opt.pinLen,clearance:opt.clearance,yieldFn:opt.yieldFn||(()=>new Promise(r=>setTimeout(r,0))),
        onCut:async out=>{for(const o of out){const V=o.verts,T=o.tris;let A=0,c=[0,0,0];for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],d=3*T[t+2],m=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[d]-V[a],V[d+1]-V[a+1],V[d+2]-V[a+2]]))/2;A+=m;for(let k=0;k<3;k++)c[k]+=m*(V[a+k]+V[b+k]+V[d+k])/3;}
          o.centroid=c.map(x=>x/(A||1));o.normal=[0,0,1];if(opt.onPiece)await opt.onPiece({colour:o.col,mode:"cut"});}}});
      stats.unlocked=st.merged;stats.recuts=st.cuts;}
    /* tek renkli yazıcı için her parça tek renk olmalı: düz kesimin renk sınırına denk gelmediği yerde kalan başka renkli bölge
       (atkının kafada kalan ince kenarı gibi) o parçadan ayrıca soyulur (dolu kesim ya da kakma) */
    for(let i=0;i<pieces.length;i++){const p=pieces[i];if(!p.cols)continue;let other=0;
      for(let t=0;t<p.cols.length;t++)if(p.cols[t]!==p.col){const V=p.verts,T=p.tris,a=3*T[3*t],b=3*T[3*t+1],c=3*T[3*t+2];other+=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]))/2;}
      if(other<60)continue;
      const mA=minA;minA=Math.max(minA,60);const sub=await level({V:Array.from(p.verts),T:Array.from(p.tris),C:Array.from(p.cols)},p.col,1);minA=mA;if(sub.length<2)continue;sub.forEach(cancel);
      /* soyulan parça ince bir kabuksa (kalınlık ~1 mm altı) basılamaz: soyma yapılmaz, o alan aşağıda parçanın rengine katılır */
      if(sub.slice(1).some(s=>{const m=pack(s),V=m.verts,T=m.tris;let v=0,A=0;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];v+=V[a]*(V[b+1]*V[c+2]-V[b+2]*V[c+1])-V[a+1]*(V[b]*V[c+2]-V[b+2]*V[c])+V[a+2]*(V[b]*V[c+1]-V[b+1]*V[c]);A+=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]))/2;}return 3*(v/6)/(A||1)<1.2;}))continue;
      const s0=sub[0];pieces[i]={...p,...pack(s0),cols:Int32Array.from(s0.C),pins:[...p.pins,...s0.pins],holes:[...p.holes,...s0.holes]};
      for(const s of sub.slice(1))pieces.push({col:s.colour,mode:s.mode||"cut",...pack(s),cols:Int32Array.from(s.C),pins:s.pins,holes:s.holes,centroid:s.centroid||[0,0,0],normal:s.normal||[0,0,1],uid:"s"+i+"_"+pieces.length});}
    /* yine de kalan çok küçük/ince başka renkli alanlar (ağız çizgisi, kırıntılar) basılamaz: parçanın kendi rengine katılır */
    let leftArea=0;for(const p of pieces){if(!p.cols)continue;for(let t=0;t<p.cols.length;t++)if(p.cols[t]!==p.col){p.cols[t]=p.col;leftArea++;}}
    stats.recoloured=leftArea;
    /* içi dışına dönük çıkan (hacmi eksi) kapalı parça: üçgen yönleri çevrilir, dilimleyici onu boşluk sanmasın */
    for(const p of pieces){const V=p.verts,T=p.tris;let v=0;for(let t=0;t<T.length;t+=3){const A=3*T[t],B=3*T[t+1],D=3*T[t+2];v+=V[A]*(V[B+1]*V[D+2]-V[B+2]*V[D+1])-V[A+1]*(V[B]*V[D+2]-V[B+2]*V[D])+V[A+2]*(V[B]*V[D+1]-V[B+1]*V[D]);}
      if(v<0){const T2=Uint32Array.from(T);for(let t=0;t<T2.length;t+=3){const s=T2[t+1];T2[t+1]=T2[t+2];T2[t+2]=s;}p.tris=T2;}}
    /* parça payı: renk parçaları her yönden biraz küçültülür, gövdeye/birbirine zorlamadan oturur (gövde aynı kalır) */
    /* küçültmeden önceki hâl (kesimi sonradan kaydırmak için: komşusuyla ortak kesim yüzü birebir aynı kalmalı) */
    pieces.forEach(p=>{p.raw={verts:p.verts,tris:p.tris};});
    /* ince parçada (kaş, göz çizgisi) payın tamamı uygulanırsa iki yüzü birbirinin içinden geçer: kalınlığın altıda birine indirilir */
    if(opt.fitGap>0)for(let q=1;q<pieces.length;q++){const p=pieces[q],V=p.verts,T=p.tris;let v=0,A=0;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];v+=V[a]*(V[b+1]*V[c+2]-V[b+2]*V[c+1])-V[a+1]*(V[b]*V[c+2]-V[b+2]*V[c])+V[a+2]*(V[b]*V[c+1]-V[b+1]*V[c]);A+=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]))/2;}
      const thick=1.5*Math.abs(v/6)/(A||1),g=Math.min(opt.fitGap,thick/6);if(g>0.005)p.verts=shrinkMesh(p.verts,p.tris,g);}
    const body=pieces.shift();
    return {planar:stats.planar,base:body.col,body:{verts:body.verts,tris:body.tris,raw:body.raw,cols:body.cols,paint:null,pins:body.pins,holes:body.holes},pieces,small:stats.small,cut:stats.cut,inlay:stats.inlay,left:stats.left,unlocked:stats.unlocked||0,recuts:stats.recuts||0};
  }
  let linkSeq=0;
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
/* Kilitlenme çözücü (geliştirme kopyası; sonra core'a taşınır).
   Parçalar: [{verts:Float64Array, tris:Uint32Array, ...}] — parça 0 gövde. */
  /* ---- Kilit çözücü (renge göre bölmenin son adımı) ---- */
  const Unlock=(()=>{
const DEP={weld:(...a)=>weld(...a),insideTester:(...a)=>insideTester(...a),cylMesh:(...a)=>cylMesh(...a),linkId:()=>++linkSeq};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const perp=n=>{const a=Math.abs(n[0])<0.9?[1,0,0]:[0,1,0],c=cross(n,a),l=Math.hypot(...c);return c.map(x=>x/l);};
/* d yönüne dik düzlemde üçgen ızgarası: yön boyunca ışın testleri için */
function rayGrid(V,T,d,keep){
  const u=perp(d),v=cross(d,u),nt=T.length/3;
  const PU=new Float64Array(V.length/3),PV=new Float64Array(V.length/3),PD=new Float64Array(V.length/3);
  for(let i=0;i<V.length/3;i++){const x=V[3*i],y=V[3*i+1],z=V[3*i+2];PU[i]=x*u[0]+y*u[1]+z*u[2];PV[i]=x*v[0]+y*v[1]+z*v[2];PD[i]=x*d[0]+y*d[1]+z*d[2];}
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;for(let i=0;i<PU.length;i++){if(PU[i]<u0)u0=PU[i];if(PU[i]>u1)u1=PU[i];if(PV[i]<v0)v0=PV[i];if(PV[i]>v1)v1=PV[i];}
  const cs=Math.max((u1-u0),(v1-v0))/Math.max(16,Math.min(400,Math.sqrt(nt/6)))||1,NU=Math.ceil((u1-u0)/cs)+1,NV=Math.ceil((v1-v0)/cs)+1;
  const cnt=new Int32Array(NU*NV+1);
  const each=(t,f)=>{const a=T[3*t],b=T[3*t+1],c=T[3*t+2];
    const iu0=Math.floor((Math.min(PU[a],PU[b],PU[c])-u0)/cs),iu1=Math.floor((Math.max(PU[a],PU[b],PU[c])-u0)/cs),iv0=Math.floor((Math.min(PV[a],PV[b],PV[c])-v0)/cs),iv1=Math.floor((Math.max(PV[a],PV[b],PV[c])-v0)/cs);
    for(let i=iu0;i<=iu1;i++)for(let j=iv0;j<=iv1;j++)f(i*NV+j);};
  for(let t=0;t<nt;t++)if(!keep||keep[t])each(t,k=>cnt[k+1]++);
  for(let k=0;k<NU*NV;k++)cnt[k+1]+=cnt[k];
  const fill=cnt.slice(),list=new Int32Array(cnt[NU*NV]);
  for(let t=0;t<nt;t++)if(!keep||keep[t])each(t,k=>{list[fill[k]++]=t;});
  /* p noktasından d yönünde (s=+1) ya da -d yönünde (s=-1) giden ışın, en az tmin mesafede bir üçgene çarpar mı */
  const hit=(p,s,tmin)=>{const pu=p[0]*u[0]+p[1]*u[1]+p[2]*u[2],pv=p[0]*v[0]+p[1]*v[1]+p[2]*v[2],pd=p[0]*d[0]+p[1]*d[1]+p[2]*d[2];
    const i=Math.floor((pu-u0)/cs),j=Math.floor((pv-v0)/cs);if(i<0||j<0||i>=NU||j>=NV)return false;const k=i*NV+j;
    for(let q=cnt[k];q<cnt[k+1];q++){const t=list[q],a=T[3*t],b=T[3*t+1],c=T[3*t+2];
      const ax=PU[a]-pu,ay=PV[a]-pv,bx=PU[b]-pu,by=PV[b]-pv,cx=PU[c]-pu,cy=PV[c]-pv;
      const w0=bx*cy-by*cx,w1=cx*ay-cy*ax,w2=ax*by-ay*bx,W=w0+w1+w2;if(Math.abs(W)<1e-12)continue;
      if(W>0?(w0<0||w1<0||w2<0):(w0>0||w1>0||w2>0))continue;
      const dd=(w0*PD[a]+w1*PD[b]+w2*PD[c])/W-pd;if(s*dd>tmin)return true;}
    return false;};
  const hits=(p,s,tmin,out)=>{const pu=p[0]*u[0]+p[1]*u[1]+p[2]*u[2],pv=p[0]*v[0]+p[1]*v[1]+p[2]*v[2],pd=p[0]*d[0]+p[1]*d[1]+p[2]*d[2];
    const i=Math.floor((pu-u0)/cs),j=Math.floor((pv-v0)/cs);if(i<0||j<0||i>=NU||j>=NV)return out;const k=i*NV+j;
    for(let q=cnt[k];q<cnt[k+1];q++){const t=list[q],a=T[3*t],b=T[3*t+1],c=T[3*t+2];
      const ax=PU[a]-pu,ay=PV[a]-pv,bx=PU[b]-pu,by=PV[b]-pv,cx=PU[c]-pu,cy=PV[c]-pv;
      const w0=bx*cy-by*cx,w1=cx*ay-cy*ax,w2=ax*by-ay*bx,W=w0+w1+w2;if(Math.abs(W)<1e-12)continue;
      if(W>0?(w0<0||w1<0||w2<0):(w0>0||w1>0||w2>0))continue;
      const dd=(w0*PD[a]+w1*PD[b]+w2*PD[c])/W-pd;if(s*dd>tmin)out.push(t,s*dd);}
    return out;};
  return {hit,hits,d};
}
/* B, A'dan d yönünde (s) çekilebilir mi: B'nin örnek noktalarından çıkan ışınların ≤%1'i A'ya çarpıyorsa evet */
function freeAlong(G,samples,s,tol){let h=0;const lim=Math.max(2,samples.length*0.01);for(const p of samples)if(G.hit(p,s,tol)&&++h>lim)return false;return true;}
function samplesOf(V,max){const n=V.length/3,st=Math.max(1,Math.floor(n/max)),o=[];for(let i=0;i<n;i+=st)o.push([V[3*i],V[3*i+1],V[3*i+2]]);return o;}
const DIRS=[[1,0,0],[0,1,0],[0,0,1]];
/* B'nin A'dan ayrılabildiği yönler (±x ±y ±z ve ekstra yönler) */
function freeDirs(A,B,extra,keep,tol=0.25){const S=samplesOf(B.verts,3000),out=[];
  for(const d of [...DIRS,...(extra||[])]){const G=rayGrid(A.verts,A.tris,d,keep);for(const s of [1,-1])if(freeAlong(G,S,s,tol))out.push(d.map(x=>x*s));}
  return out;}
/* değen parça çiftleri: ortak köşe konumu sayısı */
function contacts(P){let n=0;P.forEach(p=>n+=p.verts.length);const pos=new Float32Array(n),own=new Int32Array(n/3);let k=0,q=0;
  P.forEach((p,j)=>{for(let i=0;i<p.verts.length;i++)pos[k++]=Math.round(p.verts[i]*2e3)/2e3;for(let i=0;i<p.verts.length/3;i++)own[q++]=j;});
  const w=DEP.weld(pos),first=new Int32Array(w.verts.length/3).fill(-1),pair=new Map(),np=P.length;
  for(let i=0;i<own.length;i++){const id=w.tris[i],o=first[id];if(o<0){first[id]=own[i];continue;}if(o===own[i]||o===-2)continue;const a=Math.min(o,own[i]),b=Math.max(o,own[i]),key=a*np+b;pair.set(key,(pair.get(key)||0)+1);}
  return [...pair.entries()].filter(e=>e[1]>=3).map(([key,n])=>({a:Math.floor(key/np),b:key%np,n}));}

/* Çokgen (delikli) üçgenleme — earcut algoritması (Mapbox; dış halka + köprülenen delikler, kulak kesme, kendini kesen halkalarda
   yerel onarım ve bölerek devam). Nokta araması ızgarada. P: [[x,y]...], rings: [[indeks...]] (ilk dış, gerisi delik).
   Döner: [[i,j,k]...] — hepsi saat yönü tersine (2B), yani normal +n. */
function triPoly(P,rings){
  const out=[];let grid=null,gx0=0,gy0=0,gcs=1,GN=1;
  const node=(i)=>{const q={i,x:P[i][0],y:P[i][1],prev:null,next:null,steiner:false,removed:false};if(grid)gadd(q);return q;};
  const gkey=(x,y)=>Math.min(GN-1,Math.max(0,Math.floor((x-gx0)/gcs)))*GN+Math.min(GN-1,Math.max(0,Math.floor((y-gy0)/gcs)));
  const gadd=q=>{const k=gkey(q.x,q.y);let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(q);};
  const insert=(i,last)=>{const p=node(i);if(!last){p.prev=p;p.next=p;}else{p.next=last.next;p.prev=last;last.next.prev=p;last.next=p;}return p;};
  const emit=(a,b,c)=>{if(a.i!==b.i&&b.i!==c.i&&a.i!==c.i)out.push([a.i,b.i,c.i]);};
  const removeNode=p=>{p.next.prev=p.prev;p.prev.next=p.next;p.removed=true;};
  const equals=(a,b)=>a.x===b.x&&a.y===b.y;
  const area=(p,q,r)=>(q.y-p.y)*(r.x-q.x)-(q.x-p.x)*(r.y-q.y);
  const sarea=r=>{let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++){s+=(P[r[j]][0]-P[r[i]][0])*(P[r[i]][1]+P[r[j]][1]);}return s;};
  const linked=(r,ccw)=>{let last=null;if(ccw===(sarea(r)>0))for(let k=0;k<r.length;k++)last=insert(r[k],last);else for(let k=r.length-1;k>=0;k--)last=insert(r[k],last);
    if(last&&equals(last,last.next)){removeNode(last);last=last.next;}return last;};
  const filterPoints=(start,end)=>{if(!start)return start;if(!end)end=start;let p=start,again;
    do{again=false;if(!p.steiner&&(equals(p,p.next)||area(p.prev,p,p.next)===0)){emit(p.prev,p,p.next);removeNode(p);p=end=p.prev;if(p===p.next)break;again=true;}else p=p.next;}while(again||p!==end);return end;};
  const pit=(ax,ay,bx,by,cx,cy,px,py)=>(cx-px)*(ay-py)>=(ax-px)*(cy-py)&&(ax-px)*(by-py)>=(bx-px)*(ay-py)&&(bx-px)*(cy-py)>=(cx-px)*(by-py);
  const isEar=ear=>{const a=ear.prev,b=ear,c=ear.next;if(area(a,b,c)>=0)return false;
    const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x),y0=Math.min(a.y,b.y,c.y),y1=Math.max(a.y,b.y,c.y);
    if(!grid){let p=c.next;while(p!==a){if(p.x>=x0&&p.x<=x1&&p.y>=y0&&p.y<=y1&&!(p.x===a.x&&p.y===a.y)&&pit(a.x,a.y,b.x,b.y,c.x,c.y,p.x,p.y)&&area(p.prev,p,p.next)>=0)return false;p=p.next;}return true;}
    const i0=Math.max(0,Math.floor((x0-gx0)/gcs)),i1=Math.min(GN-1,Math.floor((x1-gx0)/gcs)),j0=Math.max(0,Math.floor((y0-gy0)/gcs)),j1=Math.min(GN-1,Math.floor((y1-gy0)/gcs));
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const l=grid.get(i*GN+j);if(!l)continue;
      for(const p of l){if(p.removed||p===a||p===b||p===c)continue;if(p.x<x0||p.x>x1||p.y<y0||p.y>y1)continue;if(equals(p,a)||equals(p,b)||equals(p,c))continue;
        if(pit(a.x,a.y,b.x,b.y,c.x,c.y,p.x,p.y)&&area(p.prev,p,p.next)>=0)return false;}}
    return true;};
  const sign=v=>v>0?1:v<0?-1:0,onSeg=(p,q,r)=>q.x<=Math.max(p.x,r.x)&&q.x>=Math.min(p.x,r.x)&&q.y<=Math.max(p.y,r.y)&&q.y>=Math.min(p.y,r.y);
  const intersects=(p1,q1,p2,q2)=>{const o1=sign(area(p1,q1,p2)),o2=sign(area(p1,q1,q2)),o3=sign(area(p2,q2,p1)),o4=sign(area(p2,q2,q1));
    if(o1!==o2&&o3!==o4)return true;if(o1===0&&onSeg(p1,p2,q1))return true;if(o2===0&&onSeg(p1,q2,q1))return true;if(o3===0&&onSeg(p2,p1,q2))return true;if(o4===0&&onSeg(p2,q1,q2))return true;return false;};
  const locallyInside=(a,b)=>area(a.prev,a,a.next)<0?area(a,b,a.next)>=0&&area(a,a.prev,b)>=0:area(a,b,a.prev)<0||area(a,a.next,b)<0;
  const middleInside=(a,b)=>{let p=a,ins=false;const px=(a.x+b.x)/2,py=(a.y+b.y)/2;do{if(((p.y>py)!==(p.next.y>py))&&p.next.y!==p.y&&(px<(p.next.x-p.x)*(py-p.y)/(p.next.y-p.y)+p.x))ins=!ins;p=p.next;}while(p!==a);return ins;};
  const intersectsPolygon=(a,b)=>{let p=a;do{if(p.i!==a.i&&p.next.i!==a.i&&p.i!==b.i&&p.next.i!==b.i&&intersects(p,p.next,a,b))return true;p=p.next;}while(p!==a);return false;};
  const isValidDiagonal=(a,b)=>a.next.i!==b.i&&a.prev.i!==b.i&&!intersectsPolygon(a,b)&&(locallyInside(a,b)&&locallyInside(b,a)&&middleInside(a,b)&&(area(a.prev,a,b.prev)||area(a,b.prev,b))||equals(a,b)&&area(a.prev,a,a.next)>0&&area(b.prev,b,b.next)>0);
  const splitPolygon=(a,b)=>{const a2=node(a.i),b2=node(b.i),an=a.next,bp=b.prev;a.next=b;b.prev=a;a2.next=an;an.prev=a2;b2.next=a2;a2.prev=b2;bp.next=b2;b2.prev=bp;return b2;};
  const cure=start=>{let p=start;do{const a=p.prev,b=p.next.next;if(!equals(a,b)&&intersects(a,p,p.next,b)&&locallyInside(a,b)&&locallyInside(b,a)){emit(a,p,p.next);emit(a,p.next,b);removeNode(p.next);removeNode(p);p=start=b;}p=p.next;}while(p!==start);return filterPoints(p);};
  let budget=4e7; /* aşırı karışık kesitte sonsuza kaçmasın */
  const splitEarcut=start=>{let a=start;do{let b=a.next.next;while(b!==a.prev){if(--budget<0)return;if(a.i!==b.i&&isValidDiagonal(a,b)){let c=splitPolygon(a,b);a=filterPoints(a,a.next);c=filterPoints(c,c.next);linkedEar(a,0);linkedEar(c,0);return;}b=b.next;}a=a.next;}while(a!==start);};
  const linkedEar=(ear,pass)=>{if(!ear)return;let stop=ear;
    while(ear.prev!==ear.next){if(--budget<0)return;const prev=ear.prev,next=ear.next;
      if(isEar(ear)){out.push([prev.i,ear.i,next.i]);removeNode(ear);ear=next.next;stop=next.next;continue;}
      ear=next;if(ear===stop){if(!pass)linkedEar(filterPoints(ear),1);else if(pass===1){ear=cure(filterPoints(ear));linkedEar(ear,2);}else if(pass===2)splitEarcut(ear);break;}}};
  /* delikler: en soldaki noktasından sola doğru dış halkaya köprü */
  const findBridge=(hole,outer)=>{let p=outer;const hx=hole.x,hy=hole.y;let qx=-Infinity,m=null;
    do{if(hy<=p.y&&hy>=p.next.y&&p.next.y!==p.y){const x=p.x+(hy-p.y)*(p.next.x-p.x)/(p.next.y-p.y);if(x<=hx&&x>qx){qx=x;m=p.x<p.next.x?p:p.next;if(x===hx)return m;}}p=p.next;}while(p!==outer);
    if(!m)return null;const stop=m,mx=m.x,my=m.y;let tanMin=Infinity;p=m;
    do{if(hx>=p.x&&p.x>=mx&&hx!==p.x&&pit(hy<my?hx:qx,hy,mx,my,hy<my?qx:hx,hy,p.x,p.y)){const tan=Math.abs(hy-p.y)/(hx-p.x);
        if(locallyInside(p,hole)&&(tan<tanMin||(tan===tanMin&&(p.x>m.x||(p.x===m.x&&area(m.prev,m,p.prev)<0&&area(p.next,m,m.next)<0))))){m=p;tanMin=tan;}}p=p.next;}while(p!==stop);
    return m;};
  let outer=linked(rings[0],true);if(!outer||outer.next===outer.prev)return out;
  const queue=[];for(let k=1;k<rings.length;k++){const l=linked(rings[k],false);if(!l)continue;if(l===l.next)l.steiner=true;let p=l,lm=l;do{if(p.x<lm.x||(p.x===lm.x&&p.y<lm.y))lm=p;p=p.next;}while(p!==l);queue.push(lm);}
  queue.sort((a,b)=>a.x-b.x);
  for(const h of queue){const br=findBridge(h,outer);if(!br)continue;const rev=splitPolygon(br,h);filterPoints(rev,rev.next);outer=filterPoints(br,br.next);}
  /* ızgara */
  {const all=[];let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,p=outer;do{all.push(p);x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);p=p.next;}while(p!==outer);
    if(all.length>64){GN=Math.max(1,Math.min(512,Math.round(Math.sqrt(all.length/2))));gx0=x0;gy0=y0;gcs=Math.max(x1-x0,y1-y0)/GN||1;grid=new Map();all.forEach(gadd);}}
  linkedEar(outer,0);
  return out;
}
/* Kapalı ağı düzlemle iki kapalı parçaya böl (Meshmixer/PrusaSlicer "Cut" gibi): kesit kapağı delikleriyle üçgenlenir.
   n·x > o taraf: pos. Döner {pos,neg,polys:[{rings2D, area}]}. */
function planeSplit(V,T,n,o,cols){
  const nv=V.length/3,D=new Float64Array(nv);for(let i=0;i<nv;i++){let d=V[3*i]*n[0]+V[3*i+1]*n[1]+V[3*i+2]*n[2]-o;if(Math.abs(d)<1e-9)d=1e-9;D[i]=d;}
  const NV=Array.from(V),pos=[],neg=[],seg=[],ev=new Map(),pc=[],nc=[];
  const mid=(a,b)=>{const k=a<b?a*nv+b:b*nv+a;let j=ev.get(k);if(j===undefined){const f=D[a]/(D[a]-D[b]);j=NV.length/3;NV.push(V[3*a]+(V[3*b]-V[3*a])*f,V[3*a+1]+(V[3*b+1]-V[3*a+1])*f,V[3*a+2]+(V[3*b+2]-V[3*a+2])*f);ev.set(k,j);}return j;};
  for(let t=0;t<T.length;t+=3){let p=T[t],q=T[t+1],r=T[t+2];const sp=D[p]>0,sq=D[q]>0,sr=D[r]>0;
    const cc=cols?cols[t/3]:0;
    if(sp===sq&&sq===sr){(sp?pos:neg).push(p,q,r);(sp?pc:nc).push(cc);continue;}
    if(sq!==sp&&sq!==sr)[p,q,r]=[q,r,p];else if(sr!==sp&&sr!==sq)[p,q,r]=[r,p,q];
    const e1=mid(p,q),e2=mid(p,r),lone=D[p]>0;
    (lone?pos:neg).push(p,e1,e2);(lone?neg:pos).push(e1,q,r,e1,r,e2);(lone?pc:nc).push(cc);(lone?nc:pc).push(cc,cc);
    seg.push(lone?[e1,e2]:[e2,e1]); /* pos parçanın sınır kenarı */}
  /* halkalar */
  const nxt=new Map();seg.forEach((s,k)=>{let l=nxt.get(s[0]);if(!l)nxt.set(s[0],l=[]);l.push(k);});
  const used=new Uint8Array(seg.length),loops=[];
  for(let s=0;s<seg.length;s++){if(used[s])continue;const L=[];let cur=s,ok=true,g=0;
    while(g++<=seg.length){used[cur]=1;L.push(seg[cur][0]);const e=seg[cur][1];if(e===seg[s][0])break;const c=(nxt.get(e)||[]).find(k=>!used[k]);if(c===undefined){ok=false;break;}cur=c;}
    if(ok&&L.length>=3)loops.push(L);}
  const u=perp(n),v=cross(n,u),P2=new Map(),pt=i=>{let p=P2.get(i);if(!p){p=[NV[3*i]*u[0]+NV[3*i+1]*u[1]+NV[3*i+2]*u[2],NV[3*i]*v[0]+NV[3*i+1]*v[1]+NV[3*i+2]*v[2]];P2.set(i,p);}return p;};
  const A2=L=>{let a=0;for(let i=0;i<L.length;i++){const p=pt(L[i]),q=pt(L[(i+1)%L.length]);a+=p[0]*q[1]-q[0]*p[1];}return a/2;};
  const inside=(p,L)=>{let c=false;for(let i=0,j=L.length-1;i<L.length;j=i++){const a=pt(L[i]),b=pt(L[j]);if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};
  const info=loops.map(L=>({L,a:Math.abs(A2(L))})).sort((x,y)=>y.a-x.a);
  info.forEach((x,k)=>{x.par=-1;x.depth=0;for(let j=k-1;j>=0;j--)if(inside(pt(x.L[0]),info[j].L)){x.depth++;if(x.par<0)x.par=j;}});
  /* derinlik çift: dış; tek: ebeveyninin deliği */
  const polys=[];info.forEach((x,k)=>{if(x.depth%2===0)polys.push({k,rings:[x.L],area:x.a});});
  info.forEach(x=>{if(x.depth%2===1){const pp=polys.find(p=>p.k===x.par);if(pp){pp.rings.push(x.L);pp.area-=x.a;}}});
  /* kapak rengi: o tarafın yüzeyinde en çok alanı olan renk */
  const domCol=(TT,CC)=>{if(!cols)return 0;const w=new Map();for(let k=0;k<CC.length;k++){const a=3*TT[3*k],b=3*TT[3*k+1],c=3*TT[3*k+2];const A=Math.hypot(...cross([NV[b]-NV[a],NV[b+1]-NV[a+1],NV[b+2]-NV[a+2]],[NV[c]-NV[a],NV[c+1]-NV[a+1],NV[c+2]-NV[a+2]]));w.set(CC[k],(w.get(CC[k])||0)+A);}let b=0,bw=-1;w.forEach((x,k)=>{if(x>bw){bw=x;b=k;}});return b;};
  const pcol=domCol(pos,pc),ncol=domCol(neg,nc);
  for(const pg of polys){const idx=[],P=[],m=new Map();const rr=pg.rings.map(L=>L.map(i=>{let j=m.get(i);if(j===undefined){j=P.length;m.set(i,j);P.push(pt(i));idx.push(i);}return j;}));
    for(const [a,b,c] of triPoly(P,rr)){const ga=idx[a],gb=idx[b],gc=idx[c];neg.push(ga,gb,gc);pos.push(ga,gc,gb);nc.push(ncol);pc.push(pcol);}
    pg.P=P;pg.rr=rr;}
  const pack=TT=>{const map=new Map(),VV=[],TO=[];for(const i of TT){let j=map.get(i);if(j===undefined){j=VV.length/3;map.set(i,j);VV.push(NV[3*i],NV[3*i+1],NV[3*i+2]);}TO.push(j);}return {verts:Float64Array.from(VV),tris:Uint32Array.from(TO)};};
  const P1=pack(pos),N1=pack(neg);P1.cols=Int32Array.from(pc);N1.cols=Int32Array.from(nc);P1.col=pcol;N1.col=ncol;
  return {pos:P1,neg:N1,polys,u,v,n,o};
}
/* kesit çokgeninde pim için en geniş iç nokta (yaklaşık "erişilemezlik kutbu") */
function polyPole(pg){const P=pg.P,rr=pg.rr;let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of P){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1]);}
  const ins=p=>{let c=false;for(const L of rr)for(let i=0,j=L.length-1;i<L.length;j=i++){const a=P[L[i]],b=P[L[j]];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};
  const E=[];for(const L of rr){const st=Math.max(1,Math.floor(L.length/1500));for(let i=0;i<L.length;i++)E.push([P[L[i]],P[L[(i+1)%L.length]]]);}
  const dist=p=>{let m=Infinity;for(const [a,b] of E){const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;let t=l?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l:0;t=Math.max(0,Math.min(1,t));m=Math.min(m,Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy));}return m;};
  let best=null;const N=24;
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const p=[x0+(x1-x0)*i/N,y0+(y1-y0)*j/N];if(!ins(p))continue;const d=dist(p);if(!best||d>best.r)best={p,r:d};}
  if(best){/* yakın çevrede incelt */let st=Math.max(x1-x0,y1-y0)/N;for(let it=0;it<12;it++){st*=0.6;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){const p=[best.p[0]+dx*st,best.p[1]+dy*st];if(!ins(p))continue;const d=dist(p);if(d>best.r)best={p,r:d};}}}
  return best;}

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],nrm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
const vkey=(V,i)=>Math.round(V[3*i]*1e3)+","+Math.round(V[3*i+1]*1e3)+","+Math.round(V[3*i+2]*1e3);
/* B'nin A'ya değen yüzünün (ortak köşeli üçgenler) alan ağırlıklı normali: B'yi A'dan çekme yönünün tersi */
function contactNormal(A,B){const ks=new Set();for(let i=0;i<A.verts.length/3;i++)ks.add(vkey(A.verts,i));const V=B.verts,T=B.tris,on=new Uint8Array(V.length/3);for(let i=0;i<on.length;i++)on[i]=ks.has(vkey(V,i))?1:0;
  const n=[0,0,0];for(let t=0;t<T.length;t+=3){if(!on[T[t]]||!on[T[t+1]]||!on[T[t+2]])continue;const a=3*T[t],b=3*T[t+1],c=3*T[t+2],m=cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]);n[0]+=m[0];n[1]+=m[1];n[2]+=m[2];}
  const l=Math.hypot(...n);return l>1e-9?n.map(x=>x/l):null;}
function dirSet(A,B){const D=DIRS.map(d=>d.slice()),cn=contactNormal(A,B);if(cn&&DIRS.every(d=>Math.abs(dot(d,cn))<0.97))D.push(cn);return {D,cn};}
const GC=new WeakMap(),gridOf=(A,d,k)=>{let m=GC.get(A);if(!m)GC.set(A,m=new Map());if(k==null)return rayGrid(A.verts,A.tris,d);let g=m.get(k);if(!g)m.set(k,g=rayGrid(A.verts,A.tris,d));return g;};
function locked(A,B,tol=0.25){const {D}=dirSet(A,B),S=samplesOf(B.verts,2500);for(let di=0;di<D.length;di++){const d=D[di],G=gridOf(A,d,di<3?di:null);for(const s of [1,-1])if(freeAlong(G,S,s,tol))return false;}return true;}
/* X parçasını, B'yi serbest bırakacak en küçük kesitli düzlemle bölmek için aday ara. Döner {n,o,area} ya da null */
function searchCut(X,B,tol=0.25){
  const {D,cn}=dirSet(X,B),S=samplesOf(B.verts,2000),lim=Math.max(2,S.length*0.01),V=X.verts,T=X.tris,nt=T.length/3;
  /* her ışın için çarptığı X üçgenleri */
  const prof=[];for(const d of D){const G=rayGrid(V,T,d);for(const s of [1,-1]){const per=S.map(p=>G.hits(p,s,tol,[]));prof.push(per);}}
  const CX=new Float64Array(nt),CY=new Float64Array(nt),CZ=new Float64Array(nt),AR=new Float64Array(nt);let Atot=0;
  for(let t=0;t<nt;t++){const a=3*T[3*t],b=3*T[3*t+1],c=3*T[3*t+2];CX[t]=(V[a]+V[b]+V[c])/3;CY[t]=(V[a+1]+V[b+1]+V[c+1])/3;CZ[t]=(V[a+2]+V[b+2]+V[c+2])/3;
    AR[t]=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]))/2;Atot+=AR[t];}
  const normals=DIRS.map(d=>d.slice());if(cn){const u=perp(cn),w=cross(cn,u);for(const d of [cn,u,w])if(normals.every(m=>Math.abs(dot(m,d))<0.97))normals.push(d);}
  let best=null;
  for(const n of normals){const PR=new Float64Array(nt);let lo=Infinity,hi=-Infinity;for(let t=0;t<nt;t++){PR[t]=CX[t]*n[0]+CY[t]*n[1]+CZ[t]*n[2];if(PR[t]<lo)lo=PR[t];if(PR[t]>hi)hi=PR[t];}
    const NO=60,offs=[];for(let k=1;k<NO;k++)offs.push(lo+(hi-lo)*k/NO);
    /* yüzey alanı dağılımı (her iki yarı en az %8) */
    const cum=new Float64Array(NO+1);for(let t=0;t<nt;t++){const k=Math.min(NO,Math.max(0,Math.floor((PR[t]-lo)/(hi-lo)*NO)));cum[k]+=AR[t];}for(let k=1;k<=NO;k++)cum[k]+=cum[k-1];
    const mx=prof.map(per=>per.map(h=>{let a=-Infinity,b=Infinity;for(let q=0;q<h.length;q+=2){const v=PR[h[q]];if(v>a)a=v;if(v<b)b=v;}return [a,b];}));
    const valid=offs.map((o,k)=>{const below=cum[k];if(below<0.08*Atot||below>0.92*Atot)return false;
      const freeP=mx.some(m=>{let c=0;for(const x of m)if(x[0]>o&&++c>lim)return false;return true;}),freeN=mx.some(m=>{let c=0;for(const x of m)if(x[1]<o&&++c>lim)return false;return true;});
      return freeP&&freeN;});
    if(!valid.some(Boolean))continue;
    /* kesit alanı: tüm geçerli ofsetler için tek geçişte */
    const area=new Float64Array(offs.length);
    for(let t=0;t<nt;t++){const ia=T[3*t],ib=T[3*t+1],ic=T[3*t+2],P=[ia,ib,ic].map(i=>[V[3*i],V[3*i+1],V[3*i+2]]),dv=P.map(p=>dot(p,n));
      const l=Math.min(...dv),h=Math.max(...dv);let k0=Math.ceil((l-lo)/(hi-lo)*NO)-1,k1=Math.floor((h-lo)/(hi-lo)*NO)-1;k0=Math.max(0,k0);k1=Math.min(offs.length-1,k1);
      for(let k=k0;k<=k1;k++){if(!valid[k])continue;const o=offs[k],D2=dv.map(x=>x-o);if(D2.every(x=>x>0)||D2.every(x=>x<=0))continue;
        let p=0,q=1,r=2;const sp=D2[0]>0,sq=D2[1]>0,sr=D2[2]>0;if(sq!==sp&&sq!==sr){p=1;q=2;r=0;}else if(sr!==sp&&sr!==sq){p=2;q=0;r=1;}
        const ip=(a,b)=>{const f=D2[a]/(D2[a]-D2[b]);return [0,1,2].map(j=>P[a][j]+(P[b][j]-P[a][j])*f);};const e1=ip(p,q),e2=ip(p,r),[x,y]=D2[p]>0?[e1,e2]:[e2,e1];
        area[k]+=dot(cross(x,y),n)/2;}}
    offs.forEach((o,k)=>{if(!valid[k])return;const a=Math.abs(area[k]);if(!best||a<best.area)best={n:n.slice(),o,area:a};});}
  return best;}

/* kapalı parçaları birleştir: aynı konumdaki köşeler tek köşe (weld), ortak (ters yönlü, üst üste) yüzler silinir → tek kapalı katı */
function mergeClosed(list){let n=0;list.forEach(m=>n+=m.tris.length);const pos=new Float32Array(n*3),C0=new Int32Array(n/3),SRC=new Int32Array(n/3);let k=0,q=0;
  list.forEach((m,mi)=>{for(let i=0;i<m.tris.length;i++){const a=3*m.tris[i];pos[k++]=m.verts[a];pos[k++]=m.verts[a+1];pos[k++]=m.verts[a+2];}for(let t=0;t<m.tris.length/3;t++){SRC[q]=mi;C0[q++]=m.cols?m.cols[t]:m.col;}});
  const w=DEP.weld(pos),T=w.tris,nt=T.length/3,keep=new Uint8Array(nt);let sz=1;while(sz<2*nt)sz<<=1;const tab=new Int32Array(sz).fill(-1),mask=sz-1;
  /* yalnız farklı parçalardan gelen, aynı üç köşeyi ters yönde paylaşan yüz çiftleri (ortak kesim yüzü) silinir */
  for(let t=0;t<nt;t++){const a=T[3*t],b=T[3*t+1],c=T[3*t+2];if(a===b||b===c||a===c)continue;keep[t]=1;
    const lo=Math.min(a,b,c),hi=Math.max(a,b,c),md=a+b+c-lo-hi,o=((a<b?1:0)+(b<c?1:0)+(c<a?1:0))===2?1:0;let s=(Math.imul(lo,73856093)^Math.imul(md,19349663)^Math.imul(hi,83492791))&mask;
    while(true){const u=tab[s];if(u<0){tab[s]=t;break;}if(keep[u]){const x=T[3*u],y=T[3*u+1],z=T[3*u+2];if(Math.min(x,y,z)===lo&&Math.max(x,y,z)===hi&&x+y+z===a+b+c&&(((x<y?1:0)+(y<z?1:0)+(z<x?1:0))===2?1:0)!==o){keep[u]=0;keep[t]=0;break;}}s=(s+1)&mask;}}
  const used=new Int32Array(w.verts.length/3).fill(-1),VV=[],TT=[],NC=[];
  for(let t=0;t<nt;t++){if(!keep[t])continue;for(let e=0;e<3;e++){const i=T[3*t+e];if(used[i]<0){used[i]=VV.length/3;VV.push(w.verts[3*i],w.verts[3*i+1],w.verts[3*i+2]);}TT.push(used[i]);}NC.push(C0[t]);}
  return {verts:Float64Array.from(VV),tris:Uint32Array.from(TT),cols:Int32Array.from(NC)};}
/* renk sınırı noktaları (farklı renkli iki üçgenin ortak kenarının ortası) */
function colourSeam(M){const T=M.tris,V=M.verts,nv=V.length/3,C=M.cols,e=new Map(),pts=[];
  for(let t=0;t<T.length/3;t++)for(let k=0;k<3;k++){const a=T[3*t+k],b=T[3*t+(k+1)%3],key=a<b?a*nv+b:b*nv+a,o=e.get(key);if(o===undefined)e.set(key,t);else if(C[o]!==C[t]){pts.push([(V[3*a]+V[3*b])/2,(V[3*a+1]+V[3*b+1])/2,(V[3*a+2]+V[3*b+2])/2]);e.delete(key);}else e.delete(key);}
  return pts;}
/* dikiş noktalarına RANSAC ile düzlemler (dikişin düz yayları: şapka kenarı, atkının üstü…) */
function seamPlanes(pts,eps,maxPlanes=4){let rest=pts.slice();const out=[],N0=pts.length;let seed=12345;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
  while(out.length<maxPlanes&&rest.length>=12){let best=null;
    for(let it=0;it<400;it++){const a=rest[rnd()*rest.length|0],b=rest[rnd()*rest.length|0],c=rest[rnd()*rest.length|0];let n=cross([b[0]-a[0],b[1]-a[1],b[2]-a[2]],[c[0]-a[0],c[1]-a[1],c[2]-a[2]]);const l=Math.hypot(...n);if(l<1e-6)continue;n=n.map(x=>x/l);const o=dot(n,a);
      let cnt=0;const st=Math.max(1,rest.length/1500|0);for(let i=0;i<rest.length;i+=st)if(Math.abs(dot(n,rest[i])-o)<eps)cnt++;if(!best||cnt>best.cnt)best={n,o,cnt};}
    if(!best)break;let inl=rest.filter(p=>Math.abs(dot(best.n,p)-best.o)<eps);if(inl.length<Math.max(12,0.12*N0))break;
    /* en küçük kareler: iç noktaların ağırlık merkezi ve en küçük özdeğer yönü */
    for(let rf=0;rf<2;rf++){const c=[0,0,0];inl.forEach(p=>{c[0]+=p[0];c[1]+=p[1];c[2]+=p[2];});c.forEach((x,k)=>c[k]=x/inl.length);const Cv=[[0,0,0],[0,0,0],[0,0,0]];inl.forEach(p=>{const d=[p[0]-c[0],p[1]-c[1],p[2]-c[2]];for(let i=0;i<3;i++)for(let j=0;j<3;j++)Cv[i][j]+=d[i]*d[j];});
      let n=best.n.slice();/* ters kuvvet yinelemesi: (C+λI)^-1 yerine kaydırmalı güç yöntemi: en küçük özdeğer = tr·I - C'nin en büyüğü */const tr=Cv[0][0]+Cv[1][1]+Cv[2][2];
      for(let k=0;k<60;k++){const m=[0,1,2].map(i=>tr*n[i]-(Cv[i][0]*n[0]+Cv[i][1]*n[1]+Cv[i][2]*n[2]));const l=Math.hypot(...m);n=m.map(x=>x/l);}
      best.n=n;best.o=dot(n,c);best.c=c;inl=rest.filter(p=>Math.abs(dot(best.n,p)-best.o)<eps);}
    out.push({n:best.n,o:best.o,c:best.c,inl:inl.length});rest=rest.filter(p=>Math.abs(dot(best.n,p)-best.o)>=eps);}
  return out;}
/* düzlemin iki yanındaki renk karışıklığı (azınlık renk alanı) */
function triData(M){const T=M.tris,V=M.verts,nt=T.length/3,CX=new Float64Array(nt),CY=new Float64Array(nt),CZ=new Float64Array(nt),AR=new Float64Array(nt);
  for(let t=0;t<nt;t++){const a=3*T[3*t],b=3*T[3*t+1],c=3*T[3*t+2];CX[t]=(V[a]+V[b]+V[c])/3;CY[t]=(V[a+1]+V[b+1]+V[c+1])/3;CZ[t]=(V[a+2]+V[b+2]+V[c+2])/3;AR[t]=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]))/2;}
  return {CX,CY,CZ,AR};}
function impurity(M,TD,n,o){const {CX,CY,CZ,AR}=TD,C=M.cols,w=[new Map(),new Map()];let A0=0,A1=0;
  for(let t=0;t<AR.length;t++){const sd=CX[t]*n[0]+CY[t]*n[1]+CZ[t]*n[2]>o?1:0;const m=w[sd];m.set(C[t],(m.get(C[t])||0)+AR[t]);if(sd)A1+=AR[t];else A0+=AR[t];}
  const mx=m=>{let b=0;m.forEach(x=>{if(x>b)b=x;});return b;};return {imp:(A0-mx(w[0]))+(A1-mx(w[1])),A0,A1};}
function mixOf(M,TD){const w=new Map();let A=0;for(let t=0;t<TD.AR.length;t++){w.set(M.cols[t],(w.get(M.cols[t])||0)+TD.AR[t]);A+=TD.AR[t];}let b=0,bc=0;w.forEach((x,k)=>{if(x>b){b=x;bc=k;}});return {imp:A-b,A,col:bc};}
/* renk dikişine en iyi oturan kesim düzlemi. Tek kesim çoğu zaman yetmez (kafa şapka ile atkının arasında: önce şapka kenarı, sonra
   atkının üstü), bu yüzden her aday bir adım ileriye bakılarak puanlanır: kesimden sonra her yarı bir dikiş düzlemiyle daha bölünürse
   kalan renk karışıklığı ne olur. */
const LAMBDA=0.3,TILT=1.0;
function bestColourCut(M,TD,skip){const pts=colourSeam(M);if(pts.length<12)return null;
  let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<M.verts.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],M.verts[i+k]);hi[k]=Math.max(hi[k],M.verts[i+k]);}
  const diag=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]),eps=Math.max(0.4,0.008*diag);
  const planes=seamPlanes(pts,eps);if(!planes.length)return null;
  /* düz kesim yüzü baskı tablasına oturur: yataya yakın (≤20°) dikiş düzlemlerinin tam yatay hâli de aday */
  const cands=[],add=(n,o)=>{for(const dz of [0,-0.6,0.6,-1.5,1.5,-3,3])cands.push({n,o:o+dz});};
  planes.forEach(p=>{add(p.n,p.o);if(Math.abs(p.n[2])>0.94){const z=[0,0,Math.sign(p.n[2])];add(z,dot(z,p.c));}});
  const {CX,CY,CZ,AR}=TD,C=M.cols,nt=AR.length,cid=new Map();for(let t=0;t<nt;t++)if(!cid.has(C[t]))cid.set(C[t],cid.size);const K=cid.size,CI=new Int32Array(nt);for(let t=0;t<nt;t++)CI[t]=cid.get(C[t]);
  const L2=planes.length,PR=planes.map(p=>{const a=new Float64Array(nt);for(let t=0;t<nt;t++)a[t]=CX[t]*p.n[0]+CY[t]*p.n[1]+CZ[t]*p.n[2]-p.o;return a;});
  const base=mixOf(M,TD);const ranked=[];
  const imp=(w,off)=>{let s=0,m=0;for(let k=0;k<K;k++){s+=w[off+k];if(w[off+k]>m)m=w[off+k];}return {imp:s-m,A:s};};
  for(const c of cands){/* w[side][c2][part][colour] */const W=new Float64Array(2*(L2+1)*2*K);
    for(let t=0;t<nt;t++){const sd=CX[t]*c.n[0]+CY[t]*c.n[1]+CZ[t]*c.n[2]>c.o?1:0,k=CI[t],a=AR[t];W[((sd*(L2+1)+L2)*2)*K+k]+=a;for(let j=0;j<L2;j++){const pt=PR[j][t]>0?1:0;W[((sd*(L2+1)+j)*2+pt)*K+k]+=a;}}
    /* kesit alanı (dikişsiz kesim yüzü ne kadar büyük: küçük olan önce) */
    let cut=0;{const V=M.verts,T=M.tris;for(let t=0;t<nt;t++){const ia=3*T[3*t],ib=3*T[3*t+1],ic=3*T[3*t+2];const da=V[ia]*c.n[0]+V[ia+1]*c.n[1]+V[ia+2]*c.n[2]-c.o,db=V[ib]*c.n[0]+V[ib+1]*c.n[1]+V[ib+2]*c.n[2]-c.o,dc=V[ic]*c.n[0]+V[ic+1]*c.n[1]+V[ic+2]*c.n[2]-c.o;
        if((da>0)===(db>0)&&(db>0)===(dc>0))continue;const P=[[ia,da],[ib,db],[ic,dc]];let k=0;if((db>0)!==(da>0)&&(db>0)!==(dc>0))k=1;else if((dc>0)!==(da>0)&&(dc>0)!==(db>0))k=2;
        const [p,dp]=P[k],[q,dq]=P[(k+1)%3],[r,dr]=P[(k+2)%3],ip=(a,x,b,y)=>{const f=x/(x-y);return [V[a]+(V[b]-V[a])*f,V[a+1]+(V[b+1]-V[a+1])*f,V[a+2]+(V[b+2]-V[a+2])*f];};
        const e1=ip(p,dp,q,dq),e2=ip(p,dp,r,dr),[x,y]=dp>0?[e1,e2]:[e2,e1];cut+=dot(cross(x,y),c.n)/2;}}
    cut=Math.abs(cut);
    let score=LAMBDA*cut+TILT*(1-Math.abs(c.n[2]))*cut,ok=true;
    for(let sd=0;sd<2;sd++){const whole=imp(W,((sd*(L2+1)+L2)*2)*K);if(whole.A<0.04*base.A){ok=false;break;}let bs=whole.imp;
      for(let j=0;j<L2;j++){const a=imp(W,((sd*(L2+1)+j)*2)*K),b=imp(W,((sd*(L2+1)+j)*2+1)*K);if(a.A<0.04*whole.A||b.A<0.04*whole.A)continue;bs=Math.min(bs,a.imp+b.imp);}
      score+=bs;}
    if(ok)ranked.push({...c,score,cut});}
  return ranked.filter(b=>b.score-(LAMBDA+TILT*(1-Math.abs(b.n[2])))*b.cut<0.8*base.imp&&!(skip||[]).some(q=>Math.abs(dot(q.n,b.n))>0.98&&Math.abs(q.o*dot(q.n,b.n)-b.o)<4)).sort((a,b)=>a.score-b.score);}
/* kesitte pim: küçük yarıdan büyüğe */
function rayDepth(m,p,d){const V=m.verts,T=m.tris;let best=Infinity;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];
    const e1=[V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],e2=[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]],h=cross(d,e2),det=dot(e1,h);if(Math.abs(det)<1e-12)continue;
    const f=1/det,s=[p[0]-V[a],p[1]-V[a+1],p[2]-V[a+2]],u=f*dot(s,h);if(u<0||u>1)continue;const q=cross(s,e1),v=f*dot(d,q);if(v<0||u+v>1)continue;const tt=f*dot(e2,q);if(tt>1e-6&&tt<best)best=tt;}
  return best;}

const volOf=m=>{const V=m.verts,T=m.tris;let v=0;for(let t=0;t<T.length;t+=3){const A=3*T[t],B=3*T[t+1],D=3*T[t+2];v+=V[A]*(V[B+1]*V[D+2]-V[B+2]*V[D+1])-V[A+1]*(V[B]*V[D+2]-V[B+2]*V[D])+V[A+2]*(V[B]*V[D+1]-V[B+1]*V[D]);}return v/6;};
const areaOf=m=>{const V=m.verts,T=m.tris;let s=0;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];s+=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]))/2;}return s;};
/* birleşik katıyı renk dikişlerine oturan düzlemlerle özyinelemeli böl; ince dilim (kalınlık < ~1 mm) ya da çok küçük yarı çıkaran kesim yapılmaz */
function recut(M,depth,cuts,root,prev){const TD=triData(M),mx=mixOf(M,TD);M.col=mx.col;if(root==null)root=volOf(M);prev=prev||[];
  if(depth>=3||mx.imp<Math.max(40,0.06*mx.A))return [M];
  const list=bestColourCut(M,TD,prev);if(!list||!list.length)return [M];
  const thin=h=>3*volOf(h)/areaOf(h)<1.5;let tries=0;
  /* sıradaki adaylar: ince dilim / çok küçük yarı çıkaranı atla (en fazla 6 deneme, aynı düzleme yakın olanlar bir kez) */
  const seen=[];
    for(const c of list){if(seen.some(q=>Math.abs(dot(q.n,c.n))>0.98&&Math.abs(q.o-c.o)<1))continue;seen.push(c);if(++tries>1)break;
    const r=planeSplit(M.verts,M.tris,c.n,c.o,M.cols),vp=volOf(r.pos),vn=volOf(r.neg);
        if(Math.min(vp,vn)<Math.max(0.04*(vp+vn),0.03*root)||thin(r.pos)||thin(r.neg))continue;
    cuts.push({n:c.n,o:c.o,polys:r.polys,pos:r.pos,neg:r.neg,vp,vn});const pv=[...prev,{n:c.n,o:c.o}];
    return [...recut(r.pos,depth+1,cuts,root,pv),...recut(r.neg,depth+1,cuts,root,pv)];}
  return [M];}
/* Kilit çözücü: renge göre bölmeden sonra birbirini hapseden parça çiftleri (kafa şapka+atkının içinde gibi) birleştirilir ve renk
   dikişlerine oturan düz kesimlerle yeniden bölünür. Böylece her parça bir yönde çekilip çıkarılabilir; kesimlere pim eklenir. */
async function unlock(pieces,opt){const stats={merged:0,cuts:0};const tried=new Set();
  for(let round=0;round<4;round++){
    const C=contacts(pieces).filter(c=>pieces[c.a].mode!=="inlay"&&pieces[c.b].mode!=="inlay");
    let hit=null;for(const c of C){const key=[c.a,c.b].map(i=>pieces[i].uid).sort().join("|");if(tried.has(key))continue;tried.add(key);
      const A=pieces[c.a],B=pieces[c.b],[big,small]=A.tris.length>=B.tris.length?[A,B]:[B,A];if(locked(big,small)){hit=c;break;}if(opt.yieldFn)await opt.yieldFn();}
    if(!hit)break;
    const A=pieces[hit.a],B=pieces[hit.b],M=mergeClosed([A,B]);
    const cuts=[],leaves=recut(M,0,cuts);if(leaves.length<2)continue;
    stats.merged++;stats.cuts+=cuts.length;
    /* eski pim/delikler: A ile B'yi birbirine bağlayanlar (aynı link) atılır, diğerleri içinde kaldıkları yaprağa */
    const links=new Set();for(const P of [A,B])for(const h of P.holes)if(h.link!=null)links.add(h.link);
    const both=new Set();for(const P of [A,B])for(const pn of P.pins)if(pn.link!=null&&links.has(pn.link))both.add(pn.link);
    const tests=leaves.map(L=>DEP.insideTester(L.verts,L.tris));
    const owner=p=>{for(let i=0;i<leaves.length;i++)if(tests[i](p))return i;let bi=0,bd=Infinity;leaves.forEach((L,i)=>{const V=L.verts;for(let k=0;k<V.length;k+=Math.max(3,3*Math.floor(V.length/3000))){const d=(V[k]-p[0])**2+(V[k+1]-p[1])**2+(V[k+2]-p[2])**2;if(d<bd){bd=d;bi=i;}}});return bi;};
    const out=leaves.map(L=>({col:L.col,mode:"cut",verts:L.verts,tris:L.tris,cols:L.cols,pins:[],holes:[],uid:"u"+Math.random().toString(36).slice(2),centroid:null,normal:null}));
    const cylA=m=>{const k=m.verts.length/3-2;return [m.verts[3*k],m.verts[3*k+1],m.verts[3*k+2]];},cylMid=m=>{const k=m.verts.length/3-2;return [0,1,2].map(j=>(m.verts[3*k+j]+m.verts[3*k+3+j])/2);};
    for(const P of [A,B]){for(const pn of P.pins){if(both.has(pn.link))continue;out[owner(cylA(pn))].pins.push(pn);}for(const h of P.holes){if(h.link!=null&&both.has(h.link))continue;out[owner(cylMid(h))].holes.push(h);}}
    /* yeni kesimlere pim: küçük yarıdan büyüğe, kesitin en geniş yerinden */
    if(opt.pinDia>0&&opt.pinLen>0)for(const ct of cuts){const pg=ct.polys.slice().sort((x,y)=>y.area-x.area)[0];if(!pg)continue;const pole=polyPole(pg);if(!pole)continue;
      const u=perp(ct.n),v=cross(ct.n,u),P=[0,1,2].map(k=>u[k]*pole.p[0]+v[k]*pole.p[1]+ct.n[k]*ct.o);
      const dia=Math.min(opt.pinDia,2*(pole.r-0.8));if(dia<1.6)continue;
      const dir=ct.vp<ct.vn?ct.n.map(x=>-x):ct.n.slice(),bigH=ct.vp<ct.vn?ct.neg:ct.pos,smallH=ct.vp<ct.vn?ct.pos:ct.neg;
      const deep=rayDepth(bigH,P,dir),back=rayDepth(smallH,P,dir.map(x=>-x));let len=Math.min(opt.pinLen,deep-0.6),up=Math.min(2,back*0.5);if(len<1.5||up<0.5)continue;
      const cl=opt.clearance||0.2,L=DEP.linkId();
      const pin=Object.assign(DEP.cylMesh([P[0]-dir[0]*up,P[1]-dir[1]*up,P[2]-dir[2]*up],[P[0]+dir[0]*len,P[1]+dir[1]*len,P[2]+dir[2]*len],dia/2),{link:L});
      const hole=Object.assign(DEP.cylMesh([P[0]-dir[0]*0.05,P[1]-dir[1]*0.05,P[2]-dir[2]*0.05],[P[0]+dir[0]*(len+0.3),P[1]+dir[1]*(len+0.3),P[2]+dir[2]*(len+0.3)],dia/2+cl),{link:L});
      const pa=[P[0]-dir[0]*up*0.5,P[1]-dir[1]*up*0.5,P[2]-dir[2]*up*0.5],pb=[P[0]+dir[0]*len*0.5,P[1]+dir[1]*len*0.5,P[2]+dir[2]*len*0.5],oa=owner(pa),ob=owner(pb);if(oa===ob)continue;
      out[oa].pins.push(pin);out[ob].holes.push(hole);}
    /* gövde (0) işin içindeyse: gövde rengindeki en büyük yaprak yeni gövde olur */
    const bodyIn=hit.a===0||hit.b===0;let bodyLeaf=-1;
    if(bodyIn){let bv=-1;out.forEach((o,i)=>{if(o.col!==pieces[0].col)return;const v=volOf(o);if(v>bv){bv=v;bodyLeaf=i;}});if(bodyLeaf<0)bodyLeaf=0;out[bodyLeaf].mode="body";}
    const keepP=pieces.filter((p,i)=>i!==hit.a&&i!==hit.b);
    if(bodyIn){pieces.length=0;pieces.push(out[bodyLeaf],...keepP,...out.filter((o,i)=>i!==bodyLeaf));}else{pieces.length=0;pieces.push(...keepP,...out);}
    if(opt.onCut)await opt.onCut(out);}
  return stats;}


/* gövdenin köşe numaralarını bozmadan küçük bir parçayı ona ekle: ortak kesim yüzü (konumca aynı, ters yönlü üçgenler) silinir */
function attach(body,piece){const kf=(V,i)=>V[3*i].toFixed(5)+","+V[3*i+1].toFixed(5)+","+V[3*i+2].toFixed(5);
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<piece.verts.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],piece.verts[i+k]-0.01);hi[k]=Math.max(hi[k],piece.verts[i+k]+0.01);}
  const BV=body.verts,BT=body.tris,inB=i=>BV[3*i]>=lo[0]&&BV[3*i]<=hi[0]&&BV[3*i+1]>=lo[1]&&BV[3*i+1]<=hi[1]&&BV[3*i+2]>=lo[2]&&BV[3*i+2]<=hi[2];
  const bk=new Map(),pos2b=new Map();for(let i=0;i<BV.length/3;i++)if(inB(i)){const k=kf(BV,i);bk.set(i,k);if(!pos2b.has(k))pos2b.set(k,[]);pos2b.get(k).push(i);}
  const triKey=ks=>{const s2=ks.slice().sort();return s2.join("|");},cyc=(ks)=>{/* yön: en küçük anahtardan başlayan döngü */const m=ks.indexOf(ks.slice().sort()[0]);return ks[(m+1)%3];};
  const btab=new Map(),drop=new Uint8Array(BT.length/3);for(let t=0;t<BT.length/3;t++){const a=BT[3*t],b=BT[3*t+1],c=BT[3*t+2];if(!bk.has(a)||!bk.has(b)||!bk.has(c))continue;const ks=[bk.get(a),bk.get(b),bk.get(c)],k=triKey(ks);let l=btab.get(k);if(!l)btab.set(k,l=[]);l.push({t,nx:cyc(ks)});}
  const PV=piece.verts,PT=piece.tris,pk=[];for(let i=0;i<PV.length/3;i++)pk.push(kf(PV,i));const pdrop=new Uint8Array(PT.length/3),pref=new Map();
  for(let t=0;t<PT.length/3;t++){const ks=[pk[PT[3*t]],pk[PT[3*t+1]],pk[PT[3*t+2]]],l=btab.get(triKey(ks));if(!l)continue;const nx=cyc(ks),j=l.findIndex(x=>!drop[x.t]&&x.nx!==nx);if(j<0)continue;const bt=l[j].t;drop[bt]=1;pdrop[t]=1;l.splice(j,1);
    for(let e=0;e<3;e++){const bi=BT[3*bt+e];pref.set(bk.get(bi),bi);}}
  const V=Array.from(BV),map=new Int32Array(PV.length/3);for(let i=0;i<map.length;i++){const k=pk[i];let j=pref.get(k);if(j===undefined){const l=pos2b.get(k);j=l?l[0]:undefined;}if(j===undefined){j=V.length/3;V.push(PV[3*i],PV[3*i+1],PV[3*i+2]);}map[i]=j;}
  const T=[],C=[];for(let t=0;t<BT.length/3;t++)if(!drop[t]){T.push(BT[3*t],BT[3*t+1],BT[3*t+2]);C.push(1);}
  for(let t=0;t<PT.length/3;t++)if(!pdrop[t]){T.push(map[PT[3*t]],map[PT[3*t+1]],map[PT[3*t+2]]);C.push(2);}
  return {verts:Float64Array.from(V),tris:Uint32Array.from(T),cols:Int32Array.from(C)};}
/* hızlı yol: gövdenin sadece kesim çevresindeki üçgenleri üzerinde çalış, sonucu gövdenin kalanına aynı köşelerden dikiş yaparak geri koy */
function shiftCut(piece,nb,delta){if(Math.abs(delta)<1e-3)return {piece,nb,n:[0,0,1],move:[0,0,0]};
  const PV=piece.verts;let c=[0,0,0],r=0;for(let i=0;i<PV.length;i+=3)for(let k=0;k<3;k++)c[k]+=PV[i+k]/(PV.length/3);for(let i=0;i<PV.length;i+=3)r=Math.max(r,Math.hypot(PV[i]-c[0],PV[i+1]-c[1],PV[i+2]-c[2]));
  for(const grow of [2.5,5]){const R=r*grow+Math.abs(delta)*4+3,BV=nb.verts,BT=nb.tris,nt=BT.length/3,inR=new Uint8Array(BV.length/3);
    for(let i=0;i<inR.length;i++)inR[i]=Math.hypot(BV[3*i]-c[0],BV[3*i+1]-c[1],BV[3*i+2]-c[2])<R?1:0;
    const sub=new Uint8Array(nt);let ns=0;for(let t=0;t<nt;t++)if(inR[BT[3*t]]||inR[BT[3*t+1]]||inR[BT[3*t+2]]){sub[t]=1;ns++;}
    if(ns>0.6*nt)break;
    const loc=new Int32Array(BV.length/3).fill(-1),orig=[],SV=[],ST=[];for(let t=0;t<nt;t++){if(!sub[t])continue;for(let e=0;e<3;e++){const i=BT[3*t+e];if(loc[i]<0){loc[i]=orig.length;orig.push(i);SV.push(BV[3*i],BV[3*i+1],BV[3*i+2]);}ST.push(loc[i]);}}
    const res=shiftCutCore(piece,{verts:Float64Array.from(SV),tris:Uint32Array.from(ST)},delta);
    if(res.error==="kesim kapanmadı")continue;if(res.error)return res;
    /* dikiş: yerel sonucun köşeleri, konumu aynı olan özgün gövde köşesine bağlanır (kenardaki köşeler hiç değişmedi) */
    const key=(V,i)=>V[3*i]+","+V[3*i+1]+","+V[3*i+2],om=new Map();for(const i of orig)om.set(key(BV,i),i);
    const RV=res.nb.verts,RT=res.nb.tris,map=new Int32Array(RV.length/3),extra=[];let nv=BV.length/3;
    for(let i=0;i<map.length;i++){const j=om.get(key(RV,i));if(j!==undefined)map[i]=j;else{map[i]=nv++;extra.push(RV[3*i],RV[3*i+1],RV[3*i+2]);}}
    const T=new Uint32Array((nt-ns)*3+RT.length);let k=0;for(let t=0;t<nt;t++)if(!sub[t]){T[k++]=BT[3*t];T[k++]=BT[3*t+1];T[k++]=BT[3*t+2];}for(let i=0;i<RT.length;i++)T[k++]=map[RT[i]];
    const V=new Float64Array(BV.length+extra.length);V.set(BV);V.set(extra,BV.length);
    /* kullanılmayan köşeleri at */
    const used=new Int32Array(V.length/3).fill(-1);let m=0;for(let i=0;i<T.length;i++)if(used[T[i]]<0)used[T[i]]=m++;
    const V2=new Float64Array(m*3);for(let i=0;i<used.length;i++)if(used[i]>=0){V2[3*used[i]]=V[3*i];V2[3*used[i]+1]=V[3*i+1];V2[3*used[i]+2]=V[3*i+2];}for(let i=0;i<T.length;i++)T[i]=used[T[i]];
    return {...res,nb:{verts:V2,tris:T}};}
  return shiftCutCore(piece,nb,delta);}
/* Kesimi kaydır: bir renk parçası ile komşusu arasındaki düz kesimi, düzlemin normali boyunca delta mm kaydırır (delta>0: parça küçülür,
   kesim parçanın içine girer; delta<0: parça büyür). İkisi birleştirilir, yeni düzlemle sadece o kesimin çevresinde kesilir, kesit kapatılır. */
function shiftCutCore(piece,nb,delta){
  /* ortak köşeler (kapak + kenar) → kesim düzlemi */
  const key=(V,i)=>Math.round(V[3*i]*2e3)+","+Math.round(V[3*i+1]*2e3)+","+Math.round(V[3*i+2]*2e3);
  const nk=new Set();for(let i=0;i<nb.verts.length/3;i++)nk.add(key(nb.verts,i));
  const sh=[];for(let i=0;i<piece.verts.length/3;i++)if(nk.has(key(piece.verts,i)))sh.push([piece.verts[3*i],piece.verts[3*i+1],piece.verts[3*i+2]]);
  if(sh.length<3)return {error:"komşu yok"};
  const c=[0,0,0];sh.forEach(p=>{for(let k=0;k<3;k++)c[k]+=p[k]/sh.length;});const Cv=[[0,0,0],[0,0,0],[0,0,0]];sh.forEach(p=>{const d=[p[0]-c[0],p[1]-c[1],p[2]-c[2]];for(let i=0;i<3;i++)for(let j=0;j<3;j++)Cv[i][j]+=d[i]*d[j];});
  const tr=Cv[0][0]+Cv[1][1]+Cv[2][2];let n=[0.3,0.5,0.8];for(let k=0;k<100;k++){const m=[0,1,2].map(i=>tr*n[i]-(Cv[i][0]*n[0]+Cv[i][1]*n[1]+Cv[i][2]*n[2]));const l=Math.hypot(...m);n=m.map(x=>x/l);}
  let rad=0,dev=0;sh.forEach(p=>{const d=[p[0]-c[0],p[1]-c[1],p[2]-c[2]];rad=Math.max(rad,Math.hypot(...d));dev=Math.max(dev,Math.abs(dot(d,n)));});
  if(dev>0.03+0.02*rad)return {error:"düz değil"};
  /* normal parçaya doğru */
  {let s2=0;const V=piece.verts;for(let i=0;i<V.length;i+=3)s2+=(V[i]-c[0])*n[0]+(V[i+1]-c[1])*n[1]+(V[i+2]-c[2])*n[2];if(s2<0)n=n.map(x=>-x);}
  const M=attach(nb,piece),V=M.verts,T=M.tris,nt=T.length/3,nv=V.length/3;
  const o=dot(n,c)+delta,R=rad*1.3+Math.abs(delta)*2+0.5,D=new Float64Array(nv);
  for(let i=0;i<nv;i++){let d=V[3*i]*n[0]+V[3*i+1]*n[1]+V[3*i+2]*n[2]-o;if(Math.abs(d)<1e-9)d=1e-9;D[i]=d;}
  /* kesilecek üçgenler: kesimin çevresindeki düzlemi geçen üçgenler ve onlara bitişik bütün düzlem geçen üçgenler (yarım kesim kalmasın) */
  const crosses=t=>{const a=D[T[3*t]]>0,b=D[T[3*t+1]]>0,cc=D[T[3*t+2]]>0;return a!==b||b!==cc;};
  const cut=new Uint8Array(nt);{const e=new Map(),opp=new Int32Array(3*nt).fill(-1);for(let t=0;t<nt;t++)for(let k=0;k<3;k++){const a=T[3*t+k],b=T[3*t+(k+1)%3],kk=a<b?a*nv+b:b*nv+a,x=e.get(kk);if(x===undefined)e.set(kk,3*t+k);else{opp[3*t+k]=x/3|0;opp[x]=t;}}
    const q0=[];for(let t=0;t<nt;t++){if(!crosses(t))continue;const a=3*T[3*t];if(Math.hypot(V[a]-c[0],V[a+1]-c[1],V[a+2]-c[2])<R){cut[t]=1;q0.push(t);}}
    var edgeHit=false;while(q0.length){const t=q0.pop();for(let k=0;k<3;k++){const u=opp[3*t+k];if(u<0){edgeHit=true;continue;}if(!cut[u]&&crosses(u)){cut[u]=1;q0.push(u);}}}}
  if(edgeHit)return {error:"kesim kapanmadı"};
  const near=t=>cut[t]===1;
  const NV=Array.from(V),NT=[],NC=[],ev=new Map(),barrier=new Set();
  const mid=(a,b)=>{const k=a<b?a*nv+b:b*nv+a;let j=ev.get(k);if(j===undefined){const f=D[a]/(D[a]-D[b]);j=NV.length/3;NV.push(V[3*a]+(V[3*b]-V[3*a])*f,V[3*a+1]+(V[3*b+1]-V[3*a+1])*f,V[3*a+2]+(V[3*b+2]-V[3*a+2])*f);ev.set(k,j);}return j;};
  for(let t=0;t<nt;t++){let p=T[3*t],q=T[3*t+1],r=T[3*t+2];const cc=M.cols[t],sp=D[p]>0,sq=D[q]>0,sr=D[r]>0;
    if((sp===sq&&sq===sr)||!near(t)){NT.push(p,q,r);NC.push(cc);continue;}
    if(sq!==sp&&sq!==sr)[p,q,r]=[q,r,p];else if(sr!==sp&&sr!==sq)[p,q,r]=[r,p,q];
    const e1=mid(p,q),e2=mid(p,r);NT.push(p,e1,e2,e1,q,r,e1,r,e2);NC.push(cc,cc,cc);barrier.add(e1<e2?e1+","+e2:e2+","+e1);}
  const m=NT.length/3,op=(()=>{const e=new Map(),o=new Int32Array(3*m).fill(-1);const NN=NV.length/3;for(let t=0;t<m;t++)for(let k=0;k<3;k++){const a=NT[3*t+k],b=NT[3*t+(k+1)%3],kk=a<b?a*NN+b:b*NN+a,x=e.get(kk);if(x===undefined)e.set(kk,3*t+k);else{o[3*t+k]=x/3|0;o[x]=t;}}return o;})();
  const side=t=>{const a=3*NT[3*t],b=3*NT[3*t+1],cc=3*NT[3*t+2];return (NV[a]+NV[b]+NV[cc])/3*n[0]+(NV[a+1]+NV[b+1]+NV[cc+1])/3*n[1]+(NV[a+2]+NV[b+2]+NV[cc+2])/3*n[2]-o;};
  const vis=new Uint8Array(m),q=[];for(let t=0;t<m;t++)if(NC[t]===2&&side(t)>0){vis[t]=1;q.push(t);}
  if(!q.length)return {error:"parça kalmadı"};
  let far=false;while(q.length){const t=q.pop();for(let k=0;k<3;k++){const u=op[3*t+k];if(u<0){far=true;continue;}if(vis[u])continue;const a=NT[3*t+k],b=NT[3*t+(k+1)%3];if(barrier.has(a<b?a+","+b:b+","+a))continue;vis[u]=1;q.push(u);
      const x=3*NT[3*u];if(Math.hypot(NV[x]-c[0],NV[x+1]-c[1],NV[x+2]-c[2])>R*3+20)far=true;}}
  if(far)return {error:"kesim kapanmadı"};
  /* sınır halkaları (parça tarafı kenarları) → kapak */
  const seg=[];for(let t=0;t<m;t++){if(!vis[t])continue;for(let k=0;k<3;k++){const u=op[3*t+k];if(u>=0&&vis[u])continue;seg.push([NT[3*t+k],NT[3*t+(k+1)%3]]);}}
  const nx=new Map();seg.forEach((s2,k)=>{let l=nx.get(s2[0]);if(!l)nx.set(s2[0],l=[]);l.push(k);});const used=new Uint8Array(seg.length),loops=[];
  for(let s0=0;s0<seg.length;s0++){if(used[s0])continue;const L=[];let cur=s0,ok=true,g=0;while(g++<=seg.length){used[cur]=1;L.push(seg[cur][0]);const e=seg[cur][1];if(e===seg[s0][0])break;const cn=(nx.get(e)||[]).find(k=>!used[k]);if(cn===undefined){ok=false;break;}cur=cn;}if(!ok)return {error:"kesim kapanmadı"};if(L.length>=3)loops.push(L);}
  const u=perp(n),v=cross(n,u),pt=i=>[NV[3*i]*u[0]+NV[3*i+1]*u[1]+NV[3*i+2]*u[2],NV[3*i]*v[0]+NV[3*i+1]*v[1]+NV[3*i+2]*v[2]];
  const A2=L=>{let a=0;for(let i=0;i<L.length;i++){const p=pt(L[i]),r=pt(L[(i+1)%L.length]);a+=p[0]*r[1]-r[0]*p[1];}return a/2;};
  const inside=(p,L)=>{let cin=false;for(let i=0,j=L.length-1;i<L.length;j=i++){const a=pt(L[i]),b=pt(L[j]);if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])cin=!cin;}return cin;};
  const info=loops.map(L=>({L,a:Math.abs(A2(L))})).sort((x,y)=>y.a-x.a);info.forEach((x,k)=>{x.par=-1;x.depth=0;for(let j=k-1;j>=0;j--)if(inside(pt(x.L[0]),info[j].L)){x.depth++;if(x.par<0)x.par=j;}});
  const polys=[];info.forEach((x,k)=>{if(x.depth%2===0)polys.push({k,rings:[x.L]});});info.forEach(x=>{if(x.depth%2===1){const pp=polys.find(p2=>p2.k===x.par);if(pp)pp.rings.push(x.L);}});
  const PT=[],RT=[];for(let t=0;t<m;t++){(vis[t]?PT:RT).push(NT[3*t],NT[3*t+1],NT[3*t+2]);}
  for(const pg of polys){const idx=[],P=[],mm=new Map();const rr=pg.rings.map(L=>L.map(i=>{let j=mm.get(i);if(j===undefined){j=P.length;mm.set(i,j);P.push(pt(i));idx.push(i);}return j;}));
    for(const [a,b,cc] of triPoly(P,rr)){RT.push(idx[a],idx[b],idx[cc]);PT.push(idx[a],idx[cc],idx[b]);}}
  const pack=TT=>{const map=new Map(),VV=[],TO=[];for(const i of TT){let j=map.get(i);if(j===undefined){j=VV.length/3;map.set(i,j);VV.push(NV[3*i],NV[3*i+1],NV[3*i+2]);}TO.push(j);}return {verts:Float64Array.from(VV),tris:Uint32Array.from(TO)};};
  return {piece:pack(PT),nb:pack(RT),n,move:n.map(x=>x*delta)};}

return {attach,shiftCut,DEP,recut,unlock,volOf,mergeClosed,colourSeam,seamPlanes,triData,impurity,mixOf,bestColourCut,rayDepth,contactNormal,locked,searchCut,triPoly,planeSplit,polyPole,rayGrid,freeDirs,contacts,samplesOf,freeAlong,perp,cross};
})();
  /* Basit çokgen üçgenleme (kulak kesme, sadece içbükey köşelere bakarak hızlı). Halka yönünde (i,j,k) üçgenleri döner; kendini kesen halkada null. */
  function earClip(P){
    const n=P.length;if(n<3||n>6000)return null;
    let A=0;for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];A+=a[0]*b[1]-b[0]*a[1];}const s=A>0?1:-1;
    const prv=new Int32Array(n),nxt=new Int32Array(n);for(let i=0;i<n;i++){prv[i]=(i+n-1)%n;nxt[i]=(i+1)%n;}
    const cr=(a,b,c)=>((P[b][0]-P[a][0])*(P[c][1]-P[a][1])-(P[b][1]-P[a][1])*(P[c][0]-P[a][0]))*s;
    const reflex=new Set();for(let i=0;i<n;i++)if(cr(prv[i],i,nxt[i])<=0)reflex.add(i);
    const inTri=(p,a,b,c)=>cr(a,b,p)>=-1e-12&&cr(b,c,p)>=-1e-12&&cr(c,a,p)>=-1e-12;
    const isEar=i=>{const a=prv[i],c=nxt[i];if(cr(a,i,c)<=1e-14)return false;for(const r of reflex){if(r===a||r===i||r===c)continue;if(inTri(r,a,i,c)&&!(P[r][0]===P[a][0]&&P[r][1]===P[a][1])&&!(P[r][0]===P[c][0]&&P[r][1]===P[c][1]))return false;}return true;};
    const out=[];let left=n,i=0,miss=0;
    while(left>3){if(isEar(i)){const a=prv[i],c=nxt[i];out.push([a,i,c]);nxt[a]=c;prv[c]=a;reflex.delete(i);left--;miss=0;
        for(const q of [a,c]){if(cr(prv[q],q,nxt[q])<=0)reflex.add(q);else reflex.delete(q);}i=c;}
      else{i=nxt[i];if(++miss>left)return null;}}
    out.push([prv[i],i,nxt[i]]);return out;
  }




  /* ---- Oyuk görünümü: negatif parçayı katı parçadan ekranda çıkarır. ----
     Kesişen üçgenler oyuk çizgisinden bölünür, kalanlar "negatifin içinde mi" testiyle ayrılır; negatifin katı içinde kalan yüzeyi oyuğun duvarı olur.
     Yalnızca görünüm ve tıklama içindir: dosyaya parçalar aynen yazılır, gerçek oymayı dilimleyici yapar. */
  const CEPS=1e-7;
  function cplane(a,b,c){const n=norm(cross(sub(b,a),sub(c,a)));return {n,w:dot(n,a)};}
  function csplit(pl,vs,front,back){
    const n=pl.n,w=pl.w,ts=new Array(vs.length);let type=0;
    for(let i=0;i<vs.length;i++){const t=n[0]*vs[i][0]+n[1]*vs[i][1]+n[2]*vs[i][2]-w,ty=t<-CEPS?2:t>CEPS?1:0;type|=ty;ts[i]=ty;}
    if(type!==3){(type===2?back:front).push(vs);return;}
    const f=[],b=[];
    for(let i=0;i<vs.length;i++){const j=(i+1)%vs.length,ti=ts[i],tj=ts[j],vi=vs[i],vj=vs[j];
      if(ti!==2)f.push(vi);if(ti!==1)b.push(vi);
      if((ti|tj)===3){const d=sub(vj,vi),t=(w-dot(n,vi))/dot(n,d),x=[vi[0]+d[0]*t,vi[1]+d[1]*t,vi[2]+d[2]*t];f.push(x);b.push(x);}}
    if(f.length>=3)front.push(f);if(b.length>=3)back.push(b);
  }
  function segTri(p,q,a,b,c){
    const d=sub(q,p),e1=sub(b,a),e2=sub(c,a),h=cross(d,e2),det=dot(e1,h);if(Math.abs(det)<1e-14)return false;
    const f=1/det,s=sub(p,a),u=f*dot(s,h);if(u<0||u>1)return false;const qv=cross(s,e1),v=f*dot(d,qv);if(v<0||u+v>1)return false;
    const t=f*dot(e2,qv);return t>=0&&t<=1;
  }
  const triTri=(A,B)=>segTri(A[0],A[1],...B)||segTri(A[1],A[2],...B)||segTri(A[2],A[0],...B)||segTri(B[0],B[1],...A)||segTri(B[1],B[2],...A)||segTri(B[2],B[0],...A);
  const cen=vs=>{let x=0,y=0,z=0;for(const v of vs){x+=v[0];y+=v[1];z+=v[2];}return [x/vs.length,y/vs.length,z/vs.length];};
  function carveOne(S,N){
    const T=(m,t)=>[0,1,2].map(k=>{const i=m.tris[t*3+k]*3;return [m.verts[i],m.verts[i+1],m.verts[i+2]];});
    const nS=S.tris.length/3,nN=N.tris.length/3,nb=bbox(N.verts),e=1e-4;
    /* N üçgenleri için 3B ızgara */
    const G=Math.max(1,Math.ceil(Math.cbrt(nN/2))),cs=nb.size.map(s=>(s||1)/G+1e-9),grid=new Map();
    const ci=(v,k)=>Math.min(G-1,Math.max(0,Math.floor((v-nb.lo[k])/cs[k])));
    const NT=[];for(let t=0;t<nN;t++){const tr=T(N,t);NT.push(tr);
      const lo=[0,1,2].map(k=>ci(Math.min(tr[0][k],tr[1][k],tr[2][k]),k)),hi=[0,1,2].map(k=>ci(Math.max(tr[0][k],tr[1][k],tr[2][k]),k));
      for(let i=lo[0];i<=hi[0];i++)for(let j=lo[1];j<=hi[1];j++)for(let l=lo[2];l<=hi[2];l++){const key=(i*G+j)*G+l;let c=grid.get(key);if(!c)grid.set(key,c=[]);c.push(t);}}
    const sBand=new Map(),nBand=new Map(),stamp=new Int32Array(nN).fill(-1),near=new Uint8Array(nS);
    for(let t=0;t<nS;t++){const tr=T(S,t);let out=false;
      for(let k=0;k<3;k++)if(Math.max(tr[0][k],tr[1][k],tr[2][k])<nb.lo[k]-e||Math.min(tr[0][k],tr[1][k],tr[2][k])>nb.hi[k]+e){out=true;break;}
      if(out)continue;near[t]=1;
      const lo=[0,1,2].map(k=>ci(Math.min(tr[0][k],tr[1][k],tr[2][k]),k)),hi=[0,1,2].map(k=>ci(Math.max(tr[0][k],tr[1][k],tr[2][k]),k));
      for(let i=lo[0];i<=hi[0];i++)for(let j=lo[1];j<=hi[1];j++)for(let l=lo[2];l<=hi[2];l++){const c=grid.get((i*G+j)*G+l);if(!c)continue;
        for(const u of c){if(stamp[u]===t)continue;stamp[u]=t;if(triTri(tr,NT[u])){(sBand.get(t)||sBand.set(t,[]).get(t)).push(u);(nBand.get(u)||nBand.set(u,[]).get(u)).push(t);}}}
    }
    const inS=insideTester(S.verts,S.tris),inN=insideTester(N.verts,N.tris);
    if(!sBand.size){
      if(inS(NT[0][0]))0;                       /* negatif tamamen içeride: oyuk açılacak */
      else if(inN(T(S,0)[0]))return {part:{...S,verts:new Float64Array(0),tris:new Uint32Array(0),paint:null},changed:true};
      else return {part:S,changed:false};       /* tamamen dışarıda: değişiklik yok */
    }
    const map=new Map(),v=[],tr=[],paint=[];
    const id=p=>{const k=p[0]+","+p[1]+","+p[2];let i=map.get(k);if(i===undefined){i=v.length/3;map.set(k,i);v.push(p[0],p[1],p[2]);}return i;};
    const emit=(vs,pc)=>{const ids=vs.map(id);for(let i=1;i<ids.length-1;i++){const a=ids[0],b=ids[i],c=ids[i+1];if(a===b||b===c||a===c)continue;tr.push(a,b,c);paint.push(pc);}};
    const cut=(vs,planes)=>{let ps=[vs];for(const pl of planes){const nx=[];for(const q of ps)csplit(pl,q,nx,nx);ps=nx;}return ps;};
    for(let t=0;t<nS;t++){const vs=T(S,t),pc=S.paint?S.paint[t]:"";
      if(sBand.has(t)){for(const q of cut(vs,sBand.get(t).map(u=>cplane(...NT[u]))))if(!inN(cen(q)))emit(q,"");}
      else if(!near[t]||!inN(cen(vs)))emit(vs,pc);}
    for(let u=0;u<nN;u++){const vs=NT[u];
      const ps=nBand.has(u)?cut(vs,nBand.get(u).map(t=>cplane(...T(S,t)))):[vs];
      for(const q of ps)if(inS(cen(q)))emit(q.slice().reverse(),"");}
    return {part:{...S,verts:Float64Array.from(v),tris:Uint32Array.from(tr),paint:paint.some(Boolean)?paint:null},changed:true};
  }
  /* İçeride mi testi: +z yönünde ışın, xy ızgarasıyla hızlandırılmış; kesişme sayısı tekse içeride. */
  function insideTester(verts,tris){
    const n=tris.length/3,bb=bbox(verts),G=Math.max(1,Math.ceil(Math.sqrt(n/3))),cw=(bb.size[0]||1)/G,ch=(bb.size[1]||1)/G,cells=Array.from({length:G*G},()=>[]);
    const cx=x=>Math.min(G-1,Math.max(0,Math.floor((x-bb.lo[0])/cw))),cy=y=>Math.min(G-1,Math.max(0,Math.floor((y-bb.lo[1])/ch)));
    for(let t=0;t<n;t++){const a=tris[t*3]*3,b=tris[t*3+1]*3,c=tris[t*3+2]*3;
      for(let i=cx(Math.min(verts[a],verts[b],verts[c]));i<=cx(Math.max(verts[a],verts[b],verts[c]));i++)
        for(let j=cy(Math.min(verts[a+1],verts[b+1],verts[c+1]));j<=cy(Math.max(verts[a+1],verts[b+1],verts[c+1]));j++)cells[j*G+i].push(t);}
    return p=>{
      if(p[0]<bb.lo[0]||p[0]>bb.hi[0]||p[1]<bb.lo[1]||p[1]>bb.hi[1]||p[2]>bb.hi[2])return false;
      const x=p[0]+1.37e-6,y=p[1]+0.71e-6;let k=0;
      for(const t of cells[cy(y)*G+cx(x)]){const a=tris[t*3]*3,b=tris[t*3+1]*3,d=tris[t*3+2]*3;
        const x0=verts[a],y0=verts[a+1],x1=verts[b],y1=verts[b+1],x2=verts[d],y2=verts[d+1];
        const den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);if(Math.abs(den)<1e-18)continue;
        const l0=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/den,l1=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/den,l2=1-l0-l1;
        if(l0<0||l1<0||l2<0)continue;if(l0*verts[a+2]+l1*verts[b+2]+l2*verts[d+2]>p[2])k++;}
      return k%2===1;
    };
  }

  /* Örnek: tek düzlemle ikiye kesilmiş beşgen kesitli bir gövde; parça tablaya yatırılmış halde. */
  function prism(poly,z0,z1){
    const o=[],n=poly.length,P=(i,z)=>[poly[i][0],poly[i][1],z];
    for(let i=1;i<n-1;i++){o.push(...P(0,z0),...P(i+1,z0),...P(i,z0));o.push(...P(0,z1),...P(i,z1),...P(i+1,z1));}
    for(let i=0;i<n;i++){const j=(i+1)%n;o.push(...P(i,z0),...P(j,z0),...P(j,z1),...P(i,z0),...P(j,z1),...P(i,z1));}
    return new Float32Array(o);
  }
  function sample(){
    const poly=[[0,0],[26,0],[32,14],[14,26],[-4,12]],I=[1,0,0,0,1,0,0,0,1];
    const lay=(tr,R)=>{const p=apply(tr,{R,t:[0,0,0]}),bb=bbox(p);return apply(p,{R:I,t:[-bb.lo[0],-bb.lo[1],-bb.lo[2]]});};
    const truth=[prism(poly,40,60),prism(poly,0,18)];
    const parts=[lay(truth[0],mm(axisAngle([0,0,1],0.7),axisAngle([1,0,0],Math.PI/2))),lay(truth[1],mm(axisAngle([0,0,1],-1.9),axisAngle([0,1,0],-Math.PI/2)))];
    return {body:prism(poly,18,40),parts,truth};
  }
  /* Orijinal boyayı geri yaz: bölmede parça çıkarılamayacak kadar küçük renk bölgeleri (göz irisi gibi) çevresinin rengine katılır;
     bu, her parça üçgeninin ağırlık merkezine en yakın orijinal üçgenin rengini (rad mm içinde) geri koyar. Kesim kapakları eşleşmez, olduğu gibi kalır. */
  function paintBack(part,meshes,rad,maxArea){
    const V=part.verts,T=part.tris,nt=T.length/3,base=part.extruder||1,oc=new Int32Array(nt),C=new Float32Array(3*nt),N=new Float32Array(3*nt);
    const nrm=(W,Q,t,o,off)=>{const a=3*Q[3*t],b=3*Q[3*t+1],c=3*Q[3*t+2],ux=W[b]-W[a],uy=W[b+1]-W[a+1],uz=W[b+2]-W[a+2],vx=W[c]-W[a],vy=W[c+1]-W[a+1],vz=W[c+2]-W[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz)||1;o[off]=nx/l;o[off+1]=ny/l;o[off+2]=nz/l;};
    for(let t=0;t<nt;t++){const s=part.paint&&part.paint[t];oc[t]=(s&&paintState(s))||base;for(let d=0;d<3;d++)C[3*t+d]=(V[3*T[3*t]+d]+V[3*T[3*t+1]+d]+V[3*T[3*t+2]+d])/3;nrm(V,T,t,N,3*t);}
    /* orijinal renk adaları (köşe paylaşan aynı renkli üçgenler) ve alanları: sadece küçük adalar (iris, göz bebeği) geri gelir;
       büyük bölgelerden kesim kenarına taşan şeritler gelmez */
    const nv0=V.length/3,par=new Int32Array(nt).map((_,i)=>i),fd=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;},vm=new Int32Array(nv0).fill(-1);
    for(let t=0;t<nt;t++)for(let e=0;e<3;e++){const v=T[3*t+e],u=vm[v];if(u>=0&&oc[u]===oc[t])par[fd(t)]=fd(u);else vm[v]=t;}
    const ar=new Float64Array(nt);for(let t=0;t<nt;t++){const a=3*T[3*t],b=3*T[3*t+1],c=3*T[3*t+2],ux=V[b]-V[a],uy=V[b+1]-V[a+1],uz=V[b+2]-V[a+2],vx=V[c]-V[a],vy=V[c+1]-V[a+1],vz=V[c+2]-V[a+2];ar[fd(t)]+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;}
    const detail=new Uint8Array(nt);for(let t=0;t<nt;t++)detail[t]=ar[fd(t)]<(maxArea||30)?1:0;
    const cs=Math.max(0.5,rad*2);let sz=1;while(sz<2*nt)sz<<=1;const mask=sz-1,h3=(i,j,k)=>((Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(k,83492791))>>>0)&mask;
    const cnt=new Int32Array(sz+1),key=new Int32Array(nt);for(let t=0;t<nt;t++){const k=h3(Math.floor(C[3*t]/cs),Math.floor(C[3*t+1]/cs),Math.floor(C[3*t+2]/cs));key[t]=k;cnt[k+1]++;}
    for(let i=0;i<sz;i++)cnt[i+1]+=cnt[i];const fill=cnt.slice(),ord=new Int32Array(nt);for(let t=0;t<nt;t++)ord[fill[key[t]]++]=t;
    const r2=rad*rad;
    const nn=new Float32Array(3);
    return meshes.map(m=>{const W=m.verts,Q=m.tris,n=Q.length/3,old=m.cols?Int32Array.from(m.cols):new Int32Array(n).fill(m.col||base),cols=old.slice(),hit=new Uint8Array(n);
      for(let t=0;t<n;t++){nrm(W,Q,t,nn,0);const x=(W[3*Q[3*t]]+W[3*Q[3*t+1]]+W[3*Q[3*t+2]])/3,y=(W[3*Q[3*t]+1]+W[3*Q[3*t+1]+1]+W[3*Q[3*t+2]+1])/3,z=(W[3*Q[3*t]+2]+W[3*Q[3*t+1]+2]+W[3*Q[3*t+2]+2])/3;
        const i0=Math.floor(x/cs),j0=Math.floor(y/cs),k0=Math.floor(z/cs);let bd=r2,bc=-1,bo=-1;
        for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++)for(let k=k0-1;k<=k0+1;k++){const hk=h3(i,j,k);for(let q=cnt[hk];q<cnt[hk+1];q++){const o=ord[q];if(N[3*o]*nn[0]+N[3*o+1]*nn[1]+N[3*o+2]*nn[2]<0.8)continue;const d=(C[3*o]-x)**2+(C[3*o+1]-y)**2+(C[3*o+2]-z)**2;if(d<bd){bd=d;bc=oc[o];bo=o;}}}
        if(bc>0&&detail[bo]){cols[t]=bc;hit[t]=1;}}
      return cols;});
  }
  /* Birbirine kilitlenen küçük parçalar: renge göre bölmede gözün beyazı ile siyah çerçevesi gibi, biri öbürünün içine gömülü kalan
     küçük parçalar tek tek takılamaz. A, B tarafından her yönde (26 yön) örneklerinin en az frac kadarı engelleniyorsa ve ikisi de küçükse
     (en uzun kenar maxDim altı) tek parçada birleşir: küçültülmemiş halleriyle birleştirilir, ortak kesim yüzleri birbirini götürür,
     renkler boya olarak kalır, aralarındaki pim/delik atılır, sonra bütün parça birlikte küçültülür. */
  function lockMerge(pieces,opt){
    const maxDim=opt.maxDim||25,frac=opt.frac||0.4,n=pieces.length;
    const M=pieces.map(p=>{const raw=p.raw&&p.raw.tris&&p.raw.tris.length===p.tris.length;return {verts:raw?p.raw.verts:p.verts,tris:p.tris};});
    const B=M.map(m=>bbox(m.verts)),small=M.map((_,i)=>Math.max(...B[i].size)<=maxDim);
    const near=(a,b)=>[0,1,2].every(k=>B[a].lo[k]<=B[b].hi[k]+1&&B[b].lo[k]<=B[a].hi[k]+1);
    const D=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){if(!x&&!y&&!z)continue;const l=Math.hypot(x,y,z);D.push([x/l,y/l,z/l]);}
    /* a'nın b tarafından her yöndeki engellenme payının en küçüğü */
    const trapped=(a,b)=>{const lo=[0,1,2].map(k=>Math.min(B[a].lo[k],B[b].lo[k])-1),hi=[0,1,2].map(k=>Math.max(B[a].hi[k],B[b].hi[k])+1),span=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]),s=Math.max(0.12,span/180);
      const nx=Math.ceil((hi[0]-lo[0])/s)+1,ny=Math.ceil((hi[1]-lo[1])/s)+1,nz=Math.ceil((hi[2]-lo[2])/s)+1,G=new Uint8Array(nx*ny*nz);
      const vid=(x,y,z)=>{const i=Math.floor((x-lo[0])/s),j=Math.floor((y-lo[1])/s),k=Math.floor((z-lo[2])/s);return i<0||j<0||k<0||i>=nx||j>=ny||k>=nz?-1:(k*ny+j)*nx+i;};
      [[a,1],[b,2]].forEach(([q,lab])=>{const V=M[q].verts,T=M[q].tris;for(let t=0;t<T.length;t+=3){const A=3*T[t],Bv=3*T[t+1],Cv=3*T[t+2],L=Math.max(Math.hypot(V[A]-V[Bv],V[A+1]-V[Bv+1],V[A+2]-V[Bv+2]),Math.hypot(V[Bv]-V[Cv],V[Bv+1]-V[Cv+1],V[Bv+2]-V[Cv+2]),Math.hypot(V[A]-V[Cv],V[A+1]-V[Cv+1],V[A+2]-V[Cv+2]));
        const m=Math.max(1,Math.ceil(L/(s*0.7)));for(let u=0;u<=m;u++)for(let v=0;v<=m-u;v++){const w1=u/m,w2=v/m,w0=1-w1-w2,id=vid(V[A]*w0+V[Bv]*w1+V[Cv]*w2,V[A+1]*w0+V[Bv+1]*w1+V[Cv+1]*w2,V[A+2]*w0+V[Bv+2]*w1+V[Cv+2]*w2);if(id>=0&&(lab===2||!G[id]))G[id]=lab;}}});
      const V=M[a].verts,nv=V.length/3,st=Math.max(1,Math.floor(nv/300)),maxL=span*1.5;let worst=1;
      for(const d of D){let hit=0,tot=0;for(let i=0;i<nv;i+=st){tot++;const x=V[3*i],y=V[3*i+1],z=V[3*i+2];for(let t=0.75*s;t<maxL;t+=0.8*s){const id=vid(x+d[0]*t,y+d[1]*t,z+d[2]*t);if(id<0)break;if(G[id]===2){hit++;break;}}}
        worst=Math.min(worst,hit/(tot||1));if(worst<frac)return worst;}
      return worst;};
    const par=pieces.map((_,i)=>i),f=x=>{while(par[x]!==x)x=par[x]=par[par[x]];return x;};let merged=0;
    for(let a=0;a<n;a++){if(!small[a])continue;for(let b=0;b<n;b++){if(a===b||!small[b]||!near(a,b)||f(a)===f(b))continue;
      if(trapped(a,b)>=frac||trapped(b,a)>=frac){par[f(a)]=f(b);merged++;}}}
    if(!merged)return {pieces,merged:0};
    const groups=new Map();pieces.forEach((_,i)=>{const r=f(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(i);});
    const out=[];const volOf=m=>{const V=m.verts,T=m.tris;let v=0;for(let t=0;t<T.length;t+=3){const A=3*T[t],Bv=3*T[t+1],Cv=3*T[t+2];v+=V[A]*(V[Bv+1]*V[Cv+2]-V[Bv+2]*V[Cv+1])-V[A+1]*(V[Bv]*V[Cv+2]-V[Bv+2]*V[Cv])+V[A+2]*(V[Bv]*V[Cv+1]-V[Bv+1]*V[Cv]);}return Math.abs(v/6);};
    groups.forEach(ids=>{if(ids.length===1){out.push(pieces[ids[0]]);return;}
      const parts=ids.map(i=>({verts:M[i].verts,tris:M[i].tris,cols:pieces[i].cols||new Int32Array(pieces[i].tris.length/3).fill(pieces[i].col),col:pieces[i].col}));
      const main=ids.reduce((x,y)=>volOf(M[y])>volOf(M[x])?y:x),mg=Unlock.mergeClosed(parts);
      /* aradaki pim ile deliği (aynı bağ numarası) at */
      const pins=ids.flatMap(i=>pieces[i].pins||[]),holes=ids.flatMap(i=>pieces[i].holes||[]),pl=new Set(pins.map(p=>p.link)),hl=new Set(holes.map(p=>p.link));
      const raw={verts:mg.verts,tris:mg.tris};let verts=mg.verts;
      if(opt.fitGap>0){const V=mg.verts,T=mg.tris;let A=0;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];A+=Math.hypot(...cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]))/2;}
        const g=Math.min(opt.fitGap,1.5*volOf(mg)/(A||1)/6);if(g>0.005)verts=shrinkMesh(V,T,g);}
      out.push({...pieces[main],verts,tris:mg.tris,cols:mg.cols,raw,locked:ids.length,pins:pins.filter(p=>p.link==null||!hl.has(p.link)),holes:holes.filter(h=>h.link==null||!pl.has(h.link))});});
    return {pieces:out,merged};
  }
  /* Birbirine değmeyen kabuklar: renge göre bölmeden sonra bir parçanın içinde ana gövdeye değmeyen kabuk (göz, düğme) kalırsa
     ayrı parça yapılır ki tablada havada kalmasın. İçi boşluk kabukları (ters hacim) ana parçada kalır; 0,5 mm³ altı kırıntı atılır.
     Pim ve delikler en yakın kabuğa gider. */
  function shellSplit(m){
    const V=m.verts,T=m.tris,nv=V.length/3,nt=T.length/3,par=new Int32Array(nv).map((_,i)=>i),f=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};
    for(let t=0;t<nt;t++){const a=f(T[3*t]);par[f(T[3*t+1])]=a;par[f(T[3*t+2])]=a;}
    const id=new Map(),lab=new Int32Array(nt);for(let t=0;t<nt;t++){const r=f(T[3*t]);let s=id.get(r);if(s===undefined){s=id.size;id.set(r,s);}lab[t]=s;}
    const n=id.size;if(n<2)return {shells:[{...m}],dropped:0};
    const vol=new Float64Array(n),cnt=new Int32Array(n);
    for(let t=0;t<nt;t++){const A=3*T[3*t],B=3*T[3*t+1],D=3*T[3*t+2];cnt[lab[t]]++;vol[lab[t]]+=(V[A]*(V[B+1]*V[D+2]-V[B+2]*V[D+1])-V[A+1]*(V[B]*V[D+2]-V[B+2]*V[D])+V[A+2]*(V[B]*V[D+1]-V[B+1]*V[D]))/6;}
    let main=0;for(let s=1;s<n;s++)if(vol[s]>vol[main])main=s;
    const grp=new Int32Array(n);let dropped=0;const order=[main];
    for(let s=0;s<n;s++){if(s===main){grp[s]=0;continue;}if(vol[s]<=0){grp[s]=0;continue;}if(vol[s]<0.5){grp[s]=-1;dropped++;continue;}grp[s]=order.length;order.push(s);}
    const out=order.map(()=>({map:new Map(),V:[],T:[],C:m.cols?[]:null}));
    for(let t=0;t<nt;t++){const g=grp[lab[t]];if(g<0)continue;const o=out[g];for(let e=0;e<3;e++){const i=T[3*t+e];let j=o.map.get(i);if(j===undefined){j=o.V.length/3;o.map.set(i,j);o.V.push(V[3*i],V[3*i+1],V[3*i+2]);}o.T.push(j);}if(o.C)o.C.push(m.cols[t]);}
    const shells=out.map((o,k)=>{const verts=Float64Array.from(o.V),c=[0,0,0];for(let i=0;i<verts.length;i+=3)for(let d=0;d<3;d++)c[d]+=verts[i+d]*3/verts.length;
      return {...m,verts,tris:Uint32Array.from(o.T),cols:o.C?Int32Array.from(o.C):m.cols&&null,pins:k?[]:[],holes:[],raw:k?null:m.raw,centroid:k?c:(m.centroid||c),normal:k?[0,0,1]:(m.normal||[0,0,1])};});
    /* pim/delik: ilk köşesine en yakın kabuk */
    const near=x=>{const p=[x.verts[0],x.verts[1],x.verts[2]];let bi=0,bd=Infinity;shells.forEach((s,k)=>{const W=s.verts,st=3*Math.max(1,Math.floor(W.length/3/3000));for(let i=0;i<W.length;i+=st){const d=(W[i]-p[0])**2+(W[i+1]-p[1])**2+(W[i+2]-p[2])**2;if(d<bd){bd=d;bi=k;}}});return bi;};
    (m.pins||[]).forEach(x=>shells[near(x)].pins.push(x));(m.holes||[]).forEach(x=>shells[near(x)].holes.push(x));
    if(m.raw&&shells.length>1)shells[0].raw=null;/* ana kabuk değişti: kesim kaydırma eski ağla çalışamaz */
    return {shells,dropped};
  }
  /* ---- Mesh kontrolü ve onarımı (dilimleyicinin "onarıldı" uyarılarının karşılığı) ----
     Aynı yerdeki köşeler birleştirilir; sıfır alanlı ve tekrar eden üçgenler atılır; komşusuna göre ters dönmüş üçgenler çevrilir;
     içi dışına dönmüş kabuk çevrilir; 0,5 mm³'ten küçük kırıntı kabuklar atılır; açık delikler kapatılır. Boya üçgenle birlikte taşınır. */
  function meshScan(verts,tris){
    const nv=verts.length/3,id=new Int32Array(nv),pm=new Map();let nu=0;
    for(let i=0;i<nv;i++){const k=Math.round(verts[3*i]*1e4)+","+Math.round(verts[3*i+1]*1e4)+","+Math.round(verts[3*i+2]*1e4);let j=pm.get(k);if(j===undefined){j=nu++;pm.set(k,j);}id[i]=j;}
    const P=new Float64Array(nu*3);for(let i=0;i<nv;i++){const j=id[i];P[3*j]=verts[3*i];P[3*j+1]=verts[3*i+1];P[3*j+2]=verts[3*i+2];}
    const nt=tris.length/3,T=new Int32Array(tris.length);for(let i=0;i<tris.length;i++)T[i]=id[tris[i]];
    const keep=new Uint8Array(nt);let degenerate=0,dup=0;const seen=new Map();
    for(let t=0;t<nt;t++){const a=T[3*t],b=T[3*t+1],c=T[3*t+2];
      if(a===b||b===c||a===c){degenerate++;continue;}
      const ux=P[3*b]-P[3*a],uy=P[3*b+1]-P[3*a+1],uz=P[3*b+2]-P[3*a+2],wx=P[3*c]-P[3*a],wy=P[3*c+1]-P[3*a+1],wz=P[3*c+2]-P[3*a+2];
      if(Math.hypot(uy*wz-uz*wy,uz*wx-ux*wz,ux*wy-uy*wx)<1e-10){degenerate++;continue;}
      /* aynı üç köşe: aynı yönlüyse biri atılır; ters yönlüyse ikisi birbirini götürür (iç içe çift duvar) ikisi de atılır */
      const s=[a,b,c].sort((x,y)=>x-y).join(","),par=(a<b)+(b<c)+(c<a)===1;const o=seen.get(s);
      if(o!==undefined){dup++;if(o[1]!==par&&keep[o[0]]){keep[o[0]]=0;dup++;}continue;}seen.set(s,[t,par]);keep[t]=1;}
    return {P,T,nu,nt,keep,degenerate,dup,welded:nv-nu};
  }
  function edgeTable(T,nu,keep){
    const E=new Map();/* anahtar: küçük*nu+büyük → [sayı, yön toplamı, ilk üçgen, ikinci üçgen] */
    for(let t=0;t<T.length/3;t++){if(!keep[t])continue;for(let j=0;j<3;j++){const a=T[3*t+j],b=T[3*t+(j+1)%3],k=a<b?a*nu+b:b*nu+a;let e=E.get(k);if(!e)E.set(k,e=[0,0,-1,-1]);if(e[0]<2)e[2+e[0]]=t;e[0]++;e[1]+=a<b?1:-1;}}
    return E;
  }
  function shellsOf(T,nu,keep){
    const par=new Int32Array(nu).map((_,i)=>i),f=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};
    for(let t=0;t<T.length/3;t++){if(!keep[t])continue;const a=f(T[3*t]);par[f(T[3*t+1])]=a;par[f(T[3*t+2])]=a;}
    const lab=new Int32Array(T.length/3).fill(-1),m=new Map();for(let t=0;t<T.length/3;t++){if(!keep[t])continue;const r=f(T[3*t]);let s=m.get(r);if(s===undefined){s=m.size;m.set(r,s);}lab[t]=s;}
    return {lab,n:m.size};
  }
  function shellVol(P,T,lab,n,keep){const v=new Float64Array(n);
    for(let t=0;t<T.length/3;t++){if(!keep[t])continue;const A=3*T[3*t],B=3*T[3*t+1],D=3*T[3*t+2];
      v[lab[t]]+=(P[A]*(P[B+1]*P[D+2]-P[B+2]*P[D+1])-P[A+1]*(P[B]*P[D+2]-P[B+2]*P[D])+P[A+2]*(P[B]*P[D+1]-P[B+1]*P[D]))/6;}return v;}
  function meshCheck(verts,tris){
    const S=meshScan(verts,tris),E=edgeTable(S.T,S.nu,S.keep);let open=0,nonManifold=0,flipped=0;
    E.forEach(e=>{if(e[0]===1)open++;else if(e[0]>2)nonManifold++;else if(e[1]!==0)flipped++;});
    const sh=shellsOf(S.T,S.nu,S.keep),vol=shellVol(S.P,S.T,sh.lab,sh.n,S.keep);let inverted=0,crumbs=0;
    vol.forEach(v=>{if(Math.abs(v)<0.5&&sh.n>1)crumbs++;else if(v<0)inverted++;});
    const r={open,nonManifold,flipped,degenerate:S.degenerate,duplicate:S.dup,shells:sh.n,inverted,crumbs};
    r.problems=open+nonManifold+flipped+S.degenerate+S.dup+inverted+crumbs;return r;
  }
  function meshRepair(verts,tris,paint){
    const S=meshScan(verts,tris),{P,T,nu,keep}=S,rep={welded:S.welded,degenerate:S.degenerate,duplicate:S.dup,flipped:0,inverted:0,crumbs:0,holes:0,holeTris:0};
    /* kırıntı kabukları at */
    let sh=shellsOf(T,nu,keep),vol=shellVol(P,T,sh.lab,sh.n,keep);
    if(sh.n>1)for(let t=0;t<T.length/3;t++)if(keep[t]&&Math.abs(vol[sh.lab[t]])<0.5){keep[t]=0;}
    vol.forEach(v=>{if(sh.n>1&&Math.abs(v)<0.5)rep.crumbs++;});
    /* komşuya göre yön birliği: iki üçgenli kenarlardan yayılır */
    let E=edgeTable(T,nu,keep);const nt=T.length/3,done=new Uint8Array(nt),flip=t=>{const x=T[3*t+1];T[3*t+1]=T[3*t+2];T[3*t+2]=x;};
    const edgesOf=t=>[0,1,2].map(j=>{const a=T[3*t+j],b=T[3*t+(j+1)%3];return [a,b,a<b?a*nu+b:b*nu+a];});
    for(let s=0;s<nt;s++){if(!keep[s]||done[s])continue;done[s]=1;const q=[s];
      while(q.length){const t=q.pop();for(const [a,b,k] of edgesOf(t)){const e=E.get(k);if(!e||e[0]!==2)continue;const u=e[2]===t?e[3]:e[2];if(u<0||done[u])continue;
        /* komşu aynı kenarı ters yönde (b→a) taşımalı */
        let same=false;for(let j=0;j<3;j++)if(T[3*u+j]===a&&T[3*u+(j+1)%3]===b)same=true;if(same){flip(u);rep.flipped++;}done[u]=1;q.push(u);}}}
    /* deliği kapat: açık kenarlar halka olur, halkanın ortasına bir köşe konur */
    E=edgeTable(T,nu,keep);const nxt=new Map(),bad=new Set();
    for(let t=0;t<nt;t++){if(!keep[t])continue;for(const [a,b,k] of edgesOf(t)){if(E.get(k)[0]!==1)continue;if(nxt.has(b))bad.add(b);nxt.set(b,a);}}
    const PV=Array.from(P),NT=[];const NP=paint?[]:null;
    for(let t=0;t<nt;t++)if(keep[t]){NT.push(T[3*t],T[3*t+1],T[3*t+2]);if(NP)NP.push(paint[t]||"");}
    const used=new Set();
    for(const st of nxt.keys()){if(used.has(st)||bad.has(st))continue;const L=[];let x=st,ok=true;
      while(true){if(used.has(x)||bad.has(x)){ok=false;break;}used.add(x);L.push(x);const y=nxt.get(x);if(y===undefined){ok=false;break;}if(y===st)break;x=y;if(L.length>5000){ok=false;break;}}
      if(!ok||L.length<3)continue;
      if(L.length===3){NT.push(L[0],L[1],L[2]);if(NP)NP.push("");}
      else{const c=[0,0,0];L.forEach(i=>{c[0]+=PV[3*i];c[1]+=PV[3*i+1];c[2]+=PV[3*i+2];});const ci=PV.length/3;PV.push(c[0]/L.length,c[1]/L.length,c[2]/L.length);
        for(let i=0;i<L.length;i++){NT.push(L[i],L[(i+1)%L.length],ci);if(NP)NP.push("");}}
      rep.holes++;rep.holeTris+=L.length;}
    /* içi dışına dönmüş kabuğu çevir */
    const T2=Int32Array.from(NT),P2=Float64Array.from(PV),k2=new Uint8Array(T2.length/3).fill(1),nu2=P2.length/3;
    sh=shellsOf(T2,nu2,k2);vol=shellVol(P2,T2,sh.lab,sh.n,k2);
    for(let t=0;t<T2.length/3;t++)if(vol[sh.lab[t]]<0){const x=T2[3*t+1];T2[3*t+1]=T2[3*t+2];T2[3*t+2]=x;}
    vol.forEach(v=>{if(v<0)rep.inverted++;});
    /* kullanılmayan köşeleri at */
    const map=new Int32Array(nu2).fill(-1),OV=[],OT=new Uint32Array(T2.length);
    for(let i=0;i<T2.length;i++){const v=T2[i];if(map[v]<0){map[v]=OV.length/3;OV.push(P2[3*v],P2[3*v+1],P2[3*v+2]);}OT[i]=map[v];}
    rep.changed=rep.welded>0||rep.degenerate+rep.duplicate+rep.flipped+rep.inverted+rep.crumbs+rep.holes>0;
    return {verts:Float64Array.from(OV),tris:OT,paint:NP,report:rep};
  }
  /* ---- Tablaya yatır: en geniş düz yüzü aşağı bakan duruş ----
     Aday yönler: büyük düz yüz kümelerinin normalleri ve 6 eksen. Her aday için o yönde en alttaki düz yüzün alanı (tabla teması)
     ve 45°'den dik sarkan alan hesaplanır; en çok temas, eşitse en az sarkma kazanır. Döndürme matrisi döner. */
  function layFlat(meshes){
    const bins=new Map();let totA=0;
    for(const m of meshes){const V=m.verts,T=m.tris;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];
      const n=cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]),L=Math.hypot(...n);if(L<1e-12)continue;totA+=L/2;
      const k=Math.round(n[0]/L*20)+","+Math.round(n[1]/L*20)+","+Math.round(n[2]/L*20);let e=bins.get(k);if(!e)bins.set(k,e=[0,0,0,0]);e[0]+=n[0]/2;e[1]+=n[1]/2;e[2]+=n[2]/2;e[3]+=L/2;}}
    const cand=[[0,0,-1],[0,0,1],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]];
    [...bins.values()].sort((x,y)=>y[3]-x[3]).slice(0,24).forEach(e=>{const L=Math.hypot(e[0],e[1],e[2]);if(L>0)cand.push([e[0]/L,e[1]/L,e[2]/L]);});
    let best=null;
    for(const d of cand){let lo=Infinity;for(const m of meshes){const V=m.verts;for(let i=0;i<V.length;i+=3){const h=V[i]*d[0]+V[i+1]*d[1]+V[i+2]*d[2];if(-h<lo)lo=-h;}}
      /* d aşağı: yükseklik -p·d; en alt = lo */
      let contact=0,over=0;
      for(const m of meshes){const V=m.verts,T=m.tris;for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2];
        const n=cross([V[b]-V[a],V[b+1]-V[a+1],V[b+2]-V[a+2]],[V[c]-V[a],V[c+1]-V[a+1],V[c+2]-V[a+2]]),L=Math.hypot(...n);if(L<1e-12)continue;
        const cd=(n[0]*d[0]+n[1]*d[1]+n[2]*d[2])/L;if(cd<0.7071)continue;
        const h=-Math.max(V[a]*d[0]+V[a+1]*d[1]+V[a+2]*d[2],V[b]*d[0]+V[b+1]*d[1]+V[b+2]*d[2],V[c]*d[0]+V[c+1]*d[1]+V[c+2]*d[2]);
        if(cd>0.95&&h-lo<0.4)contact+=L/2;else if(h-lo>0.5)over+=L/2;}}
      const score=contact-0.15*over;if(!best||score>best.score+1e-6*totA)best={d,score,contact,over};}
    const R=rotFromTo(best.d,[0,0,-1]);return {R,contact:best.contact,overhang:best.over};
  }
  /* ---- En çok N renk: tabla dostu bölme ----
     1) Model renklere bölünür, birbirine dokunmayan adacıklar ayrı sayılır.
     2) Küçük parçalar (göz, kaş, düğme) rengine bakmadan en çok değdiği komşuya katılır: havada parça kalmaz.
     3) Kalan parçaların bütün gruplamaları denenir: her grup birbirine değen parçalardan, en çok N renk. Önce kaybolan renk alanı
        (tolerans içinde), sonra az parça, sonra az dikiş (tasarımcı da parçayı en dar yerinden ayırır).
     4) Orijinal model sadece seçilen grupların sınırından bir kez kesilir, orijinal boya geri yazılır; N'yi aşan renk en yakın renge çevrilir. */
  async function budgetSplit(part,opt){
    const maxC=Math.max(1,opt.maxC||4),U=Unlock,OV=part.verts,OT=part.tris,base0=part.extruder||1;
    const colOf=t=>{const s=part.paint&&part.paint[t];return (s&&paintState(s))||base0;};
    const s=await colorSplit(part,{...opt,onPiece:null,fitGap:0});
    const triA=(V,T,t)=>{const p=3*T[3*t],q=3*T[3*t+1],w=3*T[3*t+2];const ux=V[q]-V[p],uy=V[q+1]-V[p+1],uz=V[q+2]-V[p+2],wx=V[w]-V[p],wy=V[w+1]-V[p+1],wz=V[w+2]-V[p+2];return Math.hypot(uy*wz-uz*wy,uz*wx-ux*wz,ux*wy-uy*wx)/2;};
    const vol=g=>{const V=g.verts,T=g.tris;let v=0;for(let t=0;t<T.length;t+=3){const A=3*T[t],B=3*T[t+1],D=3*T[t+2];v+=V[A]*(V[B+1]*V[D+2]-V[B+2]*V[D+1])-V[A+1]*(V[B]*V[D+2]-V[B+2]*V[D])+V[A+2]*(V[B]*V[D+1]-V[B+1]*V[D]);}return Math.abs(v/6);};
    const kf=(V,i)=>Math.round(V[3*i]*1e4)+","+Math.round(V[3*i+1]*1e4)+","+Math.round(V[3*i+2]*1e4),keyOf=(V,T,t)=>[kf(V,T[3*t]),kf(V,T[3*t+1]),kf(V,T[3*t+2])].sort().join("|");
    const origC=new Map();for(let t=0;t<OT.length/3;t++)origC.set(keyOf(OV,OT,t),colOf(t));
    let G=[{verts:s.body.raw?s.body.raw.verts:s.body.verts,tris:s.body.tris,body:true},...s.pieces.map(q=>({verts:q.raw?q.raw.verts:q.verts,tris:q.raw?q.raw.tris:q.tris}))];
    /* bileşenler */
    const comps=g=>{const T=g.tris,nv=g.verts.length/3,par=new Int32Array(nv).map((_,i)=>i),f=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};
      for(let t=0;t<T.length;t+=3){const a=f(T[t]);par[f(T[t+1])]=a;par[f(T[t+2])]=a;}
      const by=new Map();for(let t=0;t<T.length/3;t++){const r0=f(T[3*t]);let l=by.get(r0);if(!l)by.set(r0,l=[]);l.push(t);}
      if(by.size===1)return [g];return [...by.values()].sort((a,b)=>b.length-a.length).map((l,k)=>{const map=new Map(),V=[],TT=[];
        for(const t of l)for(let e=0;e<3;e++){const i=T[3*t+e];let j=map.get(i);if(j===undefined){j=V.length/3;map.set(i,j);V.push(g.verts[3*i],g.verts[3*i+1],g.verts[3*i+2]);}TT.push(j);}
        return {verts:Float64Array.from(V),tris:Uint32Array.from(TT),body:g.body&&k===0};});};
    G=G.flatMap(comps);
    const colArea=g=>{const m=new Map();for(let t=0;t<g.tris.length/3;t++){const c=origC.get(keyOf(g.verts,g.tris,t));if(c)m.set(c,(m.get(c)||0)+triA(g.verts,g.tris,t));}return m;};
    G.forEach(g=>{g.vol=vol(g);g.ca=colArea(g);g.cols=new Int32Array(g.tris.length/3);});
    const merge=(A,B)=>{const M=U.mergeClosed([A,B]);const ca=new Map(A.ca);B.ca.forEach((v,k)=>ca.set(k,(ca.get(k)||0)+v));return {verts:M.verts,tris:M.tris,cols:M.cols,ca,vol:A.vol+B.vol,body:A.body||B.body};};
    let small=0;
    for(let it=0;it<500;it++){const CT=U.contacts(G),big=Math.max(...G.map(g=>g.vol));let best=null;
      for(const c of CT){const sm=Math.min(G[c.a].vol,G[c.b].vol);if(sm>0.03*big)continue;const s0=G[c.a].vol<G[c.b].vol?c.a:c.b;
        const mine=CT.filter(x=>x.a===s0||x.b===s0).sort((x,y)=>y.n-x.n)[0];if(mine!==c)continue;if(!best||sm<best.sm)best={...c,sm};}
      if(!best)break;small++;const g=merge(G[best.a],G[best.b]);G=G.filter((x,i)=>i!==best.a&&i!==best.b);G.push(g);
      if(opt.onStep)await opt.onStep();}
    const CT=U.contacts(G),adj=G.map(()=>new Set());CT.forEach(c=>{adj[c.a].add(c.b);adj[c.b].add(c.a);});const n=G.length;
    const loss=grp=>{const m=new Map();grp.forEach(i=>G[i].ca.forEach((v,k)=>m.set(k,(m.get(k)||0)+v)));const a=[...m.values()].sort((x,y)=>y-x);return a.slice(maxC).reduce((s3,x)=>s3+x,0);};
    const connected=grp=>{const S2=new Set(grp),seen=new Set([grp[0]]),q=[grp[0]];while(q.length){const x=q.pop();for(const y of adj[x])if(S2.has(y)&&!seen.has(y)){seen.add(y);q.push(y);}}return seen.size===grp.length;};
    let bestP=null;const cur=[];let totA=0;G.forEach(g=>g.ca.forEach(v=>totA+=v));const TOL=Math.max(50,0.004*totA);
    const rec=i=>{if(i===n){let L=0;for(const g of cur){if(!connected(g))return;L+=loss(g);}
        const gid=new Int32Array(n);cur.forEach((g,k)=>g.forEach(i2=>gid[i2]=k));let X=0;CT.forEach(c=>{if(gid[c.a]!==gid[c.b])X+=c.n;});
        const key=[L>TOL?L:0,cur.length,X,L];let better=!bestP;if(!better)for(let q=0;q<4;q++){if(key[q]<bestP.k[q]){better=true;break;}if(key[q]>bestP.k[q])break;}if(better)bestP={k:key,p:cur.map(g=>g.slice())};return;}
      for(const g of cur){g.push(i);rec(i+1);g.pop();}cur.push([i]);rec(i+1);cur.pop();};
    if(n<=11)rec(0);else bestP={k:[0,n,0,0],p:G.map((_,i)=>[i])};
    /* gövde grubu ilk: onun etiketi boş kalır, gövde rengi o grubun çoğunluk rengi olur */
    const bodyG=bestP.p.findIndex(grp=>grp.some(i=>G[i].body));if(bodyG>0){const x=bestP.p[bodyG];bestP.p.splice(bodyG,1);bestP.p.unshift(x);}
    const gOf=new Map(),PC=[];
    bestP.p.forEach((grp,gi)=>grp.forEach(i=>{const g=G[i];for(let t=0;t<g.tris.length/3;t++){gOf.set(keyOf(g.verts,g.tris,t),gi);
      if(t%3===0){const a=3*g.tris[3*t],b2=3*g.tris[3*t+1],c=3*g.tris[3*t+2];PC.push([(g.verts[a]+g.verts[b2]+g.verts[c])/3,(g.verts[a+1]+g.verts[b2+1]+g.verts[c+1])/3,(g.verts[a+2]+g.verts[b2+2]+g.verts[c+2])/3,gi]);}}}));
    const cs=0.8,grid=new Map();PC.forEach((p,i)=>{const k=Math.floor(p[0]/cs)+","+Math.floor(p[1]/cs)+","+Math.floor(p[2]/cs);let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(i);});
    const nearG=(x,y,z)=>{const i0=Math.floor(x/cs),j0=Math.floor(y/cs),k0=Math.floor(z/cs);for(let R=1;R<=8;R++){let bi=-1,bd=Infinity;for(let i=i0-R;i<=i0+R;i++)for(let j=j0-R;j<=j0+R;j++)for(let k=k0-R;k<=k0+R;k++){const l=grid.get(i+","+j+","+k);if(!l)continue;for(const q of l){const d=(PC[q][0]-x)**2+(PC[q][1]-y)**2+(PC[q][2]-z)**2;if(d<bd){bd=d;bi=q;}}}if(bi>=0)return PC[bi][3];}return 0;};
    const lab=[];for(let t=0;t<OT.length/3;t++){let g=gOf.get(keyOf(OV,OT,t));if(g===undefined){const a=3*OT[3*t],b2=3*OT[3*t+1],c=3*OT[3*t+2];g=nearG((OV[a]+OV[b2]+OV[c])/3,(OV[a+1]+OV[b2+1]+OV[c+1])/3,(OV[a+2]+OV[b2+2]+OV[c+2])/3);}lab.push(g);}
    const enc=st=>{const o=[];if(st<3)o.push(st<<2);else{o.push(12);let r2=st-3;while(r2>=15){o.push(15);r2-=15;}o.push(r2);}return o.reverse().map(x=>x.toString(16).toUpperCase()).join("");};
    const s2=await colorSplit({verts:OV,tris:OT,paint:lab.map(g=>g?enc(g+1):""),extruder:1},{...opt,minArea:2,unlock:false,onPiece:null,fitGap:0,pinOnBody:true});
    /* orijinal boya geri */
    const cs2=0.6,grid2=new Map(),OC=new Float64Array(OT.length);
    for(let t=0;t<OT.length/3;t++){for(let d=0;d<3;d++)OC[3*t+d]=(OV[3*OT[3*t]+d]+OV[3*OT[3*t+1]+d]+OV[3*OT[3*t+2]+d])/3;
      const k=Math.floor(OC[3*t]/cs2)+","+Math.floor(OC[3*t+1]/cs2)+","+Math.floor(OC[3*t+2]/cs2);let l=grid2.get(k);if(!l)grid2.set(k,l=[]);l.push(t);}
    const nearest=(x,y,z)=>{const i0=Math.floor(x/cs2),j0=Math.floor(y/cs2),k0=Math.floor(z/cs2);for(let R=1;R<=6;R++){let b2=-1,bd=Infinity;for(let i=i0-R;i<=i0+R;i++)for(let j=j0-R;j<=j0+R;j++)for(let k=k0-R;k<=k0+R;k++){const l=grid2.get(i+","+j+","+k);if(!l)continue;for(const t of l){const d=(OC[3*t]-x)**2+(OC[3*t+1]-y)**2+(OC[3*t+2]-z)**2;if(d<bd){bd=d;b2=t;}}}if(b2>=0)return bd<0.09?colOf(b2):-1;}return -1;};
    const hex=(opt.colours||[]).map(h=>[1,3,5].map(i=>parseInt(String(h).slice(i,i+2),16)||0));
    let mapped=0;
    const paintBack=g=>{const V2=g.raw?g.raw.verts:g.verts,T2=g.raw?g.raw.tris:g.tris,nt=T2.length/3,cols=new Int32Array(nt);
      for(let t=0;t<nt;t++){const c=origC.get(keyOf(V2,T2,t));if(c)cols[t]=c;else{const a=3*T2[3*t],b3=3*T2[3*t+1],e=3*T2[3*t+2];cols[t]=nearest((V2[a]+V2[b3]+V2[e])/3,(V2[a+1]+V2[b3+1]+V2[e+1])/3,(V2[a+2]+V2[b3+2]+V2[e+2])/3);}}
      const c2=new Map();cols.forEach(c=>{if(c>0)c2.set(c,(c2.get(c)||0)+1);});const maj=c2.size?[...c2.entries()].sort((a,b)=>b[1]-a[1])[0][0]:base0;for(let t=0;t<nt;t++)if(cols[t]<0)cols[t]=maj;
      const cnt=new Map();cols.forEach(c=>cnt.set(c,(cnt.get(c)||0)+1));let keep=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);const drop=keep.slice(maxC);keep=keep.slice(0,maxC);
      const dist=(a,b)=>hex[a-1]&&hex[b-1]?hex[a-1].reduce((s3,x,i)=>s3+(x-hex[b-1][i])**2,0):Math.abs(a-b)*1e6;
      const map=new Map(drop.map(c=>[c,keep.reduce((b2,k)=>!b2||dist(c,k)<dist(c,b2)?k:b2,null)]));for(let t=0;t<nt;t++)if(map.has(cols[t])){cols[t]=map.get(cols[t]);mapped++;}
      return {cols,col:keep[0]};};
    const bp=paintBack(s2.body);
    const pieces=s2.pieces.map(q=>{const r=paintBack(q);return {...q,cols:r.cols,col:r.col};});
    pieces.forEach(q=>{if(!q.raw)q.raw={verts:q.verts,tris:q.tris};});
    if(opt.fitGap>0)pieces.forEach(q=>{const V=q.verts,T=q.tris;let A=0;for(let t=0;t<T.length/3;t++)A+=triA(V,T,t);const g=Math.min(opt.fitGap,1.5*vol(q)/(A||1)/6);if(g>0.005)q.verts=shrinkMesh(V,T,g);});
    return {base:bp.col,body:{verts:s2.body.verts,tris:s2.body.tris,raw:s2.body.raw,cols:bp.cols,pins:s2.body.pins,holes:s2.body.holes},pieces,
      small,cut:s2.cut,inlay:s2.inlay,unlocked:0,groups:bestP.p.length,mapped,lostArea:bestP.k[3]};
  }
  return {lockMerge,paintBack,shellSplit,meshCheck,meshRepair,layFlat,budgetSplit,shiftCut:(...a)=>Unlock.shiftCut(...a),shrinkMesh,colorSplit,cylMesh,parseSTL,bbox,topology,growRegion,segment,shapeSig,matchScore,fit,joint,jointM,jointPairs,reverse,mul,inv,apply,merge,writeSTL,zipBuild,cat,crc32,sample,parse3MF,build3MF,paintState,remapPaint,orient,weld,soup,insideTester,carveView:(S,N)=>carveOne(S,N).part};
})();
window.Core=Core;
