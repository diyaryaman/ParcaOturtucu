/* Parça Oturtucu: arayüz, 3B görünüm, renge göre bölme, tablalar ve montaj kılavuzu */
(() => {
  const $=id=>document.getElementById(id);
  /* ---- Dil: Türkçe metin anahtardır; İngilizce karşılığı EN tablosunda. {0}, {1} yer tutucudur. ---- */
  const EN=window.PO_EN||{};
  let lang="tr";
  try{lang=localStorage.getItem("po-lang")||"";}catch(_){lang="";}
  if(lang!=="tr"&&lang!=="en")lang=(navigator.language||"tr").toLowerCase().startsWith("tr")?"tr":"en";
  const tr=(s,...a)=>{let o=(lang==="en"&&EN[s])||s;a.forEach((v,i)=>{o=o.split("{"+i+"}").join(v);});return o;};
  const DYN=new Set(["filInfo","palNote","filBtns","filUsed","suggInfo","loadingText","listCount","msg","activeName","selTarget","count","dims","plateFit","filaments","saveNote","partList","tolOut","btnMode","btnLang"]);
  /* Sabit metinler: her metin düğümünün Türkçesini sakla, dile göre yaz. JS'in doldurduğu alanlar (DYN) atlanır. */
  function applyLang(){
    document.documentElement.lang=lang;
    const w=document.createTreeWalker(document.querySelector(".wrap"),NodeFilter.SHOW_TEXT);let n;
    while((n=w.nextNode())){
      let skip=false;for(let e=n.parentElement;e;e=e.parentElement)if(DYN.has(e.id)){skip=true;break;}
      if(skip)continue;
      if(n._tr===undefined)n._tr=n.nodeValue;
      const k=n._tr.trim();if(k)n.nodeValue=n._tr.replace(k,tr(k));
    }
    document.querySelectorAll(".wrap [aria-label]").forEach(e=>{if(e._al===undefined)e._al=e.getAttribute("aria-label");e.setAttribute("aria-label",tr(e._al));});
    document.querySelectorAll(".wrap [title]").forEach(e=>{if(e.closest("#partList,#filBtns,#filaments"))return;if(e._ti===undefined)e._ti=e.getAttribute("title");e.setAttribute("title",tr(e._ti));});
  }
  const r1=v=>Math.round(v*10)/10;
  const fmt=(v,d=1)=>v.toLocaleString(lang==="en"?"en-US":"tr-TR",{minimumFractionDigits:d,maximumFractionDigits:d});
  let lastMsg=["Menüden modellerini yükle.","",[]],lastNote=null;
  const msg=(t,cls="",...a)=>{lastMsg=[t,cls,a];$("msg").textContent=tr(t,...a);$("msg").className="msg "+cls;};
  const note=(t,...a)=>{lastNote=[t,a];$("saveNote").textContent=tr(t,...a);};
  /* Yükleme ekranı: ağır işten önce ekrana çizilsin diye bir kare beklenir. */
  const tick=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  const busy=async(t,...a)=>{$("loadingText").textContent=tr(t,...a);$("loading").hidden=false;await tick();};
  const idle=()=>{$("loading").hidden=true;};
  applyLang();
  if(!window.THREE||!THREE.OrbitControls){msg("3B görüntüleyici yüklenemedi. Sayfayı yenile.","warn");return;}

  const canvas=$("cv"),renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,0.1,5000);
  camera.up.set(0,0,1);scene.add(camera);
  /* Işık toplamı 1'i geçmesin: yoksa beyaz ve açık renkli yüzeyler tamamen beyaza patlar, şekil ve renk sınırları kaybolur.
     Ortam ışığı az, yandan gelen ana ışık güçlü: girintiler ve yan yüzler gölgeli kalır. */
  scene.add(new THREE.HemisphereLight(0xffffff,0x3a4148,0.38));
  const key=new THREE.DirectionalLight(0xffffff,0.72);key.position.set(0.7,0.9,0.8);camera.add(key);camera.add(key.target);key.target.position.set(0,0,-1);
  const fill=new THREE.DirectionalLight(0xdfe8f0,0.2);fill.position.set(-0.9,-0.2,0.3);camera.add(fill);camera.add(fill.target);fill.target.position.set(0,0,-1);
  const controls=new THREE.OrbitControls(camera,canvas);controls.enableDamping=false;
  const matBody=new THREE.MeshStandardMaterial({flatShading:true,side:THREE.DoubleSide,roughness:.85,metalness:0});
  const matPart=matBody.clone(),matIdle=matBody.clone(),matColor=matBody.clone();matColor.vertexColors=true;matColor.color.set(0xe6e6e6);
  const matColorSel=matColor.clone();matColorSel.emissiveIntensity=0.3;
  const matSugg=new THREE.MeshBasicMaterial({color:0x33d6a6,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const matSugg2=new THREE.MeshBasicMaterial({color:0x33d6a6,transparent:true,opacity:0.45,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const matGhost=new THREE.MeshStandardMaterial({color:0x9aa3a8,transparent:true,opacity:0.22,depthWrite:false,side:THREE.DoubleSide,roughness:1,metalness:0});
  const matPick=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  let grid=null,canSave=false,dl=null,defDepth=0.1,mode="face",reveal=false;
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener("change",render);

  const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function theme(){
    matBody.color.set(css("--body-mesh"));matPart.color.set(css("--part-mesh"));matIdle.color.set(css("--part-idle"));matPick.color.set(css("--pick"));matColorSel.emissive.set(css("--pick"));
    renderer.setClearColor(new THREE.Color(css("--view")),1);buildGrid(true);render();
  }
  function resize(){
    const r=canvas.parentElement.getBoundingClientRect();if(!r.width||!r.height)return;
    renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();render();
  }
  new ResizeObserver(resize).observe(canvas.parentElement);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change",theme);
  new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});

  /* Durum: her model bir düğüm; src = parçaları (köşe, üçgen, boya, filament). Oturan model, oturduğunun çocuğu olur.
     target = ilk tıkta seçilen yüzey; ikinci tıkta kullanılır ve silinir. */
  const ID={R:[1,0,0,0,1,0,0,0,1],t:[0,0,0]};
  const S={body:null,parts:[],target:null,active:null};
  /* Filament listesi dosyaya aittir: her model kendi dosyasının renklerini taşır. Çıktıda birleşen gruptaki ilk renkli modelinki kullanılır. */
  /* Ortak filament listesi: ilk yüklenen 3MF'ten gelir, sonra düzenlenebilir. Bütün modeller aynı diziyi paylaşır (yerinde değiştirilir).
     palOrigin: her rengin kaynak dosyadaki sırası (-1 = sonradan eklendi); yazıcı ayarlarını taşırken dizileri buna göre düzenler. */
  S.pal=[];S.palOrigin=[];S.project=null;
  const palSrc=()=>S.pal.length?{colours:S.pal,project:S.project}:null;
  const resetPal=()=>{S.pal.length=0;S.palOrigin.length=0;S.project=null;};
  const all=()=>S.body?[S.body,...S.parts]:[...S.parts];
  const rootOf=p=>{while(p.parent)p=p.parent;return p;};
  const world=p=>p.parent?Core.mul(world(p.parent),Core.jointM(p.joint)):{R:ID.R,t:p.off};
  const tol=()=>+$("tol").value;
  const srcBox=src=>{const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    src.parts.forEach(p=>{for(let i=0;i<p.verts.length;i++){const k=i%3,v=p.verts[i];if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}});return {lo,hi,diag:Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])};};
  const cloneSrc=src=>({...src,parts:src.parts.map(p=>({...p,verts:Float64Array.from(p.verts)}))});
  /* Katı parçalar görünür ve tıklanır. Negatif, değiştirici ve destek parçaları yarı saydam hayalet olarak çizilir, tıklanmaz, ama dosyaya türüyle yazılır. */
  const isSolid=p=>!p.subtype||p.subtype==="normal_part";
  const solidParts=src=>{const s=src.parts.filter(isSolid);return s.length?s:src.parts;};
  /* Ekranda görünen ve tıklanan ağ. Negatif parça varsa katı parçalardan ekranda oyulur (oyuk duvarlarıyla birlikte).
     Sadece görünüm ve tıklama içindir; dosyaya parçalar aynen yazılır, oymayı dilimleyici yapar. */
  function displayMesh(src){
    const neg=src.parts.filter(p=>p.subtype==="negative_part");
    let shown=solidParts(src);
    if(neg.length)shown=shown.map(p=>{let cur=p;for(const N of neg){try{cur=Core.carveView(cur,N);}catch(_){}}return cur;}).filter(p=>p.tris.length);
    let n=0;shown.forEach(p=>n+=p.tris.length/3);
    const vs=new Float32Array(n*9),cs=new Float32Array(n*9),c=new THREE.Color();let k=0;
    const colourOf=f=>{const hex=src.colours&&src.colours[f-1];c.set(hex?hex.slice(0,7):"#9aa3a8");
      /* Sadece ekranda: siyaha yakın filamentleri biraz aç ki şekli seçilsin. Dosyaya gerçek renk yazılır. */
      const lum=0.2126*c.r+0.7152*c.g+0.0722*c.b;if(lum<0.16){const d=(0.16-lum)/0.16*0.2;c.r+=d;c.g+=d*1.05;c.b+=d*1.15;}return [c.r,c.g,c.b];};
    shown.forEach(p=>{for(let t=0;t<p.tris.length/3;t++){const rgb=colourOf((p.paint&&ps(p.paint[t]))||p.extruder);
      for(let j=0;j<3;j++){const i=p.tris[t*3+j]*3;vs[k]=p.verts[i];vs[k+1]=p.verts[i+1];vs[k+2]=p.verts[i+2];cs[k]=rgb[0];cs[k+1]=rgb[1];cs[k+2]=rgb[2];k+=3;}}});
    return {pos:vs,col:cs};
  }
  function mkItem(src,isBody){
    const dm=displayMesh(src),or=Core.orient(dm.pos),pos=or.pos,g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(pos,3));
    if(src.colored)g.setAttribute("color",new THREE.BufferAttribute(dm.col,3));
    g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,src.colored?matColor:isBody?matBody:matIdle);mesh.matrixAutoUpdate=false;scene.add(mesh);
    const ghosts=src.parts.filter(p=>!isSolid(p)&&p.subtype!=="negative_part");
    if(ghosts.length&&ghosts.length<src.parts.length){const gg=new THREE.BufferGeometry();gg.setAttribute("position",new THREE.BufferAttribute(Core.soup(ghosts),3));gg.computeVertexNormals();
      const gm=new THREE.Mesh(gg,matGhost);gm.raycast=()=>{};mesh.add(gm);}
    const it={src,pos,name:src.name,isBody,topo:Core.topology(pos),mesh,parent:null,joint:null,fit:null,off:[0,0,0]};mesh.userData.item=it;return it;
  }
  function drop(mesh){if(!mesh)return;if(mesh.parent)mesh.parent.remove(mesh);mesh.geometry.dispose();(mesh.children||[]).forEach(c=>{if(c.geometry&&c.material===matGhost)c.geometry.dispose();});}
  function clearSugg(){(S.sugg||[]).forEach(s=>drop(s.hl));S.sugg=[];}
  function clearTarget(){if(S.target){drop(S.target.hl);S.target=null;}clearSugg();}
  /* Öneri: seçilen yüzeye alanı ve dış hattı en çok benzeyen yüzeyler, başka modellerde. En iyisi koyu, sonraki dördü açık yeşil. */
  const segCache=new WeakMap();
  function regionsOf(it){const k=tol();let c=segCache.get(it);if(!c||c.tol!==k){c={tol:k,list:Core.segment(it.pos,it.topo,k)};segCache.set(it,c);}return c.list;}
  function suggest(it,reg){
    clearSugg();const sig=Core.shapeSig(reg),root=rootOf(it),cands=[];
    for(const o of all()){if(rootOf(o)===root)continue;
      const near=regionsOf(o).filter(r=>r.area>reg.area*0.5&&r.area<reg.area*2).sort((a,b)=>Math.abs(Math.log(a.area/reg.area))-Math.abs(Math.log(b.area/reg.area))).slice(0,40);
      for(const r of near){const g=Core.growRegion(o.pos,o.topo,r.seed,tol());if(!g||g.area<reg.area*0.5||g.area>reg.area*2)continue;
        cands.push({item:o,region:g,seed:r.seed,score:Core.matchScore(reg,sig,g,Core.shapeSig(g))});}}
    cands.sort((a,b)=>a.score-b.score);
    S.sugg=cands.filter(c=>c.score<0.6).slice(0,5);
    S.sugg.forEach((s,i)=>{const p=new Float32Array(s.region.tris.length*9);s.region.tris.forEach((t,j)=>p.set(s.item.pos.subarray(t*9,t*9+9),j*9));
      const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(p,3));s.hl=new THREE.Mesh(g,i?matSugg2:matSugg);s.hl.raycast=()=>{};s.item.mesh.add(s.hl);});
  }
  function setTarget(it,reg,seed){
    clearTarget();
    const p=new Float32Array(reg.tris.length*9);reg.tris.forEach((t,i)=>p.set(it.pos.subarray(t*9,t*9+9),i*9));
    const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(p,3));
    const hl=new THREE.Mesh(g,matPick);hl.raycast=()=>{};it.mesh.add(hl);
    S.target={item:it,region:reg,seed,hl};
  }
  function detach(p){p.parent=null;p.joint=null;p.fit=null;}
  function removeItem(p){
    if(S.target&&S.target.item===p)clearTarget();
    all().forEach(c=>{if(c.parent===p)detach(c);});detach(p);scene.remove(p.mesh);if(S.active===p)S.active=null;
    if(p.isBody)S.body=null;else S.parts.splice(S.parts.indexOf(p),1);
  }
  /* Ana model yok: bütün modeller eşittir. Tabla z=0'da sabit durur; her grubun (tek model de olsa) en alt noktası tablaya oturur.
     Altına parça eklenince grup yukarı kalkar, alttaki parça çıkınca iner. */
  S.plateZ=0;
  /* Izgaranın ve dizmenin merkezi: en çok parçası olan (eşitse en büyük) grup. */
  function anchorRoot(){let best=null,bn=-1,bd=-1;
    all().forEach(p=>{if(p.parent)return;const g=group(p),n=g.length,d=boxOf(g).getSize(new THREE.Vector3()).length();if(n>bn||(n===bn&&d>bd)){best=p;bn=n;bd=d;}});return best;}
  /* Modelin döndürülmüş halinin sınırları, dönüşe göre önbellekte: kaydırma, gömme ve yana/dikey ayar dönüşü değiştirmediği için
     milyonlarca köşe yeniden taranmaz (büyük modellerde her ayarda takılmanın sebebi buydu). */
  function rext(it){const R=world(it).R,k=R.join(",");
    if(it._rk!==k){const p=it.pos,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<p.length;i+=3){const x=p[i],y=p[i+1],z=p[i+2];for(let r=0;r<3;r++){const v=R[3*r]*x+R[3*r+1]*y+R[3*r+2]*z;if(v<lo[r])lo[r]=v;if(v>hi[r])hi[r]=v;}}
      it._rk=k;it._re={lo,hi};}
    return it._re;}
  function minZ(it){return rext(it).lo[2]+world(it).t[2];}
  function settle(it){
    if(!it||!all().includes(it))return;const root=rootOf(it),g=group(root);
    let m=Infinity;g.forEach(x=>{m=Math.min(m,minZ(x));});if(!Number.isFinite(m))return;
    root.off=[root.off[0],root.off[1],root.off[2]+S.plateZ-m];placeAll();
  }
  let settleT=0;const settleLater=it=>{clearTimeout(settleT);settleT=setTimeout(()=>{settle(it);refresh();},250);};
  function addPart(src){
    /* Yeni modeli tablaya (z=0) koy; yerleşimi sonra arrange yapar. */
    const bb=srcBox(src);
    let x=0;S.parts.forEach(p=>{if(!p.parent)x=Math.max(x,p.topo.bb.hi[0]);});
    const t=[x+10-bb.lo[0],-(bb.lo[1]+bb.hi[1])/2,S.plateZ-bb.lo[2]];
    src.parts.forEach(p=>{for(let i=0;i<p.verts.length;i++)p.verts[i]+=t[i%3];});
    if(src.asm)src.asm=Core.mul(src.asm,{R:[1,0,0,0,1,0,0,0,1],t:[-t[0],-t[1],-t[2]]});
    const p=mkItem(src,false);S.parts.push(p);return p;
  }
  /* Tıklanan model grubunun kökü değilse, bağlantıları ters çevirip onu kök yap. */
  function reroot(p){
    let prev=null,prevJ=null,cur=p;
    while(cur){const np=cur.parent,nj=cur.joint;cur.parent=prev;cur.joint=prevJ;cur.fit=null;prevJ=nj?Core.reverse(nj):null;prev=cur;cur=np;}
  }
  /* Seçilen iki yüzeyin pürüzlerine (kabartma, girinti, eğrilik) göre ince oturtma: iki yüzey dümdüz kabul edilmez,
     parçanın seçili yüzeyindeki noktalar karşı yüzeye nokta-düzlem ICP ile oturtulur. Açı, kaydırma ve EĞİM birlikte ayarlanır. */
  function regionFit(it,ra,tg,rt){
    const j0=it.joint;if(!j0)return null;const dep=j0.depth;it.joint={...j0,depth:0};placeAll();
    const Wt=world(tg),Wi0=world(it),tp=tg.pos,ip=it.pos,A=Math.sqrt(rt.area||1);
    const tr=(M,p,i)=>[M.R[0]*p[i]+M.R[1]*p[i+1]+M.R[2]*p[i+2]+M.t[0],M.R[3]*p[i]+M.R[4]*p[i+1]+M.R[5]*p[i+2]+M.t[1],M.R[6]*p[i]+M.R[7]*p[i+1]+M.R[8]*p[i+2]+M.t[2]];
    /* hedef yüzeyin üçgenleri (dünyada) + ızgara */
    const cs=Math.max(0.5,A/40),K=1<<17,key=(x,y,z)=>(x*K+y)*K+z,grid=new Map(),n=rt.tris.length,D=new Float64Array(n*16);let lo=[Infinity,Infinity,Infinity];
    const P3=Array.from(rt.tris,t=>[tr(Wt,tp,t*9),tr(Wt,tp,t*9+3),tr(Wt,tp,t*9+6)]);P3.forEach(q=>q.forEach(v=>{for(let k=0;k<3;k++)lo[k]=Math.min(lo[k],v[k]);}));lo=lo.map(x=>x-A);
    P3.forEach((q,t)=>{const o=16*t,[a,b,c]=q;for(let k=0;k<3;k++){D[o+k]=a[k];D[o+3+k]=b[k];D[o+6+k]=c[k];D[o+9+k]=(a[k]+b[k]+c[k])/3;}
      D[o+12]=Math.sqrt(Math.max(...q.map(v=>(v[0]-D[o+9])**2+(v[1]-D[o+10])**2+(v[2]-D[o+11])**2)));
      const e1=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],e2=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],nn=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],L=Math.hypot(...nn)||1;D[o+13]=nn[0]/L;D[o+14]=nn[1]/L;D[o+15]=nn[2]/L;
      const l=[0,1,2].map(k=>Math.floor((Math.min(a[k],b[k],c[k])-lo[k])/cs)),h=[0,1,2].map(k=>Math.floor((Math.max(a[k],b[k],c[k])-lo[k])/cs));
      for(let x=l[0];x<=h[0];x++)for(let y=l[1];y<=h[1];y++)for(let z=l[2];z<=h[2];z++){const k=key(x,y,z);let g=grid.get(k);if(!g)grid.set(k,g=[]);g.push(t);}});
    /* parçanın seçili yüzeyinden örnek noktalar (yerel) */
    const st=Math.max(1,Math.floor(ra.tris.length/2000)),loc=[];for(let j=0;j<ra.tris.length;j+=st){const i=ra.tris[j]*9;loc.push([(ip[i]+ip[i+3]+ip[i+6])/3,(ip[i+1]+ip[i+4]+ip[i+7])/3,(ip[i+2]+ip[i+5]+ip[i+8])/3]);}
    let Delta={R:[1,0,0,0,1,0,0,0,1],t:[0,0,0]},R=Math.max(2,0.15*A),first=null,lastE=null;
    const ring=Math.ceil(R/cs);
    const pairs=()=>{const M=Core.mul(Delta,Wi0),out=[];
      for(const s of loc){const p=tr(M,s,0),c=[0,1,2].map(k=>Math.floor((p[k]-lo[k])/cs));let best=R*R,bt=-1,bq=null;const rr=Math.min(ring,Math.ceil(R/cs));
        for(let a=-rr;a<=rr;a++)for(let b=-rr;b<=rr;b++)for(let d=-rr;d<=rr;d++){const g=grid.get(key(c[0]+a,c[1]+b,c[2]+d));if(!g)continue;
          for(const t of g){const o=16*t;if(Math.sqrt((p[0]-D[o+9])**2+(p[1]-D[o+10])**2+(p[2]-D[o+11])**2)-D[o+12]>Math.sqrt(best))continue;cpt(p[0],p[1],p[2],D,o);
            const dd=(SC[0]-p[0])**2+(SC[1]-p[1])**2+(SC[2]-p[2])**2;if(dd<best){best=dd;bt=t;bq=[SC[0],SC[1],SC[2]];}}}
        if(bt>=0)out.push([p,bq,[D[16*bt+13],D[16*bt+14],D[16*bt+15]]]);}
      return out;};
    for(let iter=0;iter<30;iter++){
      let P=pairs();if(P.length<12)break;
      const es=P.map(([p,q,nn])=>Math.abs((p[0]-q[0])*nn[0]+(p[1]-q[1])*nn[1]+(p[2]-q[2])*nn[2])).sort((a,b)=>a-b),med=es[es.length>>1];
      P=P.filter(([p,q,nn])=>Math.abs((p[0]-q[0])*nn[0]+(p[1]-q[1])*nn[1]+(p[2]-q[2])*nn[2])<=Math.max(0.05,3*med));
      const err=Math.sqrt(P.reduce((s,[p,q,nn])=>s+((p[0]-q[0])*nn[0]+(p[1]-q[1])*nn[1]+(p[2]-q[2])*nn[2])**2,0)/P.length);if(first===null)first=err;
      const c0=[0,1,2].map(k=>P.reduce((s,x)=>s+x[0][k],0)/P.length),Mx=Array.from({length:6},()=>new Float64Array(7));
      for(const [p,q,nn] of P){const x=[p[0]-c0[0],p[1]-c0[1],p[2]-c0[2]],row=[x[1]*nn[2]-x[2]*nn[1],x[2]*nn[0]-x[0]*nn[2],x[0]*nn[1]-x[1]*nn[0],nn[0],nn[1],nn[2]],bb=-((p[0]-q[0])*nn[0]+(p[1]-q[1])*nn[1]+(p[2]-q[2])*nn[2]);
        for(let i=0;i<6;i++){for(let k=0;k<6;k++)Mx[i][k]+=row[i]*row[k];Mx[i][6]+=row[i]*bb;}}
      const tr0=Mx[0][0]+Mx[1][1]+Mx[2][2]+Mx[3][3]+Mx[4][4]+Mx[5][5];for(let i=0;i<6;i++)Mx[i][i]+=1e-5*tr0+1e-9;
      for(let i=0;i<6;i++){let m=i;for(let k=i+1;k<6;k++)if(Math.abs(Mx[k][i])>Math.abs(Mx[m][i]))m=k;[Mx[i],Mx[m]]=[Mx[m],Mx[i]];for(let k=i+1;k<6;k++){const f=Mx[k][i]/Mx[i][i];for(let q=i;q<7;q++)Mx[k][q]-=f*Mx[i][q];}}
      const x=new Float64Array(6);for(let i=5;i>=0;i--){let s=Mx[i][6];for(let k=i+1;k<6;k++)s-=Mx[i][k]*x[k];x[i]=s/Mx[i][i];}
      let w=[x[0],x[1],x[2]],ang=Math.hypot(...w),tt=[x[3],x[4],x[5]];const maxA=3*Math.PI/180;if(ang>maxA){w=w.map(v=>v*maxA/ang);ang=maxA;}const tl=Math.hypot(...tt);if(tl>R/2)tt=tt.map(v=>v*R/2/tl);
      const ax=ang>1e-12?w.map(v=>v/ang):[1,0,0],ca=Math.cos(ang),sa=Math.sin(ang),[ux,uy,uz]=ax;
      const Rr=[ca+ux*ux*(1-ca),ux*uy*(1-ca)-uz*sa,ux*uz*(1-ca)+uy*sa,uy*ux*(1-ca)+uz*sa,ca+uy*uy*(1-ca),uy*uz*(1-ca)-ux*sa,uz*ux*(1-ca)-uy*sa,uz*uy*(1-ca)+ux*sa,ca+uz*uz*(1-ca)];
      const nd=Core.mul({R:Rr,t:[0,1,2].map(k=>c0[k]+tt[k]-(Rr[3*k]*c0[0]+Rr[3*k+1]*c0[1]+Rr[3*k+2]*c0[2]))},Delta);
      const rot=Math.acos(Math.max(-1,Math.min(1,(nd.R[0]+nd.R[4]+nd.R[8]-1)/2)))*180/Math.PI;if(rot>25)break;
      Delta=nd;lastE=err;R=Math.max(0.6,Math.min(R,4*err+0.3));if(ang<1e-6&&tl<1e-5)break;}
    if(first===null){it.joint=j0;placeAll();return null;}
    {const P=pairs();if(P.length)lastE=Math.sqrt(P.reduce((s,[p,q,nn])=>s+Math.min(R*R,((p[0]-q[0])*nn[0]+(p[1]-q[1])*nn[1]+(p[2]-q[2])*nn[2])**2),0)/P.length);}
    const Wp=world(it.parent),Jn=Core.mul(ginv(Wp),Core.mul(Delta,Wi0));
    it.joint={...it.joint,R:Jn.R,t:Jn.t,spin:0,tiltA:0,tiltB:0,du:0,dv:0,depth:dep};placeAll();
    return {before:first,after:lastE};
  }
  function mount(tgt,mov,refine=true){
    reroot(mov.item);
    const f=Core.fit(tgt.region,mov.region);
    mov.item.parent=tgt.item;mov.item.joint=Core.joint(f,tgt.region,mov.region,defDepth,tgt.item.pos,mov.item.pos);mov.item.fit=f;S.active=mov.item;
    mov.item.joint.pairs=[{ra:tgt.region,rb:mov.region}];
    const A=mov.item.name,B=tgt.item.name;
    if(f.areaRatio<0.8||f.areaRatio>1.25)msg("{0} → {1}. Oturdu ama iki yüzeyin alanı farklı. Doğru yüzeyleri seçtiğini kontrol et.","warn",A,B);
    else if(f.ambiguous)msg("{0} → {1}. Oturdu. Bu yüzey birden fazla açıda uyuyor; açıyı İnce ayar panelinden seç.","warn",A,B);
    else if(f.rms>0.04*f.scale)msg("{0} → {1}. Oturdu ama kenarlar tam örtüşmüyor. Açıyı ve kaydırmayı elle düzelt.","warn",A,B);
    else msg("{0} → {1}. Oturdu.","ok",A,B);
    if(refine){let r=null;try{r=regionFit(mov.item,mov.region,tgt.item,tgt.region);}catch(_){r=null;}
      if(r&&r.after<r.before*0.9)msg("{0} → {1}. Oturdu; iki yüzeyin pürüzlerine göre açı, kaydırma ve eğim ince ayarlandı (ortalama sapma {2} mm → {3} mm).",r.after<0.3?"ok":"warn",A,B,fmt(r.before,2),fmt(r.after,2));}
  }
  /* Zaten birbirine oturmuş iki model arasında yeni bir çift: o bağlantıya ek nokta olur, parça bütün noktalara göre yeniden oturur. */
  function addPair(child,ra,rb){
    const j=child.joint,pairs=(j.pairs||[]).concat([{ra,rb}]),r=Core.jointPairs(pairs,j.depth);
    child.joint=r.joint;S.active=child;
    msg("{0} → {1}: {2} noktayla oturdu, noktalar ortalama {3} mm içinde.",r.rms>0.5?"warn":"ok",child.name,child.parent.name,pairs.length,fmt(r.rms,2));
  }
  function placeAll(){
    all().forEach(p=>{
      const M=world(p),m=p.mesh.matrix;
      m.set(M.R[0],M.R[1],M.R[2],M.t[0],M.R[3],M.R[4],M.R[5],M.t[1],M.R[6],M.R[7],M.R[8],M.t[2],0,0,0,1);p.mesh.updateMatrixWorld(true);
      p.mesh.material=p.src.colored?(p===S.active?matColorSel:matColor):p===S.active?matPart:p.isBody?matBody:matIdle;
    });
  }
  const group=it=>{const r=rootOf(it);return all().filter(p=>rootOf(p)===r);};
  const boxOf=items=>{const b=new THREE.Box3();items.forEach(m=>{m.mesh.updateMatrixWorld(true);b.expandByObject(m.mesh);});return b;};
  const sizeOf=it=>boxOf(group(it)).getSize(new THREE.Vector3()).length();
  /* Çıktıya girenler: birbirine oturmuş modellerden oluşan grup. Birden fazla grup varsa son ayarlananın grubu. */
  function joined(){
    /* Tek gövde yapılmış model tek başına da indirilebilir. */
    const ready=g=>g.length>1||(g.length===1&&g[0].src.fused);
    if(S.active&&all().includes(S.active)&&ready(group(S.active)))return group(S.active);
    const roots=all().filter(p=>!p.parent).map(group).filter(ready);
    return roots.sort((a,b)=>b.length-a.length)[0]||[];
  }
  /* Çıktı parçaları: her modelin her parçası, son konumuna taşınmış köşelerle; boya ve filament aynen. */
  /* İndirilecek modeller: birleşmiş bir grup varsa o; hiçbir şey yapılmadıysa tabladaki bütün modeller (her biri ayrı nesne). */
  /* İndirilecek modeller: tabladaki hepsi. Birleşik her grup tek nesne, birleşmemiş her model kendi nesnesi olur. */
  function exportList(){const a=all(),nj=a.filter(p=>{const g=group(p);return g.length>1||(g.length===1&&g[0].src.fused);}).length;return {list:a,all:a.length>0&&!nj,joinedCount:nj};}
  function exportParts(){
    const {list:js,all:whole}=exportList();if(!js.length)return null;
    /* Ayrı nesne modunda her model kendi nesnesi olur. Tek nesne modunda pim delikleri yazılmaz (parçalar zaten birleşir, delik pimi de oyar).
       Birleşen yokken modeller hep ayrı nesne iner: üst üste binen modeller tek nesnede birbirine karışmasın. */
    const sep=$("sepObjects").checked||whole,out=[],gid=new Map();
    js.forEach((it,oi)=>{const M=world(it),g=group(it),inGroup=g.length>1;
      /* nesne numarası: ayrı nesne modunda her model; değilse birleşik grup tek nesne (grubun ilk modelinin numarası) */
      let obj=oi,objName=it.name;if(!sep&&inGroup){const k=g[0];if(!gid.has(k))gid.set(k,oi);obj=gid.get(k);objName=g[0].name;}
      it.src.parts.forEach(p=>{if(!sep&&inGroup&&p.connector&&p.subtype==="negative_part")return;
      out.push({name:p.name,verts:Core.apply(p.verts,M,Float64Array),tris:p.tris,paint:p.paint,extruder:p.extruder,subtype:p.subtype,extra:p.extra,obj,objName});});});
    return out;
  }
  function output(){
    const ex=exportList(),js=ex.list,a=S.active,ok=js.length>0;
    $("btnSave").disabled=!ok||!canSave;$("btnSave3mf").disabled=!ok||!canSave;
    const tun=!!(a&&a.joint);$("btnDetach").disabled=!tun;$("btnDelSel").disabled=!a;$("btnCopySel").disabled=!a;$("btnAssemble").hidden=asmItems().length<2;$("btnSplit").disabled=!a||!!a.parent;$("btnFuse").disabled=!a||group(a).length<2;$("btnGap").disabled=!a||group(a).length<2;$("btnSnug").disabled=!a||!a.parent;$("btnColorSplit").disabled=!a||!colourCount(a);$("btnMesh").disabled=!a;$("btnCutIn").disabled=$("btnCutOut").disabled=!(a&&a.split&&a.split.role==="piece");$("btnAuto").disabled=!a||all().length<2;
    ["spin","spinNum","tiltA","tiltB","depth","du","dv"].forEach(id=>{$(id).disabled=!tun;});
    document.querySelectorAll("[data-spin]").forEach(b=>{b.disabled=!tun;});
    $("count").textContent=all().length?(ex.all?tr("Birleşen yok; {0} model ayrı nesne olarak inecek",js.length):tr("{0} model tek 3MF'te inecek ({1} tanesi birleşik grupta)",js.length,ex.joinedCount)):"–";
    renderPalette();
    const usedIn=ok?js:(a?group(a):[]),used=usedIn.length?usedFilaments(usedIn):[],fmax=+$("maxFil").value||4,fu=$("filUsed");
    fu.textContent=used.length?tr("{0} filament: {1}",used.length,used.join(", ")):"–";
    fu.className=used.length>fmax?"filwarn":"";if(used.length>fmax)fu.textContent+=" · "+tr("makinen en çok {0} basıyor; bir parçayı mevcut bir filamente al",fmax);
    if(!ok){$("dims").textContent="–";$("plateFit").textContent="–";return;}
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    js.forEach(p=>{const e=rext(p),t=world(p).t;for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],e.lo[k]+t[k]);hi[k]=Math.max(hi[k],e.hi[k]+t[k]);}});
    const sz=[0,1,2].map(k=>hi[k]-lo[k]),plate=+$("plate").value||256,mx=Math.max(...sz);
    $("dims").textContent=sz.map(v=>fmt(v)).join(" × ")+" mm";
    $("plateFit").textContent=mx<=plate?tr("Sığıyor"):tr("Sığmıyor, en uzun kenar {0} mm",fmt(mx));
  }
  function renderFilBtns(){
    const box=$("filBtns"),a=S.active;box.textContent="";
    const cols=S.pal.length?S.pal:((a&&a.src.colours)||[]),n=Math.max(cols.length,S.pal.length?0:(+$("maxFil").value||4));
    const cur=a?[...new Set(a.src.parts.filter(isSolid).map(p=>p.extruder))]:[],cs=a?colourStats(a):null;
    for(let f=1;f<=n;f++){const b=document.createElement("button"),sw=document.createElement("i");b.type="button";b.className="filbtn";b.disabled=!a;
      sw.className="sw";sw.style.background=cols[f-1]?cols[f-1].slice(0,7):"transparent";b.append(sw,String(f));b.setAttribute("aria-pressed",String(cur.length===1&&cur[0]===f));
      const pt=cs&&cs.painted.includes(f);if(pt)b.classList.add("painted");
      b.title=tr("{0} numaralı filament",f)+(pt?" · "+tr("boyalı bölgelerde kullanılıyor"):"");b.addEventListener("click",()=>{if(S.active){setFilament(S.active,f);refresh();}});box.append(b);}
    $("btnUnpaint").disabled=!(cs&&cs.painted.length);
    $("filInfo").textContent=!cs?"":cs.painted.length?tr("Taban: {0} · Boyalı: {1} (yüzeyin %{2})",cs.base.join(", "),cs.painted.join(", "),Math.round(cs.share*100)):tr("Taban: {0} · boya yok",cs.base.join(", "));
  }
  function syncInputs(){
    renderFilBtns();
    const j=S.active&&S.active.joint;
    /* Odaktaki kutuya (yazarken) dokunma; seçim değişince her kutu seçili parçanın kendi değerini gösterir, bağlı değilse boş kalır. */
    const put=(id,v)=>{const e=$(id);if(document.activeElement===e&&e._for===S.active)return;e.value=v;e._for=S.active;};
    put("spin",j?j.spin:0);put("spinNum",j?r1(j.spin):"");put("tiltA",j?r1(j.tiltA||0):"");put("tiltB",j?r1(j.tiltB||0):"");put("depth",j?r1(j.depth*100)/100:"");put("du",j?j.du:"");put("dv",j?j.dv:"");
    const a=S.active;
    $("activeName").textContent=!a?tr("Parça seçmek için Shift basılıyken modele tıkla ya da listeden seç."):a.parent?tr("Seçili: {0} → {1}",a.name,a.parent.name)+(a.joint&&a.joint.pairs&&a.joint.pairs.length>1?" · "+tr("{0} nokta",a.joint.pairs.length):""):tr("Seçili: {0} ({1}). Ayar için önce bir yere oturt.",a.name,tr(a.isBody?"ana model":"serbest"));
  }
  /* Liste: satır başına tek satır (renk, ad, durum), kendi içinde kayar. İşlemler seçili model için ince ayar panelinde. */
  function renderList(){
    const ul=$("partList"),items=all(),free=$("onlyFree").checked;ul.textContent="";
    $("partsEmpty").hidden=items.length>0;$("listHead").hidden=!items.length;ul.hidden=!items.length;
    $("listCount").textContent=tr("{0} model, {1} serbest",items.length,items.filter(p=>!p.parent&&group(p).length<2).length);
    items.forEach(p=>{
      if(free&&(p.parent||group(p).length>1)&&p!==S.active)return;
      const li=document.createElement("li"),b=document.createElement("button"),dot=document.createElement("i"),nm=document.createElement("span"),st=document.createElement("span");
      b.type="button";b.className="pbtn";b.setAttribute("aria-pressed",p===S.active);b.title=p.name;
      const hex=p.src.colours&&p.src.colours[colourStats(p).dom-1];dot.className="sw";dot.style.background=hex?hex.slice(0,7):"var(--part-idle)";
      nm.className="nm";nm.textContent=p.name;st.className="st";st.textContent=p.parent?"→ "+p.parent.name:tr(group(p).length>1?"grup":"serbest");b.append(dot,nm,st);
      b.addEventListener("click",()=>{S.active=p;refresh();});
      li.append(b);ul.append(li);
    });
    /* renge göre bölme sürerken: her biten parça listeye hemen düşer (gri, "hazırlanıyor") */
    (S.splitProgress||[]).forEach(x=>{const li=document.createElement("li"),b=document.createElement("button"),dot=document.createElement("i"),nm=document.createElement("span"),st=document.createElement("span");
      b.type="button";b.className="pbtn pending";b.disabled=true;dot.className="sw";dot.style.background=x.hex||"var(--part-idle)";nm.className="nm";nm.textContent=x.name;st.className="st";st.textContent=tr(x.mode==="inlay"?"kakma":"kesildi");
      b.append(dot,nm,st);li.append(b);ul.append(li);ul.hidden=false;li.scrollIntoView({block:"nearest"});});
    if(reveal){reveal=false;const s=ul.querySelector('[aria-pressed="true"]');if(s)s.scrollIntoView({block:"nearest"});}
  }
  /* İnce ayar yaparken grup tablaya göre zıplamasın (diğer parçalar oynuyor gibi görünüyordu): tablaya oturtma, başka parçaya geçince ve indirirken yapılır. */
  let lastActive=null;
  function refresh(){
    if(lastActive!==S.active){const prev=lastActive;lastActive=S.active;if(prev&&all().includes(prev))settle(prev);}
    placeAll();buildGrid();
    const t=S.target;
    $("selTarget").textContent=t?`${t.item.name} · ${fmt(t.region.area,0)} mm²`:tr("seçilmedi");
    const sg=S.sugg||[];$("suggInfo").textContent=!t?"–":sg.length?tr("{0} yer, en iyisi: {1}",sg.length,sg[0].item.name):tr("uyan yer bulunamadı");$("btnSuggest").disabled=!sg.length;
    renderList();syncInputs();output();render();
  }
  function light(){placeAll();output();render();}
  /* Izgara bütün modelleri kapsayacak kadar büyür (10 mm kareler); gerçek tabla, en büyük grubun altında ayrı bir çerçeve olarak çizilir. */
  let gridKey="";
  function buildGrid(force){
    const plate=+$("plate").value||256;
    const ar=anchorRoot();
    if(!ar){if(grid){scene.remove(grid);grid.children.forEach(c=>{c.geometry.dispose();c.material.dispose();});grid=null;gridKey="";}return;}
    const ab=boxOf(group(ar)),cx=(ab.min.x+ab.max.x)/2,cy=(ab.min.y+ab.max.y)/2,z=S.plateZ-0.02;
    let reach=plate/2;const box=boxOf(all());if(!box.isEmpty())reach=Math.max(reach,box.max.x-cx,cx-box.min.x,box.max.y-cy,cy-box.min.y);
    const size=Math.ceil(reach*2*1.08/50)*50,key=[size,plate,cx,cy,z].map(v=>v.toFixed(1)).join("|");
    if(!force&&key===gridKey&&grid)return;gridKey=key;
    if(grid){scene.remove(grid);grid.children.forEach(c=>{c.geometry.dispose();c.material.dispose();});}
    grid=new THREE.Group();grid.position.set(cx,cy,z);
    const g=new THREE.GridHelper(size,Math.max(1,Math.round(size/10)),css("--plate"),css("--plate"));g.rotation.x=Math.PI/2;g.raycast=()=>{};grid.add(g);
    const h=plate/2,pts=[[-h,-h],[h,-h],[h,h],[-h,h],[-h,-h]].map(p=>new THREE.Vector3(p[0],p[1],0.05)),pg=new THREE.BufferGeometry().setFromPoints(pts);
    const frameLine=new THREE.Line(pg,new THREE.LineBasicMaterial({color:new THREE.Color(css("--muted"))}));frameLine.raycast=()=>{};grid.add(frameLine);
    scene.add(grid);
  }
  function frame(){
    buildGrid();
    const box=boxOf(all());if(box.isEmpty()){render();return;}
    const c=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).length()/2||10;
    const d=r/Math.sin(camera.fov*Math.PI/360)*1.05;
    camera.position.set(c.x+d*0.35,c.y-d*0.8,c.z+d*0.45);camera.near=d/200;camera.far=d*20;camera.updateProjectionMatrix();
    controls.target.copy(c);controls.update();render();
  }
  /* En büyük grup yerinde kalır; diğer modelleri (ve gruplarını) onun hemen önüne, sıralar halinde, tablaya diz. */
  /* Ana kümenin dışında kalan modeller (ayrı montajlı şapka, serbest parçalar, bağlantı pimleri) ana modelin SAĞINA, tablaya, büyükten küçüğe
     düzgün sıralar hâlinde dizilir; ana modelin önüne ya da içine girmez. */
  function arrange(){
    const bodyRoot=anchorRoot(),roots=all().filter(p=>!p.parent&&p!==bodyRoot);if(bodyRoot)settle(bodyRoot);if(!roots.length)return;
    roots.forEach(r=>{r.off=[0,0,0];});placeAll();
    const B=bodyRoot?boxOf(group(bodyRoot)):new THREE.Box3(new THREE.Vector3(0,0,0),new THREE.Vector3(0,0,0));
    const gap=8,items=roots.map(r=>{const b=boxOf(group(r));return {r,b,sx:b.max.x-b.min.x,sy:b.max.y-b.min.y};}).sort((a,b)=>b.sx*b.sy-a.sx*a.sy);
    const colH=Math.max(B.max.y-B.min.y,120);let x=B.max.x+gap*2,y=B.max.y,colW=0;
    items.forEach(i=>{if(y-i.sy<B.max.y-colH&&colW>0){x+=colW+gap;y=B.max.y;colW=0;}
      i.r.off=[x-i.b.min.x,y-i.sy-i.b.min.y,S.plateZ-i.b.min.z];y-=i.sy+gap;colW=Math.max(colW,i.sx);});
    placeAll();
  }
  function focus(items){
    const box=boxOf(items);if(box.isEmpty())return;
    const c=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).length()/2||10;
    const d=r/Math.sin(camera.fov*Math.PI/360)*1.05,dir=camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(c).addScaledVector(dir,d);camera.near=d/200;camera.far=d*20;camera.updateProjectionMatrix();
    controls.target.copy(c);controls.update();render();
  }
  const narrow=matchMedia("(max-width:860px)");
  const setMenu=open=>{$("app").classList.toggle("closed",!open);$("btnMenu").setAttribute("aria-expanded",String(open));};
  $("btnMenu").addEventListener("click",()=>setMenu($("app").classList.contains("closed")));
  /* Dar ekranda menü çekmecedir: boş sayfada açık başlar (ilk iş model yüklemek), ince ayar kapalı başlar. */
  if(narrow.matches)document.querySelector(".tune").open=false;
  canvas.addEventListener("pointerdown",()=>{if(narrow.matches)setMenu(false);});
  $("btnCenter").addEventListener("click",()=>focus(joined().length?joined():all()));

  /* Tıklama kuralı: 1. tık bir yüzey seçer, hiçbir şeyi oynatmaz. 2. tık başka bir modeldeyse ikisi birleşir:
     tıklama sırası ne olursa olsun küçük olan büyüğe gider, ince ayar da giden modele uygulanır. */
  const ray=new THREE.Raycaster();let down=null,drag=null,rot=null;
  const plane=new THREE.Plane(),tmp=new THREE.Vector3(),up=new THREE.Vector3(0,0,1);
  const aim=e=>{const r=canvas.getBoundingClientRect();ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:-((e.clientY-r.top)/r.height)*2+1},camera);};
  /* Taşıma: Shift basılıyken (ya da parça modunda) serbest bir modeli tutup tabla düzleminde sürükle. Ana model ve ona bağlılar yerinde kalır.
     Dinleyici üst öğede ve yakalama aşamasında, kamera kontrolünden önce çalışsın diye. */
  canvas.parentElement.addEventListener("pointerdown",e=>{
    if(e.target!==canvas||e.button!==0)return;
    if((mode==="rotate"||e.altKey)&&S.active&&S.active.joint){
      const j=S.active.joint;rot={pre:snap(),x:e.clientX,y:e.clientY,spin:j.spin,tilt:j.tiltA||0};controls.enabled=false;try{canvas.setPointerCapture(e.pointerId);}catch(_){}e.preventDefault();return;}
    if(!(mode==="part"||e.shiftKey))return;
    aim(e);const hit=ray.intersectObjects(all().map(p=>p.mesh),false)[0];if(!hit)return;
    const root=rootOf(hit.object.userData.item);
    drag={pre:snap(),root,start:hit.point.clone(),off:[...root.off]};plane.setFromNormalAndCoplanarPoint(up,hit.point);
    controls.enabled=false;try{canvas.setPointerCapture(e.pointerId);}catch(_){}
  },true);
  canvas.addEventListener("pointermove",e=>{
    if(rot){const f=e.shiftKey?0.1:0.5,j=S.active&&S.active.joint;if(!j)return;if(rot.pre){pushSnap(rot.pre);rot.pre=null;}
      j.spin=r1(wrap(rot.spin+(e.clientX-rot.x)*f));j.tiltA=r1(Math.max(-90,Math.min(90,rot.tilt+(e.clientY-rot.y)*f)));syncInputs();light();return;}
    if(!drag)return;aim(e);if(!ray.ray.intersectPlane(plane,tmp))return;if(drag.pre){pushSnap(drag.pre);drag.pre=null;}
    drag.root.off=[drag.off[0]+tmp.x-drag.start.x,drag.off[1]+tmp.y-drag.start.y,drag.off[2]];placeAll();render();
  });
  const endDrag=()=>{if(drag||rot){const wasRot=!!rot;drag=null;rot=null;controls.enabled=true;buildGrid();output();render();}};
  canvas.addEventListener("pointercancel",endDrag);
  canvas.addEventListener("pointerdown",e=>{down=[e.clientX,e.clientY];});
  canvas.addEventListener("pointerup",e=>{
    endDrag();
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5||e.button!==0){down=null;return;}down=null;
    aim(e);
    const hit=ray.intersectObjects(all().map(p=>p.mesh),false)[0];
    /* Boşluğa tıklama (sürükleme değil): seçili parçayı ve yarım kalan yüzey seçimini bırak. */
    if(!hit){if(S.active||S.target){S.active=null;clearTarget();msg("Seçim kaldırıldı.");refresh();}return;}
    const it=hit.object.userData.item;
    if(mode!=="face"||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey){
      /* Parça seçimi: hiçbir şeyi oynatmaz, yüzey seçimine dokunmaz. */
      S.active=it;reveal=true;msg(it.parent?"Seçili: {0}. İnce ayar panelinden ayarla ya da ayır.":"Seçili: {0}. Serbest; oturtmak için yüzeylere tıkla.","",it.name);refresh();return;
    }
    const reg=Core.growRegion(it.pos,it.topo,hit.faceIndex,tol());if(!reg)return;
    if(!S.target){setTarget(it,reg,hit.faceIndex);suggest(it,reg);
      if(S.sugg.length)msg("İlk yüzey seçildi. Yeşil yerler buna uyan yüzeyler (en iyisi koyu yeşil, {0} üzerinde). Birine tıkla ya da kendin seç.","",S.sugg[0].item.name);
      else msg("İlk yüzey seçildi. Şimdi öbür modelde buna değecek yüzeye tıkla.");}
    else if(it!==S.target.item&&(it.parent===S.target.item||S.target.item.parent===it)){
      const host=it.parent===S.target.item?S.target.item:it,child=host===it?S.target.item:it,ra=host===it?reg:S.target.region,rb=host===it?S.target.region:reg;
      pushUndo();clearTarget();addPair(child,ra,rb);placeAll();settle(child);
    }
    else if(rootOf(S.target.item)===rootOf(it)){setTarget(it,reg,hit.faceIndex);msg("Seçim değişti. Şimdi öbür modelde buna değecek yüzeye tıkla.");}
    else{
      let tgt={item:S.target.item,region:S.target.region},mov={item:it,region:reg};
      if(sizeOf(mov.item)>sizeOf(tgt.item)){const x=tgt;tgt=mov;mov=x;}
      pushUndo();clearTarget();mount(tgt,mov);placeAll();settle(tgt.item);focus(group(tgt.item));
    }
    refresh();
  });

  /* Bir 3MF nesnesinin içindeki parçalar: birbirine değenler (kutuları kesişenler) tek model kalır, tablada ayrı duranlar ayrı model olur.
     Negatif ve ayar parçaları, değdikleri katı grubuna gider. */
  function splitLoose(src){
    const solid=src.parts.filter(isSolid);if(solid.length<2)return [src];
    const box=p=>{const b=Core.bbox(p.verts);return {lo:b.lo.map(v=>v-0.05),hi:b.hi.map(v=>v+0.05)};},hit=(a,b)=>[0,1,2].every(k=>a.lo[k]<=b.hi[k]&&b.lo[k]<=a.hi[k]);
    const B=solid.map(box),par=solid.map((_,i)=>i),find=i=>par[i]===i?i:(par[i]=find(par[i]));
    for(let i=0;i<solid.length;i++)for(let j=i+1;j<solid.length;j++)if(hit(B[i],B[j]))par[find(i)]=find(j);
    const groups=new Map();solid.forEach((p,i)=>{const r=find(i);(groups.get(r)||groups.set(r,[]).get(r)).push(i);});
    if(groups.size<2)return [src];
    const out=[...groups.values()].map(ix=>({...src,name:ix.length===1?solid[ix[0]].name:src.name+" ("+solid[ix[0]].name+")",parts:ix.map(i=>solid[i]),_b:ix.map(i=>B[i])}));
    src.parts.filter(p=>!isSolid(p)).forEach(p=>{const b=box(p);(out.find(g=>g._b.some(x=>hit(x,b)))||out[0]).parts.push(p);});
    out.forEach(g=>delete g._b);return out;
  }
  /* Parçalara böl: seçili modeli, içindeki parçalara ve her parçanın birbirine bağlı olmayan kabuklarına ayırır.
     Her yeni model tam olarak olduğu yerde kalır; renk, boya ve filament korunur. Bağlı (oturmuş) modellerde çalışmaz. */
  function shells(p){
    const n=p.tris.length/3,par=new Int32Array(p.verts.length/3).map((_,i)=>i),f=i=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i];}return i;};
    /* Aynı konumdaki köşeleri de bağlı say (bazı dosyalarda köşeler tekrarlanır). */
    const key=new Map();for(let i=0;i<par.length;i++){const k=p.verts[i*3].toFixed(5)+","+p.verts[i*3+1].toFixed(5)+","+p.verts[i*3+2].toFixed(5),j=key.get(k);if(j===undefined)key.set(k,i);else par[f(i)]=f(j);}
    for(let t=0;t<n;t++){const a=f(p.tris[t*3]);par[f(p.tris[t*3+1])]=a;par[f(p.tris[t*3+2])]=a;}
    const groups=new Map();for(let t=0;t<n;t++){const r=f(p.tris[t*3]);(groups.get(r)||groups.set(r,[]).get(r)).push(t);}
    if(groups.size<2)return [p];
    return [...groups.values()].map((ts,gi)=>{const map=new Map(),v=[],tr=new Uint32Array(ts.length*3),paint=p.paint?[]:null;
      ts.forEach((t,k)=>{for(let j=0;j<3;j++){const o=p.tris[t*3+j];let id=map.get(o);if(id===undefined){id=v.length/3;map.set(o,id);v.push(p.verts[o*3],p.verts[o*3+1],p.verts[o*3+2]);}tr[k*3+j]=id;}if(paint)paint.push(p.paint[t]);});
      return {...p,name:p.name+" "+(gi+1),verts:Float64Array.from(v),tris:tr,paint};}).sort((a,b)=>b.tris.length-a.tris.length);
  }
  function splitItem(it){
    if(it.parent||all().some(c=>c.parent===it))return msg("Bu model başka bir modele bağlı. Önce bağlantıyı ayır, sonra böl.","warn");
    const M=world(it),moved=it.src.parts.map(p=>({...p,verts:Core.apply(p.verts,M,Float64Array)}));
    const pieces=moved.filter(isSolid).flatMap(shells);
    if(pieces.length<2)return msg("{0} zaten tek parça; bölünecek bir şey yok.","",it.name);
    const box=p=>{const b=Core.bbox(p.verts);return b;},B=pieces.map(box),hit=(a,b)=>[0,1,2].every(k=>a.lo[k]<=b.hi[k]&&b.lo[k]<=a.hi[k]);
    const asm=it.src.asm?Core.mul(it.src.asm,Core.inv(M)):null,srcs=pieces.map(p=>({...it.src,asm,name:p.name,parts:[p]}));
    moved.filter(p=>!isSolid(p)).forEach(p=>{const b=box(p),i=B.findIndex(x=>hit(x,b));srcs[i<0?0:i].parts.push(p);});
    const wasBody=it.isBody;removeItem(it);
    srcs.forEach((s,i)=>{if(wasBody&&i===0){S.body=mkItem(s,true);}else{const x=mkItem(s,false);S.parts.push(x);}});
    S.active=null;msg("{0} parçaya bölündü. Hepsi yerinde duruyor; Shift ile tıklayıp istediğini taşıyabilir ya da oturtabilirsin.","ok",srcs.length);
  }
  /* Boya dizgisi çözümü önbellekli: aynı dizgi binlerce üçgende tekrar eder. */
  const psm=new Map(),ps=s=>{let v=psm.get(s);if(v===undefined){v=Core.paintState(s);if(psm.size>200000)psm.clear();psm.set(s,v);}return v;};
  /* Bir modelin göründüğü renklerin imzası: değişmediyse yeniden renklendirmeye gerek yok. */
  const colourSig=it=>it.src.parts.filter(isSolid).map(p=>{const h=f=>S.pal[f-1]||"#"+f;return h(p.extruder)+"/"+[...partUses(p)].map(h).sort().join(",")+(p.paint?"p":"");}).join("|")+(it.src.colored?"c":"");
  const usesAny=(it,set)=>it.src.parts.some(p=>[...partUses(p)].some(f=>set.has(f)));
  /* ---- Geri al / ileri al: her değişiklikten önce sahnenin durumu kaydedilir. Silinen modellerin ağları bellekte tutulur. ---- */
  const undoS=[],redoS=[];let lastTag="",lastT=0;
  function snap(){
    return {items:all().map(it=>({it,isBody:it.isBody,parent:it.parent,joint:it.joint?{...it.joint}:null,fit:it.fit,off:[...it.off],
      parts:it.src.parts.map(p=>[p,p.extruder,p.paint,p.verts,p.tris,p.raw]),colours:it.src.colours,colored:it.src.colored})),
      active:S.active,pal:[...S.pal],org:[...S.palOrigin],project:S.project};
  }
  function restore(s){
    clearTarget();const keep=new Set(s.items.map(x=>x.it)),before=new Map(all().map(it=>[it,colourSig(it)]));
    all().forEach(it=>{if(!keep.has(it))scene.remove(it.mesh);});
    S.pal.length=0;S.pal.push(...s.pal);S.palOrigin.length=0;S.palOrigin.push(...s.org);S.project=s.project;
    S.body=null;S.parts=[];
    for(const x of s.items){const it=x.it;if(!it.mesh.parent)scene.add(it.mesh);
      Object.assign(it,{isBody:x.isBody,parent:x.parent,joint:x.joint?{...x.joint}:null,fit:x.fit,off:[...x.off],_cs:null});
      let geo=false;for(const [p,e,pa,vv,tt,rw] of x.parts){if(p.extruder!==e||p.paint!==pa)p._uses=null;p.extruder=e;p.paint=pa;if(vv&&p.verts!==vv){p.verts=vv;geo=true;}if(tt&&p.tris!==tt){p.tris=tt;geo=true;}p.raw=rw;}
      if(geo)regeom(it);
      it.src.colours=x.colours;it.src.colored=x.colored;
      if((it.src.colours||it.src.colored)&&(!before.has(it)||before.get(it)!==colourSig(it)))recolour(it);
      if(x.isBody)S.body=it;else S.parts.push(it);}
    S.active=keep.has(s.active)?s.active:null;renderPalette(true);buildGrid(true);refresh();
  }
  /* tag: aynı türden art arda gelen küçük değişiklikler (ince ayar, renk seçici) tek adım sayılır. */
  function pushUndo(tag){
    const now=Date.now();if(tag&&tag===lastTag&&now-lastT<1500){lastT=now;return;}lastTag=tag||"";lastT=now;
    undoS.push(snap());if(undoS.length>60)undoS.shift();redoS.length=0;undoBtns();
  }
  /* Taşıma ve döndürmede: kayıt sürükleme başlarken alınır, ama ancak parça gerçekten oynayınca listeye girer. */
  function pushSnap(s){undoS.push(s);if(undoS.length>60)undoS.shift();redoS.length=0;lastTag="";lastT=Date.now();undoBtns();}
  function undoBtns(){$("btnUndo").disabled=!undoS.length;$("btnRedo").disabled=!redoS.length;}
  function undo(){if(!undoS.length)return;redoS.push(snap());restore(undoS.pop());lastTag="";undoBtns();msg("Geri alındı.");}
  function redo(){if(!redoS.length)return;undoS.push(snap());restore(redoS.pop());lastTag="";undoBtns();msg("İleri alındı.");}
  /* Filament: bir parçanın kullandığı filament numaraları (ana filament + boyalı bölgeler). Değişince önbellek silinir. */
  function partUses(p){
    if(!p._uses){const s=new Set([p.extruder]);if(p.paint){const seen=new Set();for(const c of p.paint){if(!c||seen.has(c))continue;seen.add(c);const st=ps(c);if(st>0)s.add(st);}}p._uses=s;}
    return p._uses;
  }
  /* Bir modelin renk dağılımı: her filament kaç üçgende görünüyor (boyasız üçgenler taban filamentinden sayılır). Önbellekli. */
  function colourStats(it){
    const parts=it.src.parts.filter(isSolid),key=parts.map(p=>p.extruder+":"+(p.paint?p.paint.length:0)+":"+(p._uses?1:0)).join();
    if(it._cs&&it._csKey===key)return it._cs;
    const cnt={},base=new Set(),painted={};let tot=0,pc=0;
    parts.forEach(p=>{base.add(p.extruder);const n=p.tris.length/3;tot+=n;
      for(let t=0;t<n;t++){const s=p.paint&&p.paint[t],st=s?ps(s):0,f=st||p.extruder;cnt[f]=(cnt[f]||0)+1;if(st){pc++;painted[st]=(painted[st]||0)+1;}}});
    let dom=[...base][0]||1,mx=-1;for(const f in cnt)if(cnt[f]>mx){mx=cnt[f];dom=+f;}
    it._csKey=key;return it._cs={dom,base:[...base],painted:Object.keys(painted).map(Number).sort((a,b)=>a-b),share:tot?pc/tot:0};
  }
  function usedFilaments(items){const s=new Set();items.forEach(it=>it.src.parts.filter(isSolid).forEach(p=>partUses(p).forEach(f=>s.add(f))));return [...s].sort((a,b)=>a-b);}
  function recolour(it){
    if(!it.src.colours&&S.pal.length)it.src.colours=S.pal;
    it.src.colored=true;const dm=displayMesh(it.src);it.mesh.geometry.setAttribute("color",new THREE.BufferAttribute(dm.col,3));
  }
  function setFilament(it,f){
    pushUndo();
    it.src.parts.filter(isSolid).forEach(p=>{p.extruder=f;p._uses=null;});it._cs=null;recolour(it);
    const n=it.src.parts.filter(isSolid).length;
    msg(n>1?"{0}: {1} parçanın hepsi {2} numaralı filamente alındı. Tek bir parçayı değiştirmek için önce Parçalara böl.":"{0} artık {2} numaralı filamentle basılacak.","ok",it.name,n,f);
  }
  /* Filament düzenleyici */
  let palSig="";
  function renderPalette(force){
    const used=new Set(usedFilaments(all())),sig=S.pal.join()+"|"+[...used].join()+"|"+lang;
    $("btnPruneFil").disabled=!S.pal.some((_,i)=>!used.has(i+1));
    $("palNote").textContent=S.pal.length?tr("{0} renk, {1} kullanılıyor",S.pal.length,S.pal.filter((_,i)=>used.has(i+1)).length):"";
    if(!force&&sig===palSig)return;palSig=sig;
    const ul=$("filaments");ul.textContent="";
    if(!S.pal.length){const li=document.createElement("li");li.className="palempty";li.textContent=tr("Renk bilgisi yok. 3MF yükle ya da Renk ekle.");ul.append(li);return;}
    S.pal.forEach((c,i)=>{const li=document.createElement("li"),inp=document.createElement("input"),n=document.createElement("span"),st=document.createElement("span"),x=document.createElement("button");
      inp.type="color";inp.value=c.slice(0,7);inp.id="filc"+i;inp.setAttribute("aria-label",tr("{0} numaralı filament",i+1));
      inp.addEventListener("input",()=>{pushUndo("colour"+i);S.pal[i]=inp.value;queueRecolour(i+1);});
      n.className="num";n.textContent=i+1;st.className="st"+(used.has(i+1)?" on":"");st.textContent=tr(used.has(i+1)?"kullanılıyor":"boş");
      x.type="button";x.className="btn small x";x.textContent="×";x.disabled=used.has(i+1);x.title=tr(used.has(i+1)?"Kullanılan renk silinemez; önce o parçaları başka filamente al.":"Bu rengi sil");
      x.addEventListener("click",()=>deleteFil(i));
      const mv=document.createElement("select");mv.className="mv";mv.id="filmv"+i;mv.setAttribute("aria-label",tr("{0} numaralı rengi başka renge taşı",i+1));
      const o0=document.createElement("option");o0.value="";o0.textContent=tr("Taşı →");mv.append(o0);
      S.pal.forEach((_,j)=>{if(j===i)return;const o=document.createElement("option");o.value=j;o.textContent="→ "+(j+1);mv.append(o);});
      mv.addEventListener("change",()=>{if(mv.value!=="")mergeFil(i,+mv.value);});
      li.append(inp,n,st,mv,x);ul.append(li);});
  }
  let rq=0;const rqSet=new Set();
  const queueRecolour=f=>{rqSet.add(f);if(rq)return;rq=requestAnimationFrame(()=>{rq=0;const s=new Set(rqSet);rqSet.clear();
    all().forEach(it=>{if((it.src.colours||it.src.colored)&&usesAny(it,s))recolour(it);});renderFilBtns();renderList();render();});};
  /* Bütün parçaların filament numaralarını ve boyalarını map'e göre değiştirir (map[eski]=yeni). */
  function remapAll(map){
    const changed=new Set(Object.keys(map).map(Number).filter(f=>map[f]!==f));if(!changed.size)return;
    const memo=new Map(),rp=s=>{let v=memo.get(s);if(v===undefined){v=Core.remapPaint(s,map);memo.set(s,v);}return v;};
    all().forEach(it=>{if(!usesAny(it,changed))return;
      it.src.parts.forEach(p=>{if(map[p.extruder])p.extruder=map[p.extruder];if(p.paint&&[...partUses(p)].some(f=>changed.has(f)))p.paint=p.paint.map(s=>s?rp(s):s);p._uses=null;});it._cs=null;});
  }
  function deleteFil(i){
    if(new Set(usedFilaments(all())).has(i+1))return;pushUndo();
    const map={};for(let f=1;f<=S.pal.length;f++)if(f>i+1)map[f]=f-1;
    S.pal.splice(i,1);S.palOrigin.splice(i,1);remapAll(map);
    msg("{0} numaralı renk silindi; sonraki numaralar bir kaydı.","ok",i+1);renderPalette(true);refresh();
  }
  /* Bir rengi başka bir renge taşı: i'yi kullanan parçalar ve boyalı bölgeler j'ye geçer, i silinir, sonraki numaralar kayar. */
  function mergeFil(i,j){
    pushUndo();const map={};
    for(let f=1;f<=S.pal.length;f++){let g=f===i+1?j+1:f;if(g>i+1)g--;map[f]=g;}
    const hit=all().filter(it=>usesAny(it,new Set([i+1])));
    S.pal.splice(i,1);S.palOrigin.splice(i,1);remapAll(map);
    hit.forEach(it=>{if(it.src.colours||it.src.colored)recolour(it);});
    msg("{0} numaralı rengi kullanan her şey {1} numaraya taşındı; {0} silindi, sonraki numaralar bir kaydı.","ok",i+1,j+1);renderPalette(true);refresh();
  }
  function pruneFil(){
    const used=new Set(usedFilaments(all())),keep=S.pal.map((_,i)=>i).filter(i=>used.has(i+1));if(keep.length===S.pal.length)return;pushUndo();
    const map={};keep.forEach((o,n)=>{map[o+1]=n+1;});const pal=keep.map(i=>S.pal[i]),org=keep.map(i=>S.palOrigin[i]),removed=S.pal.length-keep.length;
    S.pal.length=0;S.pal.push(...pal);S.palOrigin.length=0;S.palOrigin.push(...org);remapAll(map);
    msg("{0} kullanılmayan renk silindi; kalanlar 1'den {1}'e yeniden numaralandı.","ok",removed,keep.length);renderPalette(true);refresh();
  }
  /* Yazıcı ayarlarını taşırken: filament dizilerini düzenlenmiş listeye göre ayarla, renkleri yeni renklerle değiştir. */
  function projectFor(){
    try{const cfg=JSON.parse(new TextDecoder().decode(S.project)),n0=(cfg.filament_colour||[]).length;
      if(n0)for(const k in cfg)if(Array.isArray(cfg[k])&&cfg[k].length===n0)cfg[k]=S.palOrigin.map(o=>cfg[k][o<0?0:o]);
      cfg.filament_colour=S.pal.map(c=>c.toUpperCase());return new TextEncoder().encode(JSON.stringify(cfg,null,4));}
    catch(_){return S.project;}
  }
  let fileSeq=0;
  /* Montaja göre birleştir: dosyada montaj bilgisi olan modelleri, tasarımcının montaj görünümündeki konumlarına koyar.
     En büyük model kök olur; diğerleri ona bağlanır (ince ayar ve ayırma her zamanki gibi çalışır). */
  const asmItems=()=>all().filter(it=>it.src.asm);
  /* Montaj ağacı: her parça, montajda en çok değdiği parçaya bağlanır (el koluna, kol gövdeye…).
     Böylece bir parçayı ayarlayınca ona bağlı olanlar da birlikte gider; "Derinlik" parçayı bağlı olduğu parçaya doğru iter. */
  function contactTree(group,root){
    const n=group.length,A=group.map(it=>it.src.asm),pts=[],bbs=[];
    let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    group.forEach((it,i)=>{const p=it.pos,nv=p.length/3,step=Math.max(1,Math.floor(nv/12000)),M=A[i],R=M.R,t=M.t,out=[];
      const bl=[Infinity,Infinity,Infinity],bh=[-Infinity,-Infinity,-Infinity];
      for(let v=0;v<nv;v+=step){const x=p[3*v],y=p[3*v+1],z=p[3*v+2],q=[R[0]*x+R[1]*y+R[2]*z+t[0],R[3]*x+R[4]*y+R[5]*z+t[1],R[6]*x+R[7]*y+R[8]*z+t[2]];
        out.push(q);for(let k=0;k<3;k++){if(q[k]<bl[k])bl[k]=q[k];if(q[k]>bh[k])bh[k]=q[k];}}
      pts.push(out);bbs.push([bl,bh]);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],bl[k]);hi[k]=Math.max(hi[k],bh[k]);}});
    const diag=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])||1,r=Math.max(0.4,diag*0.004),K=1<<20;
    const key=(a,b,c)=>(a*K+b)*K+c,cell=q=>[0,1,2].map(k=>Math.floor((q[k]-lo[k])/r)+1);
    const owners=new Map();
    pts.forEach((ps,i)=>ps.forEach(q=>{const c=cell(q),kk=key(c[0],c[1],c[2]);let s=owners.get(kk);if(!s)owners.set(kk,s=new Set());s.add(i);}));
    /* score[i][j]: i'nin j'ye r kadar yakın örnek sayısı; cpt[i][j]: o örneklerin toplamı (temas noktası için) */
    const score=group.map(()=>new Float64Array(n)),cpt=group.map(()=>group.map(()=>[0,0,0]));
    pts.forEach((ps,i)=>ps.forEach(q=>{const c=cell(q),seen=new Set();
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let d=-1;d<=1;d++){const s=owners.get(key(c[0]+a,c[1]+b,c[2]+d));if(s)s.forEach(j=>{if(j!==i)seen.add(j);});}
      seen.forEach(j=>{score[i][j]++;const cp=cpt[i][j];cp[0]+=q[0];cp[1]+=q[1];cp[2]+=q[2];});}));
    const over=(i,j)=>{let v=1;for(let k=0;k<3;k++){const w=Math.min(bbs[i][1][k],bbs[j][1][k])-Math.max(bbs[i][0][k],bbs[j][0][k]);if(w<=-r)return 0;v*=Math.max(w,r);}return v;};
    const w=(i,j)=>score[i][j]+score[j][i];
    /* Ağaç: büyükten küçüğe gidilir; her parça, değdiği daha büyük parçalardan en çok değdiğine bağlanır (el kola, kol gövdeye).
       Büyüklerden hiçbirine değmiyorsa sonraki turda değdiği herhangi bir yerleşmiş parçaya, o da yoksa kutusu en çok örtüşene, o da yoksa köke. */
    const ri=group.indexOf(root),size=bbs.map(b=>Math.hypot(b[1][0]-b[0][0],b[1][1]-b[0][1],b[1][2]-b[0][2]));
    const order=[...Array(n).keys()].filter(i=>i!==ri).sort((a,b)=>size[b]-size[a]||a-b);
    const done=new Uint8Array(n),par=new Int32Array(n).fill(-1);done[ri]=1;
    const pick=(i,ok)=>{let bj=-1,bs=0;for(let j=0;j<n;j++){if(!done[j]||!ok(j))continue;const s=w(i,j);if(s>bs){bs=s;bj=j;}}return bj;};
    let rest=[];order.forEach(i=>{const j=pick(i,j=>size[j]>=size[i]);if(j>=0){par[i]=j;done[i]=1;}else rest.push(i);});
    for(let moved=true;moved&&rest.length;){moved=false;rest=rest.filter(i=>{const j=pick(i,()=>true);if(j<0)return true;par[i]=j;done[i]=1;moved=true;return false;});}
    /* Hiçbir parçaya değmeyen ve kutusu da örtüşmeyen parça montaja ait değildir (tasarımcı sonradan birleştirmiş/taşımış olabilir): serbest bırakılır. */
    rest.forEach(i=>{let bj=-1,bo=0;for(let j=0;j<n;j++){if(!done[j])continue;const o=over(i,j);if(o>bo){bo=o;bj=j;}}if(bj>=0){par[i]=bj;done[i]=1;}else par[i]=-2;});
    return {par,contact:(c,p)=>{const s=score[c][p]+score[p][c];if(!s)return null;const a=cpt[c][p],b=cpt[p][c];return [(a[0]+b[0])/s,(a[1]+b[1])/s,(a[2]+b[2])/s];},
      centre:i=>{const b=bbs[i];return [0,1,2].map(k=>(b[0][k]+b[1][k])/2);}};
  }
  /* Montaj dönüşümünde ölçek de olabilir; o yüzden tam 3×3 tersini al (Core.inv yalnız dönüş içindir). */
  function ginv(M){const m=M.R,a=m[0],b=m[1],c=m[2],d=m[3],e=m[4],f=m[5],g=m[6],h=m[7],i=m[8],A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,det=a*A+b*B+c*C;
    if(Math.abs(det)<1e-12)return Core.inv(M);
    const R=[A/det,-(b*i-c*h)/det,(b*f-c*e)/det,B/det,(a*i-c*g)/det,-(a*f-c*d)/det,C/det,-(a*h-b*g)/det,(a*e-b*d)/det],t=M.t;
    return {R,t:[-(R[0]*t[0]+R[1]*t[1]+R[2]*t[2]),-(R[3]*t[0]+R[4]*t[1]+R[5]*t[2]),-(R[6]*t[0]+R[7]*t[1]+R[8]*t[2])]};}
  /* Boşluk kapatma: gruptaki parçalar arasında r mm'den dar boşluk kalan yerlerde, her iki taraftaki yüzey de karşı yüzeye kadar (0.05 mm geçerek) esnetilir.
     Tasarımcıların yapıştırma payı (genelde 0.2–0.8 mm) böylece kapanır; parçalar cuk diye oturur, tek gövde yapınca da kopuk kalmaz.
     Sadece köşe konumları değişir (üçgen sayısı aynı); karşı parçanın içine girmiş köşelere dokunulmaz. */
  /* Aynı hesap, dizi oluşturmadan (milyonlarca köşede hızlı): sonuç SC'ye yazılır. */
  const SC=new Float64Array(3);
  function cpt(px,py,pz,D,o){
    const ax=D[o],ay=D[o+1],az=D[o+2],abx=D[o+3]-ax,aby=D[o+4]-ay,abz=D[o+5]-az,acx=D[o+6]-ax,acy=D[o+7]-ay,acz=D[o+8]-az,apx=px-ax,apy=py-ay,apz=pz-az;
    const d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz;if(d1<=0&&d2<=0){SC[0]=ax;SC[1]=ay;SC[2]=az;return;}
    const bpx=px-D[o+3],bpy=py-D[o+4],bpz=pz-D[o+5],d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz;if(d3>=0&&d4<=d3){SC[0]=D[o+3];SC[1]=D[o+4];SC[2]=D[o+5];return;}
    const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3);SC[0]=ax+abx*v;SC[1]=ay+aby*v;SC[2]=az+abz*v;return;}
    const cpx=px-D[o+6],cpy=py-D[o+7],cpz=pz-D[o+8],d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz;if(d6>=0&&d5<=d6){SC[0]=D[o+6];SC[1]=D[o+7];SC[2]=D[o+8];return;}
    const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6);SC[0]=ax+acx*w;SC[1]=ay+acy*w;SC[2]=az+acz*w;return;}
    const va=d3*d6-d5*d4;if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){const w=(d4-d3)/((d4-d3)+(d5-d6));SC[0]=D[o+3]+(D[o+6]-D[o+3])*w;SC[1]=D[o+4]+(D[o+7]-D[o+4])*w;SC[2]=D[o+5]+(D[o+8]-D[o+5])*w;return;}
    const den=1/(va+vb+vc),v=vb*den,w=vc*den;SC[0]=ax+abx*v+acx*w;SC[1]=ay+aby*v+acy*w;SC[2]=az+abz*v+acz*w;
  }
  /* Köşe normalleri (dünya koordinatında, dışa doğru). */
  function vnormals(q){const W=q.W,T=q.p.tris,N=new Float64Array(W.length);
    for(let t=0;t<T.length;t+=3){const a=T[t]*3,b=T[t+1]*3,c=T[t+2]*3,e1x=W[b]-W[a],e1y=W[b+1]-W[a+1],e1z=W[b+2]-W[a+2],e2x=W[c]-W[a],e2y=W[c+1]-W[a+1],e2z=W[c+2]-W[a+2];
      const nx=(e1y*e2z-e1z*e2y)*q.sgn,ny=(e1z*e2x-e1x*e2z)*q.sgn,nz=(e1x*e2y-e1y*e2x)*q.sgn;for(const v of [a,b,c]){N[v]+=nx;N[v+1]+=ny;N[v+2]+=nz;}}
    for(let i=0;i<N.length;i+=3){const L=Math.hypot(N[i],N[i+1],N[i+2])||1;N[i]/=L;N[i+1]/=L;N[i+2]/=L;}return N;}
  /* Çekilen köşelerin kayması komşularına yumuşakça yayılır: yüzey tek tek köşelerden sivri sivri değil, doğal bir şişkinlikle karşıya uzanır.
     Çapa köşeler hedefe yaklaşır, çevresi azalarak eşlik eder (birkaç tur artık hata dağıtılır). */
  function smoothDisp(q,out,r){
    const W=q.W,T=q.p.tris,n=W.length/3,deg=new Int32Array(n);
    for(let t=0;t<T.length;t+=3){deg[T[t]]+=2;deg[T[t+1]]+=2;deg[T[t+2]]+=2;}
    const off=new Int32Array(n+1);for(let i=0;i<n;i++)off[i+1]=off[i]+deg[i];const nb=new Int32Array(off[n]),fill=off.slice(0,n);
    let el=0,ec=0;
    for(let t=0;t<T.length;t+=3){const a=T[t],b=T[t+1],c=T[t+2];nb[fill[a]++]=b;nb[fill[a]++]=c;nb[fill[b]++]=a;nb[fill[b]++]=c;nb[fill[c]++]=a;nb[fill[c]++]=b;
      if(ec<20000){el+=Math.hypot(W[3*a]-W[3*b],W[3*a+1]-W[3*b+1],W[3*a+2]-W[3*b+2]);ec++;}}
    const edge=el/Math.max(1,ec)||r,hops=Math.max(4,Math.min(30,Math.round(2*r/edge)));
    /* etkilenen bölge: çapalardan en fazla `hops` adım */
    const tgt=new Map();for(let j=0;j<out.length;j+=2){const i=out[j],w=out[j+1];tgt.set(i,[w[0]-W[3*i],w[1]-W[3*i+1],w[2]-W[3*i+2]]);}
    /* bölge: çapalardan en fazla `hops` adım ve en fazla 3r uzaklık (iri üçgenli parçada bütün parça kaymasın) */
    const lvl=new Int32Array(n).fill(-1),seed=new Int32Array(n);let front=[...tgt.keys()];front.forEach(i=>{lvl[i]=0;seed[i]=i;});const act=[...front],R3=(3*r)**2;
    for(let h=1;h<=hops&&front.length;h++){const nf=[];for(const i of front)for(let k=off[i];k<off[i+1];k++){const j=nb[k];if(lvl[j]>=0)continue;const s=seed[i];
        if((W[3*j]-W[3*s])**2+(W[3*j+1]-W[3*s+1])**2+(W[3*j+2]-W[3*s+2])**2>R3)continue;lvl[j]=h;seed[j]=s;nf.push(j);act.push(j);}front=nf;}
    const pos=new Int32Array(n).fill(-1);act.forEach((i,j)=>pos[i]=j);const m=act.length,Dd=new Float64Array(3*m);
    let F=new Float64Array(3*m),G=new Float64Array(3*m);const wa=6;
    for(let round=0;round<4;round++){
      /* artık: çapada (hedef - şimdiki), diğerlerinde 0 */
      const R=new Float64Array(3*m);tgt.forEach((d,i)=>{const j=pos[i];for(let k=0;k<3;k++)R[3*j+k]=d[k]-Dd[3*j+k];});
      F.set(R);
      for(let it=0;it<hops;it++){for(let j=0;j<m;j++){const i=act[j];let sx=0,sy=0,sz=0,c=0;for(let k=off[i];k<off[i+1];k++){const p=pos[nb[k]];if(p<0)continue;sx+=F[3*p];sy+=F[3*p+1];sz+=F[3*p+2];c++;}
          if(tgt.has(i)){G[3*j]=(wa*R[3*j]+sx)/(wa+c);G[3*j+1]=(wa*R[3*j+1]+sy)/(wa+c);G[3*j+2]=(wa*R[3*j+2]+sz)/(wa+c);}
          else{const f=c?0.97/c:0;G[3*j]=sx*f;G[3*j+1]=sy*f;G[3*j+2]=sz*f;}}
        const x=F;F=G;G=x;}
      for(let j=0;j<3*m;j++)Dd[j]+=F[j];}
    tgt.forEach((d,i)=>{const j=pos[i];for(let k=0;k<3;k++)Dd[3*j+k]=d[k];});
    return {idx:act,d:Dd};
  }
  /* Uyan yere oturt: seçili parçayı (şeklini bozmadan) karşısındaki yüzeylere en iyi oturacak şekilde döndürüp kaydırır.
     Birbirine bakan yüzeyler arasındaki boşluklar (ve taşmalar) en küçük kareler ile sıfırlanmaya çalışılır (nokta-düzlem ICP);
     böylece eşleşen köşeler, kenarlar, girinti-çıkıntılar üst üste gelir. Sadece r mm içindeki yüzey çiftleri hesaba katılır. */
  function surfSet(it){const M=world(it),out=[];it.src.parts.forEach(p=>{if(!isSolid(p))return;const n=p.verts.length/3,W=new Float64Array(n*3),v=p.verts;
      for(let i=0;i<n;i++){const x=v[3*i],y=v[3*i+1],z=v[3*i+2];for(let k=0;k<3;k++)W[3*i+k]=M.R[3*k]*x+M.R[3*k+1]*y+M.R[3*k+2]*z+M.t[k];}
      let vol=0;const T=p.tris;for(let t=0;t<T.length;t+=3){const a=T[t]*3,b=T[t+1]*3,c=T[t+2]*3;vol+=W[a]*(W[b+1]*W[c+2]-W[b+2]*W[c+1])-W[a+1]*(W[b]*W[c+2]-W[b+2]*W[c])+W[a+2]*(W[b]*W[c+1]-W[b+1]*W[c]);}
      out.push({p,W,sgn:vol<0?-1:1});});return out;}
  /* Kendiliğinden oturt: seçili parçanın büyük yüzeyleri (kesit yüzleri gibi) ile diğer modellerin yüzeyleri arasında alanı ve dış hattı
     en iyi eşleşen çifti bulur, parçayı oraya oturtur, sonra "Uyan yere oturt" ile ince ayar yapar. Kesilerek bölünmüş modellerde kesit yüzleri birebir eşleşir. */
  /* Dosyada montaj bilgisi olan parça: tasarımcının koyduğu yere geri koy (en güvenilir bilgi). Montajda kutusu başka bir parçanınkiyle
     örtüşmüyorsa bilgi gerçek değildir (sonradan bir araya toplanmış parçalar); o zaman yüzey eşleştirmeye geçilir. */
  function asmBox(it){const A=it.src.asm,b=it.topo.bb,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let k=0;k<8;k++){const p=[k&1?b.hi[0]:b.lo[0],k&2?b.hi[1]:b.lo[1],k&4?b.hi[2]:b.lo[2]];for(let r=0;r<3;r++){const v=A.R[3*r]*p[0]+A.R[3*r+1]*p[1]+A.R[3*r+2]*p[2]+A.t[r];if(v<lo[r])lo[r]=v;if(v>hi[r])hi[r]=v;}}return {lo,hi};}
  function seatFromFile(it,inSub){
    if(!it.src.asm)return null;const B=asmBox(it),set=it.src.asmSet||"";
    let best=null,bv=0;
    for(const o of all()){if(inSub(o)||!o.src.asm||o.src.fileKey!==it.src.fileKey||(o.src.asmSet||"")!==set)continue;const C=asmBox(o);let v=1;
      for(let k=0;k<3;k++){const w=Math.min(B.hi[k],C.hi[k])-Math.max(B.lo[k],C.lo[k])+1;if(w<=0){v=0;break;}v*=w;}if(v>bv){bv=v;best=o;}}
    if(!best)return null;
    if(it.parent)detach(it);
    const J=Core.mul(ginv(best.src.asm),it.src.asm),b=it.topo.bb,c=Core.apply(Float64Array.from([0,1,2].map(k=>(b.lo[k]+b.hi[k])/2)),J,Float64Array);
    let n=surfNormal(best,c,Math.max(2,Math.hypot(...b.size)*0.08))||[0,0,1];const a=Math.abs(n[0])<0.9?[1,0,0]:[0,1,0],u0=[n[1]*a[2]-n[2]*a[1],n[2]*a[0]-n[0]*a[2],n[0]*a[1]-n[1]*a[0]],lu=Math.hypot(...u0),u=u0.map(x=>x/lu),v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
    it.parent=best;it.fit=null;it.joint={R:J.R,t:J.t,n,u,v,c:[c[0],c[1],c[2]],spin:0,depth:0,du:0,dv:0};placeAll();
    return {target:best,fromFile:true};
  }
  async function autoSeat(it){
    const inSub=x=>{for(let y=x;y;y=y.parent)if(y===it)return true;return false;};
    {const r=seatFromFile(it,inSub);if(r)return r;}
    const grow=(o,seed)=>{try{return Core.growRegion(o.pos,o.topo,seed,tol());}catch(_){return null;}};
    const mine=regionsOf(it).slice().sort((a,b)=>b.area-a.area).slice(0,8).map(r=>grow(it,r.seed)).filter(g=>g&&g.area>0&&g.boundary&&g.boundary.length);
    if(!mine.length)return null;
    const sigs=mine.map(g=>Core.shapeSig(g)),lo=Math.min(...mine.map(g=>g.area))*0.5,hi=Math.max(...mine.map(g=>g.area))*2;
    let last=performance.now();const others=all().filter(o=>!inSub(o)),cands=[];
    for(const o of others){
      const cand=regionsOf(o).filter(r=>r.area>=lo&&r.area<=hi).sort((a,b)=>b.area-a.area).slice(0,12);
      for(const r of cand){if(performance.now()-last>120){await tick();last=performance.now();}
        const g=grow(o,r.seed);if(!g||!g.boundary||!g.boundary.length)continue;const gs=Core.shapeSig(g);
        mine.forEach((m,i)=>{if(g.area<m.area*0.5||g.area>m.area*2)return;const raw=Core.matchScore(m,sigs[i],g,gs);if(raw<0.6)cands.push({s:raw-0.04*Math.log(m.area),raw,o,g,m});});}}
    if(!cands.length)return null;
    /* Benzer görünen yüzeyler gerçekten oturuyor mu: en iyi 12 aday denenir, her birinde parçanın yüzeyinin ne kadarı karşıya değiyor
       (0.5 mm) ve ne kadarı karşının içine giriyor ölçülür; en çok değen, en az giren seçilir. */
    cands.sort((a,b)=>a.s-b.s);const trial=cands.slice(0,12);
    /* Eski hali sakla: daha iyi bir yer bulunamazsa parça olduğu yerde kalsın (önceden kopup tablaya fırlıyordu). */
    const keep={parent:it.parent,joint:it.joint,fit:it.fit,off:[...it.off]},restore=()=>{Object.assign(it,{parent:keep.parent,joint:keep.joint,fit:keep.fit,off:[...keep.off]});placeAll();};
    const tp=it.pos,ns=Math.min(2500,tp.length/9|0),step=Math.max(1,Math.floor(tp.length/9/ns)),smp=[];
    for(let t=0;t<tp.length/9;t+=step){const i=t*9;smp.push([(tp[i]+tp[i+3]+tp[i+6])/3,(tp[i+1]+tp[i+4]+tp[i+7])/3,(tp[i+2]+tp[i+5]+tp[i+8])/3]);}
    const tcache=new Map(),tgtOf=o=>{let c=tcache.get(o);if(c)return c;
      const M=world(o),p=o.pos,n=p.length/3,W=new Float64Array(p.length);for(let i=0;i<n;i++)for(let k=0;k<3;k++)W[3*i+k]=M.R[3*k]*p[3*i]+M.R[3*k+1]*p[3*i+1]+M.R[3*k+2]*p[3*i+2]+M.t[k];
      const idx=new Uint32Array(n);for(let i=0;i<n;i++)idx[i]=i;const inside=Core.insideTester(W,idx);
      /* yüzeye yakınlık: üçgenlere gerçek uzaklık (iri üçgenli modellerde köşe uzaklığı yanıltır) */
      const cs=2,K=1<<17,key=(x,y,z)=>(x*K+y)*K+z,g=new Map(),TD=new Float64Array(n/3*16);
      for(let t=0;t<n/3;t++){const a=9*t,o2=16*t;for(let j=0;j<9;j++)TD[o2+j]=W[a+j];TD[o2+9]=(W[a]+W[a+3]+W[a+6])/3;TD[o2+10]=(W[a+1]+W[a+4]+W[a+7])/3;TD[o2+11]=(W[a+2]+W[a+5]+W[a+8])/3;
        TD[o2+12]=Math.sqrt(Math.max(...[0,3,6].map(j=>(W[a+j]-TD[o2+9])**2+(W[a+j+1]-TD[o2+10])**2+(W[a+j+2]-TD[o2+11])**2)));
        const l=[0,1,2].map(k=>Math.floor((Math.min(W[a+k],W[a+3+k],W[a+6+k])+5e4)/cs)),h=[0,1,2].map(k=>Math.floor((Math.max(W[a+k],W[a+3+k],W[a+6+k])+5e4)/cs));
        if((h[0]-l[0]+1)*(h[1]-l[1]+1)*(h[2]-l[2]+1)>20000)continue;
        for(let x=l[0];x<=h[0];x++)for(let y=l[1];y<=h[1];y++)for(let z=l[2];z<=h[2];z++){const k=key(x,y,z);let e=g.get(k);if(!e)g.set(k,e=[]);e.push(t);}}
      c={W,inside,near:(q)=>{const cx=Math.floor((q[0]+5e4)/cs),cy=Math.floor((q[1]+5e4)/cs),cz=Math.floor((q[2]+5e4)/cs);
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let d=-1;d<=1;d++){const e=g.get(key(cx+a,cy+b,cz+d));if(!e)continue;
          for(const t of e){const o2=16*t;if(Math.sqrt((q[0]-TD[o2+9])**2+(q[1]-TD[o2+10])**2+(q[2]-TD[o2+11])**2)-TD[o2+12]>0.5)continue;cpt(q[0],q[1],q[2],TD,o2);if((SC[0]-q[0])**2+(SC[1]-q[1])**2+(SC[2]-q[2])**2<0.25)return true;}}return false;}};
      tcache.set(o,c);return c;};
    const quality=o=>{const T=tgtOf(o),M=world(it);let touch=0,inn=0;
      for(const s of smp){const q=[0,1,2].map(k=>M.R[3*k]*s[0]+M.R[3*k+1]*s[1]+M.R[3*k+2]*s[2]+M.t[k]);if(T.near(q))touch++;else if(T.inside(q))inn++;}return (touch-3*inn)/smp.length;};
    /* şimdiki yerinin puanı: zaten iyi oturuyorsa yerinden oynatma */
    const tg=new Set(trial.map(c=>c.o));if(keep.parent)tg.add(keep.parent);let q0=0;tg.forEach(o=>{q0=Math.max(q0,quality(o));});
    if(it.parent)detach(it);
    let pick=null;
    for(const c of trial){await tick();detach(it);
      mount({item:c.o,region:c.g},{item:it,region:c.m},false);placeAll();c.q=quality(c.o);if(!pick||c.q>pick.q)pick=c;}
    const best=pick;detach(it);
    if(!best||best.q<=0||best.q<=q0+0.05){restore();return {stay:true,q0};}
    mount({item:best.o,region:best.g},{item:it,region:best.m});placeAll();
    let f=null;try{f=fitSnug(it,Math.max(1,+$("gapMax").value||1));}catch(_){}
    return {target:best.o,score:best.raw,touch:best.q,fit:f};
  }
  let REG=2e-3;
  function fitSnug(it,r){
    const root=rootOf(it),sub=new Set(group(it).filter(x=>{for(let y=x;y;y=y.parent)if(y===it)return true;return false;}));
    /* hedef yüzey ızgarası (seçili parçanın kutusu + 3r içinde) */
    const e=rext(it),t0=world(it).t,lo=[0,1,2].map(k=>e.lo[k]+t0[k]-3*r),hi=[0,1,2].map(k=>e.hi[k]+t0[k]+3*r),cs=r,K=1<<17,key=(x,y,z)=>(x*K+y)*K+z;
    const others=group(root).filter(x=>{if(sub.has(x))return false;const f=rext(x),t=world(x).t;for(let k=0;k<3;k++)if(f.hi[k]+t[k]<lo[k]||f.lo[k]+t[k]>hi[k])return false;return true;});if(!others.length)return null;
    const grid=new Map(),TD=[];
    others.forEach(o=>surfSet(o).forEach(q=>{const T=q.p.tris,W=q.W;for(let t=0;t<T.length;t+=3){const a=T[t]*3,b=T[t+1]*3,c=T[t+2]*3;
      let out=false;for(let k=0;k<3;k++)if(Math.max(W[a+k],W[b+k],W[c+k])<lo[k]||Math.min(W[a+k],W[b+k],W[c+k])>hi[k])out=true;if(out)continue;
      const l=[0,1,2].map(k=>Math.floor((Math.min(W[a+k],W[b+k],W[c+k])-lo[k])/cs)),h=[0,1,2].map(k=>Math.floor((Math.max(W[a+k],W[b+k],W[c+k])-lo[k])/cs));
      if((h[0]-l[0]+1)*(h[1]-l[1]+1)*(h[2]-l[2]+1)>4096)continue;const id=TD.length/16;
      const ax=W[a],ay=W[a+1],az=W[a+2],bx=W[b],by=W[b+1],bz=W[b+2],cx=W[c],cy=W[c+1],cz=W[c+2],mx=(ax+bx+cx)/3,my=(ay+by+cy)/3,mz=(az+bz+cz)/3,e1x=bx-ax,e1y=by-ay,e1z=bz-az,e2x=cx-ax,e2y=cy-ay,e2z=cz-az;
      let nx=(e1y*e2z-e1z*e2y)*q.sgn,ny=(e1z*e2x-e1x*e2z)*q.sgn,nz=(e1x*e2y-e1y*e2x)*q.sgn;const L=Math.hypot(nx,ny,nz)||1;nx/=L;ny/=L;nz/=L;
      TD.push(ax,ay,az,bx,by,bz,cx,cy,cz,mx,my,mz,Math.sqrt(Math.max((ax-mx)**2+(ay-my)**2+(az-mz)**2,(bx-mx)**2+(by-my)**2+(bz-mz)**2,(cx-mx)**2+(cy-my)**2+(cz-mz)**2)),nx,ny,nz);
      for(let x=l[0];x<=h[0];x++)for(let y=l[1];y<=h[1];y++)for(let z=l[2];z<=h[2];z++){const k=key(x,y,z);let g=grid.get(k);if(!g)grid.set(k,g=[]);g.push(id);}}}));
    if(!TD.length)return null;const D=Float64Array.from(TD);
    /* seçili parçanın örnek noktaları ve normalleri (yerel → her turda dünya) */
    const S0=[];surfSet(it).forEach(q=>{const N=vnormals(q),n=q.W.length/3,step=Math.max(1,Math.floor(n/20000));for(let i=0;i<n;i+=step)S0.push([q.W[3*i],q.W[3*i+1],q.W[3*i+2],N[3*i],N[3*i+1],N[3*i+2]]);});
    const Wi0=world(it),iW0=ginv(Wi0),loc=S0.map(s=>{const p=Core.apply(Float64Array.from(s.slice(0,3)),iW0,Float64Array),nn=[0,1,2].map(k=>iW0.R[3*k]*s[3]+iW0.R[3*k+1]*s[4]+iW0.R[3*k+2]*s[5]);const L=Math.hypot(...nn)||1;return [p[0],p[1],p[2],nn[0]/L,nn[1]/L,nn[2]/L];});
    let Delta={R:[1,0,0,0,1,0,0,0,1],t:[0,0,0]},first=null,last=null;
    let use=loc;
    const pairs=(keep)=>{const M=Core.mul(Delta,Wi0),P=[],kept=[];
      for(const s of use){const p=[0,1,2].map(k=>M.R[3*k]*s[0]+M.R[3*k+1]*s[1]+M.R[3*k+2]*s[2]+M.t[k]),nn=[0,1,2].map(k=>M.R[3*k]*s[3]+M.R[3*k+1]*s[4]+M.R[3*k+2]*s[5]),L=Math.hypot(...nn)||1;
        const c=[0,1,2].map(k=>Math.floor((p[k]-lo[k])/cs));let best=r*r,bt=-1,bq=null;
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let d=-1;d<=1;d++){const g=grid.get(key(c[0]+a,c[1]+b,c[2]+d));if(!g)continue;
          for(const t of g){const o=t*16;if(Math.sqrt((p[0]-D[o+9])**2+(p[1]-D[o+10])**2+(p[2]-D[o+11])**2)-D[o+12]>Math.sqrt(best))continue;
            if((nn[0]*D[o+13]+nn[1]*D[o+14]+nn[2]*D[o+15])/L>-0.5)continue; /* yüz yüze bakmıyorlar */
            cpt(p[0],p[1],p[2],D,o);const dd=(SC[0]-p[0])**2+(SC[1]-p[1])**2+(SC[2]-p[2])**2;if(dd<best){best=dd;bt=t;bq=[SC[0],SC[1],SC[2]];}}}
        if(bt>=0){const o=bt*16;P.push([p,bq,[D[o+13],D[o+14],D[o+15]]]);if(keep)kept.push(s);}}
      if(keep){/* sonraki turlarda sadece karşısı olan noktalar (en çok 6000) */const st=Math.max(1,Math.floor(kept.length/3000));use=kept.filter((_,i)=>i%st===0);}
      return P;};
    for(let iter=0;iter<15;iter++){
      let P=pairs(iter===0);if(P.length<6)break;
      /* aykırı çiftleri at: medyanın 2.5 katından uzak olanlar (kol içindeki el gibi her yandan sarılı yerlerde yanlış eşleşmeler) */
      {const es=P.map(([p,q,n])=>Math.abs((p[0]-q[0])*n[0]+(p[1]-q[1])*n[1]+(p[2]-q[2])*n[2])).sort((a,b)=>a-b),lim=Math.max(0.05,2.5*es[es.length>>1]);
        P=P.filter(([p,q,n])=>Math.abs((p[0]-q[0])*n[0]+(p[1]-q[1])*n[1]+(p[2]-q[2])*n[2])<=lim);if(P.length<6)break;}
      const err=Math.sqrt(P.reduce((s,[p,q,n])=>s+((p[0]-q[0])*n[0]+(p[1]-q[1])*n[1]+(p[2]-q[2])*n[2])**2,0)/P.length);if(first===null)first={err,n:P.length};last={err,n:P.length};
      /* nokta-düzlem: [(p-c)×n, n]·[ω,τ] = -(p-q)·n */
      const c0=[0,1,2].map(k=>P.reduce((s,x)=>s+x[0][k],0)/P.length),A=Array.from({length:6},()=>new Float64Array(7));
      for(const [p,q,n] of P){const x=[p[0]-c0[0],p[1]-c0[1],p[2]-c0[2]],row=[x[1]*n[2]-x[2]*n[1],x[2]*n[0]-x[0]*n[2],x[0]*n[1]-x[1]*n[0],n[0],n[1],n[2]],b=-((p[0]-q[0])*n[0]+(p[1]-q[1])*n[1]+(p[2]-q[2])*n[2]);
        for(let i=0;i<6;i++){for(let j=0;j<6;j++)A[i][j]+=row[i]*row[j];A[i][6]+=row[i]*b;}}
      const tr0=A[0][0]+A[1][1]+A[2][2]+A[3][3]+A[4][4]+A[5][5];for(let i=0;i<6;i++)A[i][i]+=REG*tr0+1e-9; /* belirsiz yönlerde (düz yüzeyde kayma) yerinden fazla oynamasın */
      for(let i=0;i<6;i++){let m=i;for(let j=i+1;j<6;j++)if(Math.abs(A[j][i])>Math.abs(A[m][i]))m=j;[A[i],A[m]]=[A[m],A[i]];for(let j=i+1;j<6;j++){const f=A[j][i]/A[i][i];for(let k=i;k<7;k++)A[j][k]-=f*A[i][k];}}
      const x=new Float64Array(6);for(let i=5;i>=0;i--){let s=A[i][6];for(let k=i+1;k<6;k++)s-=A[i][k]*x[k];x[i]=s/A[i][i];}
      let w=[x[0],x[1],x[2]],ang=Math.hypot(...w),tt=[x[3],x[4],x[5]];const maxA=2*Math.PI/180;if(ang>maxA){w=w.map(v=>v*maxA/ang);ang=maxA;}
      const tl=Math.hypot(...tt);if(tl>r/2)tt=tt.map(v=>v*r/2/tl);
      const axis=ang>1e-12?w.map(v=>v/ang):[1,0,0],cA=Math.cos(ang),sA=Math.sin(ang),[ux,uy,uz]=axis;
      const Rr=[cA+ux*ux*(1-cA),ux*uy*(1-cA)-uz*sA,ux*uz*(1-cA)+uy*sA,uy*ux*(1-cA)+uz*sA,cA+uy*uy*(1-cA),uy*uz*(1-cA)-ux*sA,uz*ux*(1-cA)-uy*sA,uz*uy*(1-cA)+ux*sA,cA+uz*uz*(1-cA)];
      const step={R:Rr,t:[0,1,2].map(k=>c0[k]+tt[k]-(Rr[3*k]*c0[0]+Rr[3*k+1]*c0[1]+Rr[3*k+2]*c0[2]))};
      const nd=Core.mul(step,Delta);
      /* toplamda en fazla r kayma ve 3° dönme: parça başka bir yere kaçmasın */
      const cA0=[0,1,2].map(k=>{const b=it.topo.bb;return (b.lo[k]+b.hi[k])/2;}),pc0=Core.apply(Float64Array.from(cA0),Wi0,Float64Array),pc1=Core.apply(pc0,nd,Float64Array);
      const tot=Math.hypot(pc1[0]-pc0[0],pc1[1]-pc0[1],pc1[2]-pc0[2]),rot=Math.acos(Math.max(-1,Math.min(1,(nd.R[0]+nd.R[4]+nd.R[8]-1)/2)))*180/Math.PI;
      if(tot>r||rot>Math.min(25,Math.max(3,3*r)))break;
      Delta=nd;if(ang<1e-5&&tl<1e-4)break;if(last&&iter>2&&Math.abs(last.err-err)<0.003)break;}
    if(!first)return null;
    {const P=pairs();if(P.length)last={err:Math.sqrt(P.reduce((s,[p,q,n])=>s+((p[0]-q[0])*n[0]+(p[1]-q[1])*n[1]+(p[2]-q[2])*n[2])**2,0)/P.length),n:P.length};}
    /* yeni dünya dönüşümünü bağlantıya yaz: J' = inv(dünya(ebeveyn)) ∘ Δ ∘ dünya(parça) */
    const Wp=it.parent?world(it.parent):{R:[1,0,0,0,1,0,0,0,1],t:[0,0,0]},Jn=Core.mul(ginv(Wp),Core.mul(Delta,Wi0));
    if(it.parent){it.joint={...it.joint,R:Jn.R,t:Jn.t,spin:0,tiltA:0,tiltB:0,depth:0,du:0,dv:0};it.fit=null;}
    return {before:first,after:last};
  }
  async function closeGaps(root,r,dry,focus){
    /* focus verilirse sadece o parça ile ona değen komşuları arasındaki boşluklar ele alınır (bütün model taranmaz). */
    const all0=group(root),fb=focus?(()=>{const e=rext(focus),t=world(focus).t;return {lo:e.lo.map((v,k)=>v+t[k]-2*r),hi:e.hi.map((v,k)=>v+t[k]+2*r)};})():null;
    const boxHit=it=>{if(!fb)return true;const e=rext(it),t=world(it).t;for(let k=0;k<3;k++)if(e.hi[k]+t[k]<fb.lo[k]||e.lo[k]+t[k]>fb.hi[k])return false;return true;};
    const items=all0.filter(boxHit),fi=focus?items.indexOf(focus):-1,size=items.map(it=>Math.hypot(...it.topo.bb.size)),P=[];
    const triOut=(W,a,b,c)=>fb&&(Math.max(W[a],W[b],W[c])<fb.lo[0]||Math.min(W[a],W[b],W[c])>fb.hi[0]||Math.max(W[a+1],W[b+1],W[c+1])<fb.lo[1]||Math.min(W[a+1],W[b+1],W[c+1])>fb.hi[1]||Math.max(W[a+2],W[b+2],W[c+2])<fb.lo[2]||Math.min(W[a+2],W[b+2],W[c+2])>fb.hi[2]);
    /* Küçük parça büyüğe uyar (köşeleri büyüğün yüzeyine taşınır). Büyük parça yalnızca küçüğün seyrek, iri üçgenli yerlerinde ona doğru esner. */
    const smaller=(i,j)=>size[i]<size[j]||(size[i]===size[j]&&i<j);
    items.forEach((it,ii)=>{const M=world(it);it.src.parts.forEach(p=>{if(!isSolid(p))return;const n=p.verts.length/3,W=new Float64Array(n*3),v=p.verts;
      for(let i=0;i<n;i++){const x=v[3*i],y=v[3*i+1],z=v[3*i+2];for(let k=0;k<3;k++)W[3*i+k]=M.R[3*k]*x+M.R[3*k+1]*y+M.R[3*k+2]*z+M.t[k];}
      let vol=0;const T=p.tris;for(let t=0;t<T.length;t+=3){const a=T[t]*3,b=T[t+1]*3,c=T[t+2]*3;vol+=W[a]*(W[b+1]*W[c+2]-W[b+2]*W[c+1])-W[a+1]*(W[b]*W[c+2]-W[b+2]*W[c])+W[a+2]*(W[b]*W[c+1]-W[b+1]*W[c]);}
      P.push({ii,it,p,W,sgn:vol<0?-1:1,M});});});
    let lo=[Infinity,Infinity,Infinity];P.forEach(q=>{for(let i=0;i<q.W.length;i+=3)for(let k=0;k<3;k++)if(q.W[i+k]<lo[k])lo[k]=q.W[i+k];});
    lo=lo.map(x=>x-2*r);const K=1<<17,cs=r,key=(x,y,z)=>(x*K+y)*K+z,cell=(W,i)=>[Math.floor((W[i]-lo[0])/cs),Math.floor((W[i+1]-lo[1])/cs),Math.floor((W[i+2]-lo[2])/cs)];
    /* 1) Hangi hücrelerde iki farklı parçanın köşesi yan yana: sadece oralara bakılır. */
    const own=new Map(),mark=(k,ii)=>{const o=own.get(k);if(o===undefined)own.set(k,ii);else if(o!==ii&&o!==-1)own.set(k,-1);};
    P.forEach(q=>{const T=q.p.tris,W=q.W;for(let t=0;t<T.length;t+=3){const a=T[t]*3,b=T[t+1]*3,c=T[t+2]*3;if(triOut(W,a,b,c))continue;
      const l0=Math.floor((Math.min(W[a],W[b],W[c])-lo[0])/cs),l1=Math.floor((Math.min(W[a+1],W[b+1],W[c+1])-lo[1])/cs),l2=Math.floor((Math.min(W[a+2],W[b+2],W[c+2])-lo[2])/cs),h0=Math.floor((Math.max(W[a],W[b],W[c])-lo[0])/cs),h1=Math.floor((Math.max(W[a+1],W[b+1],W[c+1])-lo[1])/cs),h2=Math.floor((Math.max(W[a+2],W[b+2],W[c+2])-lo[2])/cs);
      if((h0-l0+1)*(h1-l1+1)*(h2-l2+1)>4096){mark(key(l0,l1,l2),q.ii);continue;}
      for(let x=l0;x<=h0;x++)for(let y=l1;y<=h1;y++)for(let z=l2;z<=h2;z++)mark(key(x,y,z),q.ii);}});
    const hot=new Set();own.forEach((o,k)=>{const z=k%K,y=Math.floor(k/K)%K,x=Math.floor(k/K/K);let mix=o===-1;
      if(!mix)for(let a=-1;a<=1&&!mix;a++)for(let b=-1;b<=1&&!mix;b++)for(let c=-1;c<=1;c++){const q=own.get(key(x+a,y+b,z+c));if(q!==undefined&&q!==o){mix=true;break;}}
      if(mix)hot.add(k);});
    if(!hot.size)return dry?new Int32Array(6):0;
    /* 2) Sıcak hücrelere değen üçgenler ızgaraya; üçgen verisi düz dizide (köşeler, merkez, yarıçap, normal). */
    const tg=new Map(),TD=[],TI=[];
    P.forEach((q,qi)=>{const T=q.p.tris,W=q.W;for(let t=0;t<T.length;t+=3){const a=T[t]*3,b=T[t+1]*3,c=T[t+2]*3;if(triOut(W,a,b,c))continue;
      const l0=Math.floor((Math.min(W[a],W[b],W[c])-lo[0])/cs),l1=Math.floor((Math.min(W[a+1],W[b+1],W[c+1])-lo[1])/cs),l2=Math.floor((Math.min(W[a+2],W[b+2],W[c+2])-lo[2])/cs),h0=Math.floor((Math.max(W[a],W[b],W[c])-lo[0])/cs),h1=Math.floor((Math.max(W[a+1],W[b+1],W[c+1])-lo[1])/cs),h2=Math.floor((Math.max(W[a+2],W[b+2],W[c+2])-lo[2])/cs);
      if((h0-l0+1)*(h1-l1+1)*(h2-l2+1)>4096)continue;let id=-1;
      for(let x=l0;x<=h0;x++)for(let y=l1;y<=h1;y++)for(let z=l2;z<=h2;z++){const k=key(x,y,z);if(!hot.has(k))continue;
        if(id<0){id=TI.length;TI.push(q.ii);const ax=W[a],ay=W[a+1],az=W[a+2],bx=W[b],by=W[b+1],bz=W[b+2],cx=W[c],cy=W[c+1],cz=W[c+2],mx=(ax+bx+cx)/3,my=(ay+by+cy)/3,mz=(az+bz+cz)/3;
          const rad=Math.sqrt(Math.max((ax-mx)**2+(ay-my)**2+(az-mz)**2,(bx-mx)**2+(by-my)**2+(bz-mz)**2,(cx-mx)**2+(cy-my)**2+(cz-mz)**2));
          const e1x=bx-ax,e1y=by-ay,e1z=bz-az,e2x=cx-ax,e2y=cy-ay,e2z=cz-az;
          TD.push(ax,ay,az,bx,by,bz,cx,cy,cz,mx,my,mz,rad,(e1y*e2z-e1z*e2y)*q.sgn,(e1z*e2x-e1x*e2z)*q.sgn,(e1x*e2y-e1y*e2x)*q.sgn);}
        let e=tg.get(k);if(!e)tg.set(k,e=[]);e.push(id);}}});
    const D=Float64Array.from(TD),O=Int32Array.from(TI);
    /* Sıcak hücrelerde hangi parçanın köşesi var: büyük parça, ancak küçüğün yakında hiç köşesi yoksa (iri üçgen) ona doğru esner. */
    const vown=new Map();P.forEach(q=>{const W=q.W;for(let i=0;i<W.length;i+=3){const k=key(Math.floor((W[i]-lo[0])/cs),Math.floor((W[i+1]-lo[1])/cs),Math.floor((W[i+2]-lo[2])/cs));if(!hot.has(k))continue;
      let s=vown.get(k);if(!s)vown.set(k,s=[]);if(!s.includes(q.ii))s.push(q.ii);}});
    const nearV=(x,y,z,j)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){const s=vown.get(key(x+a,y+b,z+c));if(s&&s.includes(j))return true;}return false;};
    /* 3) Sıcak hücredeki her köşe: başka parçanın en yakın yüzeyi r içindeyse ve köşe o parçanın dışındaysa, o yüzeye taşınır. */
    let moved=0;const eps=0,hist=new Int32Array(6);
    /* Büyük modellerde uzun sürer: arada bir sayfaya nefes aldır, ilerlemeyi göster. */
    const totalV=P.reduce((s,q)=>s+q.W.length/3,0);let doneV=0,lastY=performance.now();
    for(const q of P){const W=q.W,n=W.length/3;let out=null;if(fb&&!boxHit(q.it)){doneV+=n;continue;}
      for(let i=0;i<n;i++){if((i&4095)===0&&performance.now()-lastY>120){$("loadingText").textContent=tr("Boşluklar kapatılıyor… %{0}",Math.round((doneV+i)/totalV*100));await tick();lastY=performance.now();}const vx=W[3*i],vy=W[3*i+1],vz=W[3*i+2],cx0=Math.floor((vx-lo[0])/cs),cy0=Math.floor((vy-lo[1])/cs),cz0=Math.floor((vz-lo[2])/cs);
        if(!hot.has(key(cx0,cy0,cz0)))continue;let best=r*r,bd=r,bt=-1,bal=-1,qx=0,qy=0,qz=0;
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let d=-1;d<=1;d++){const e=tg.get(key(cx0+a,cy0+b,cz0+d));if(!e)continue;
          for(let j=0;j<e.length;j++){const t=e[j];if(O[t]===q.ii||(fi>=0&&q.ii!==fi&&O[t]!==fi))continue;const o=t*16;if(!smaller(q.ii,O[t])&&(D[o+12]<r||nearV(cx0,cy0,cz0,O[t])))continue;const dm=Math.sqrt((vx-D[o+9])**2+(vy-D[o+10])**2+(vz-D[o+11])**2);if(dm-D[o+12]>bd)continue;
            cpt(vx,vy,vz,D,o);const dd=(SC[0]-vx)**2+(SC[1]-vy)**2+(SC[2]-vz)**2;if(dd>best+1e-9)continue;
            /* Eşit uzaklıkta (köşe/kenar) en çok yüzüne bakan üçgen seçilir; yoksa içeride/dışarıda kararı yanlış çıkar. */
            const ex=vx-SC[0],ey=vy-SC[1],ez=vz-SC[2],nl=Math.hypot(D[o+13],D[o+14],D[o+15])*Math.sqrt(dd)||1,al=Math.abs(ex*D[o+13]+ey*D[o+14]+ez*D[o+15])/nl;
            if(dd<best-1e-9||al>bal){best=dd;bd=Math.sqrt(dd);bt=t;bal=al;qx=SC[0];qy=SC[1];qz=SC[2];}}}
        if(bt<0||best<1e-10)continue;const o=bt*16,dx=vx-qx,dy=vy-qy,dz=vz-qz;
        if(dx*D[o+13]+dy*D[o+14]+dz*D[o+15]<=0)continue; /* zaten karşı parçanın içinde */
        /* Sadece karşıya bakan yüzün köşeleri çekilir; ince bir kenarın arka yüzü ona eşlik eder (aşağıdaki yumuşatmayla), ezilip testere dişi olmaz. */
        if(!q.VN)q.VN=vnormals(q);if(-(dx*q.VN[3*i]+dy*q.VN[3*i+1]+dz*q.VN[3*i+2])<0.25*bd)continue;
        hist[Math.min(5,Math.floor(bd/r*5))]++;if(dry)continue;
        const w=[qx-dx/bd*eps,qy-dy/bd*eps,qz-dz/bd*eps];if(!out)out=[];out.push(i,w);moved++;}
      if(out){const disp=smoothDisp(q,out,r),iM=ginv(q.M),nv=Float64Array.from(q.p.verts);
        disp.idx.forEach((i,j)=>{const w=[W[3*i]+disp.d[3*j],W[3*i+1]+disp.d[3*j+1],W[3*i+2]+disp.d[3*j+2]];for(let k=0;k<3;k++)nv[3*i+k]=iM.R[3*k]*w[0]+iM.R[3*k+1]*w[1]+iM.R[3*k+2]*w[2]+iM.t[k];});
        q.p.verts=nv;q.dirty=true;}
      doneV+=n;}
    if(dry)return hist;
    new Set(P.filter(q=>q.dirty).map(q=>q.it)).forEach(regeom);
    return moved;
  }
  /* Köşeleri değişen modelin ekrandaki ağını ve yüzey haritasını yeniler (üçgen sırası aynı kalır). */
  function regeom(it){
    const dm=displayMesh(it.src),or=Core.orient(dm.pos),g=it.mesh.geometry;
    g.setAttribute("position",new THREE.BufferAttribute(or.pos,3));if(it.src.colored)g.setAttribute("color",new THREE.BufferAttribute(dm.col,3));g.computeVertexNormals();
    /* three.js sınır kutusunu önbellekte tutar: ağ değişince silinmezse yerleştirme eski kutuya göre yapılır (ayrılan parça uzağa gidiyordu) */
    g.boundingBox=null;g.boundingSphere=null;
    /* hayalet (değiştirici) parçalar da yeni köşelerle yeniden çizilir */
    it.mesh.children.filter(c=>c.material===matGhost).forEach(c=>{it.mesh.remove(c);c.geometry.dispose();});
    const ghosts=it.src.parts.filter(p=>!isSolid(p)&&p.subtype!=="negative_part");
    if(ghosts.length&&ghosts.length<it.src.parts.length){const gg=new THREE.BufferGeometry();gg.setAttribute("position",new THREE.BufferAttribute(Core.soup(ghosts),3));gg.computeVertexNormals();const gm=new THREE.Mesh(gg,matGhost);gm.raycast=()=>{};it.mesh.add(gm);}
    it.pos=or.pos;it.topo=Core.topology(or.pos);it._rk=null;
  }
  /* Tek gövde: gruptaki bütün katı parçaları tek ağa çevirir.
     1) Birbirine yüz yüze değen yüzeyler (kesilmiş iki yarının kesit yüzleri gibi) iki taraftan da silinir.
     2) Köşeler 0.0001 mm hassasiyetle kaynaştırılır, kesit kenarları dikişsiz birleşir.
     3) Her üçgen kendi rengini korur: farklı filamentli parçalar boya olarak yazılır.
     4) İçine pim oturan bağlantı delikleri (negatif parça) atılır; diğer negatif parçalar kalır. */
  const encState=st=>{const o=[];if(st<3)o.push(st<<2);else{o.push(12);let r=st-3;while(r>=15){o.push(15);r-=15;}o.push(r);}return o.reverse().map(x=>x.toString(16).toUpperCase()).join("");};
  function fuseGroup(root){
    const items=group(root),o=root.off,tris=[],negs=[];
    /* Gömme payı tek gövdede gereksiz: yüzler tam üst üste gelsin ki kesit kenarları dikişsiz kaynaşsın. (Geri almada eski değer döner.) */
    items.forEach(it=>{if(it.joint&&it.joint.depth>0)it.joint={...it.joint,depth:0};});
    const xf=(M,v,i)=>[M.R[0]*v[i]+M.R[1]*v[i+1]+M.R[2]*v[i+2]+M.t[0]-o[0],M.R[3]*v[i]+M.R[4]*v[i+1]+M.R[5]*v[i+2]+M.t[1]-o[1],M.R[6]*v[i]+M.R[7]*v[i+1]+M.R[8]*v[i+2]+M.t[2]-o[2]];
    const area={};
    items.forEach((it,ii)=>{const M=world(it);
      it.src.parts.forEach(p=>{
        const n=p.tris.length/3,P=new Float64Array(n*9);
        for(let t=0;t<n;t++)for(let j=0;j<3;j++){const q=xf(M,p.verts,p.tris[t*3+j]*3);P.set(q,t*9+j*3);}
        if(p.subtype==="negative_part"){negs.push({it:ii,p,P});return;}
        if(!isSolid(p))return;
        let vol=0;for(let t=0;t<n*9;t+=9)vol+=P[t]*(P[t+4]*P[t+8]-P[t+5]*P[t+7])-P[t+1]*(P[t+3]*P[t+8]-P[t+5]*P[t+6])+P[t+2]*(P[t+3]*P[t+7]-P[t+4]*P[t+6]);
        const flip=vol<0;
        for(let t=0;t<n;t++){const b=t*9;let a=[P[b],P[b+1],P[b+2]],c1=[P[b+3],P[b+4],P[b+5]],c2=[P[b+6],P[b+7],P[b+8]];if(flip){const x=c1;c1=c2;c2=x;}
          const e1=[c1[0]-a[0],c1[1]-a[1],c1[2]-a[2]],e2=[c2[0]-a[0],c2[1]-a[1],c2[2]-a[2]],nn=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],L=Math.hypot(...nn);
          area[p.extruder]=(area[p.extruder]||0)+L/2;
          tris.push({it:ii,a,b:c1,c:c2,n:L>0?nn.map(x=>x/L):[0,0,0],paint:p.paint?p.paint[t]:null,ext:p.extruder,dead:false});}});});
    /* 1) Yüz yüze temas: farklı parçalardan, ters yönlü, aynı düzlemde (0.05 mm pay) üçgenler. Üçgenin merkezi karşıdaki üçgenin üstüne düşüyorsa silinir. */
    let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    tris.forEach(T=>{for(const p of [T.a,T.b,T.c])for(let k=0;k<3;k++){if(p[k]<lo[k])lo[k]=p[k];if(p[k]>hi[k])hi[k]=p[k];}});
    const diag=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])||1,cs=Math.max(0.5,diag/220),tol=0.05,K=8192;
    const cix=(x,k)=>Math.floor((x-lo[k])/cs),cells=new Map(),ck=(a,b,c)=>(a*K+b)*K+c;
    tris.forEach((T,i)=>{if(!(T.n[0]||T.n[1]||T.n[2]))return;const l=[0,1,2].map(k=>cix(Math.min(T.a[k],T.b[k],T.c[k])-tol,k)),h=[0,1,2].map(k=>cix(Math.max(T.a[k],T.b[k],T.c[k])+tol,k));
      if((h[0]-l[0]+1)*(h[1]-l[1]+1)*(h[2]-l[2]+1)>200000)return;
      for(let x=l[0];x<=h[0];x++)for(let y=l[1];y<=h[1];y++)for(let z=l[2];z<=h[2];z++){const k=ck(x,y,z);let c=cells.get(k);if(!c)cells.set(k,c=[]);c.push(i);}});
    const over=(c,S)=>{const n=S.n,d=n[0]*(c[0]-S.a[0])+n[1]*(c[1]-S.a[1])+n[2]*(c[2]-S.a[2]);if(Math.abs(d)>tol)return false;
      const p=[c[0]-n[0]*d,c[1]-n[1]*d,c[2]-n[2]*d],e=1e-7;
      const cr=(A,B)=>{const u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],w=[p[0]-A[0],p[1]-A[1],p[2]-A[2]];return n[0]*(u[1]*w[2]-u[2]*w[1])+n[1]*(u[2]*w[0]-u[0]*w[2])+n[2]*(u[0]*w[1]-u[1]*w[0]);};
      return cr(S.a,S.b)>=-e&&cr(S.b,S.c)>=-e&&cr(S.c,S.a)>=-e;};
    let removed=0;const kill=[];
    tris.forEach(T=>{if(!(T.n[0]||T.n[1]||T.n[2]))return;const c=[(T.a[0]+T.b[0]+T.c[0])/3,(T.a[1]+T.b[1]+T.c[1])/3,(T.a[2]+T.b[2]+T.c[2])/3];
      const list=cells.get(ck(cix(c[0],0),cix(c[1],1),cix(c[2],2)));if(!list)return;
      for(const j of list){const S=tris[j];if(S.it===T.it)continue;if(T.n[0]*S.n[0]+T.n[1]*S.n[1]+T.n[2]*S.n[2]>-0.985)continue;if(over(c,S)){kill.push(T);break;}}});
    kill.forEach(T=>{T.dead=true;removed++;});
    /* 4) Pim deliği: başka bir parça (pim) çoğunlukla bu negatif parçanın içindeyse delik gereksizdir. */
    const keepNeg=negs.filter(N=>{const vs=[],ts=[];const n=N.P.length/9;for(let i=0;i<n*9;i++)vs.push(N.P[i]);for(let i=0;i<n*3;i++)ts.push(i);
      const inside=Core.insideTester(Float64Array.from(vs),Uint32Array.from(ts));
      return !items.some((it,ii)=>{if(ii===N.it)return false;const M=world(it),p=it.src.parts.filter(isSolid);let tot=0,inn=0;
        p.forEach(pp=>{const step=Math.max(1,Math.floor(pp.verts.length/3/400));for(let i=0;i<pp.verts.length/3;i+=step){tot++;if(inside(xf(M,pp.verts,i*3)))inn++;}});return tot>0&&inn/tot>0.8;});});
    /* 2) Kaynak: köşeleri yuvarlayıp eşle. */
    const live=tris.filter(T=>!T.dead),base=+Object.keys(area).sort((x,y)=>area[y]-area[x])[0]||1;
    const vmap=new Map(),verts=[],tri=new Uint32Array(live.length*3),Q=2e3;
    const vid=p=>{const k=Math.round(p[0]*Q)+","+Math.round(p[1]*Q)+","+Math.round(p[2]*Q);let id=vmap.get(k);if(id===undefined){id=verts.length/3;vmap.set(k,id);verts.push(p[0],p[1],p[2]);}return id;};
    let paintAny=false;const paint=live.map((T,i)=>{tri[i*3]=vid(T.a);tri[i*3+1]=vid(T.b);tri[i*3+2]=vid(T.c);
      let s=T.paint?Core.remapPaint(T.paint,{},T.ext!==base?T.ext:0):(T.ext!==base?encState(T.ext):null);if(s)paintAny=true;return s||"";});
    /* dejenere (kaynaktan sonra iki köşesi aynı) üçgenleri at */
    const okT=[],okP=[];for(let i=0;i<live.length;i++){const a=tri[i*3],b=tri[i*3+1],c=tri[i*3+2];if(a!==b&&b!==c&&a!==c){okT.push(a,b,c);okP.push(paint[i]);}}
    const parts=[{name:root.name,verts:Float64Array.from(verts),tris:Uint32Array.from(okT),paint:paintAny?okP.map(x=>x||null):null,extruder:base,subtype:"normal_part"}];
    keepNeg.forEach(N=>{const w=Core.weld(Float32Array.from(N.P));parts.push({name:N.p.name,verts:w.verts,tris:w.tris,paint:null,extruder:N.p.extruder,subtype:N.p.subtype});});
    const anyCol=items.some(it=>it.src.colored),cols=items.map(it=>it.src.colours).find(Boolean)||null;
    return {src:{name:root.name+" "+tr("(tek gövde)"),fused:true,colored:anyCol||paintAny,colours:cols,fileKey:root.src.fileKey,asm:null,parts},removed,dropped:negs.length-keepNeg.length,count:items.length};
  }
  function surfNormal(it,c,rad){
    const p=it.pos,r2=rad*rad;let sx=0,sy=0,sz=0,sa=0;
    for(let i=0;i<p.length;i+=9){const mx=(p[i]+p[i+3]+p[i+6])/3-c[0],my=(p[i+1]+p[i+4]+p[i+7])/3-c[1],mz=(p[i+2]+p[i+5]+p[i+8])/3-c[2];if(mx*mx+my*my+mz*mz>r2)continue;
      const ax=p[i+3]-p[i],ay=p[i+4]-p[i+1],az=p[i+5]-p[i+2],bx=p[i+6]-p[i],by=p[i+7]-p[i+1],bz=p[i+8]-p[i+2],nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
      sx+=nx;sy+=ny;sz+=nz;sa+=Math.hypot(nx,ny,nz);}
    const L=Math.hypot(sx,sy,sz);return sa>0&&L>0.35*sa?[sx/L,sy/L,sz/L]:null;}
  /* Renge göre böl: seçili modelin renk bölgeleri ayrı parçalar olur (kakma), gövde yerinde kalır; hepsi birbirine bağlı doğar. */
  function colourCount(it){const s=new Set();it.src.parts.filter(isSolid).forEach(p=>{s.add(p.extruder);if(p.paint)p.paint.forEach(x=>{if(x){const c=ps(x);if(c)s.add(c);}});});return s.size>1;}
  async function colorSplitItem(it){
    const mode="each",maxC=Math.max(1,+$("maxFil").value||4);let repaired=0;
    const opt={maxC,colours:it.src.colours||(S.pal.length?S.pal:null),depth:Math.max(0.4,+$("splitDepth").value||1.6),pinDia:Math.max(0,+$("pinDia").value||0),pinLen:Math.max(0,+$("pinLen").value||0),clearance:Math.max(0,+$("pinClr").value||0),fitGap:Math.max(0,+$("fitGap").value||0),shrink:Math.max(0,+$("shrinkBorder").value||0),minArea:15};
    const solids=it.src.parts.filter(isSolid),others=it.src.parts.filter(p=>!isSolid(p)),bodyParts=[],pieces=[];let loose=0,dropped=0,small=0,nCut=0,nInlay=0,nLock=0;
    /* kesim dikişe tam oturmadığında parçada kalan başka renkli yüzler boya olarak kalır (AMS ile o renkte basılır) */
    const paintOf=(cols,base)=>{if(!cols)return null;let any=false;const o=Array.from(cols,c=>{if(c===base)return "";any=true;return encState(c);});return any?o:null;};
    for(let p of solids){
      const hasCol=(p.paint&&p.paint.some(Boolean));if(!hasCol){bodyParts.push(p);continue;}
      const cols=it.src.colours||S.pal||[];S.splitProgress=[];
      opt.onPiece=async x=>{S.splitProgress.push({name:it.name+" · "+tr("renk")+" "+x.colour,hex:cols[x.colour-1]?cols[x.colour-1].slice(0,7):null,mode:x.mode});
        $("loadingText").textContent=tr("Renge göre bölünüyor… {0} parça ayrıldı",S.splitProgress.length);renderList();await tick();};
      let r;if(mode==="budget"){$("loadingText").textContent=tr("Renkler ayrılıyor, küçük parçalar komşusuna katılıyor, en çok {0} renkli en az parça aranıyor… (büyük modelde birkaç dakika sürer)",maxC);await tick();
        r=await Core.budgetSplit(p,{...opt,onStep:tick});}
      else r=await Core.colorSplit(p,opt);
      /* küçük renk ayrıntıları (göz irisi) parçaların üstünde boya olarak geri gelir */
      {const pb=Core.paintBack(p,[r.body,...r.pieces],0.35,Math.max(30,2*opt.minArea));r.body.cols=pb[0];r.pieces.forEach((q,i)=>{q.cols=pb[i+1];});}
      S.splitProgress=null;small+=r.small;nCut+=r.cut;nInlay+=r.inlay;
      {const sp=Core.shellSplit({verts:r.body.verts,tris:r.body.tris,cols:r.body.cols,raw:r.body.raw,pins:r.body.pins||[],holes:r.body.holes});dropped+=sp.dropped;
        const b0=sp.shells[0];r.body={...r.body,verts:b0.verts,tris:b0.tris,cols:b0.cols,raw:b0.raw,pins:b0.pins,holes:b0.holes};
        sp.shells.slice(1).forEach(s=>{loose++;pieces.push({...s,col:r.base,mode:"cut"});});}
      bodyParts.push({name:p.name,verts:r.body.verts,tris:r.body.tris,raw:r.body.raw,paint:paintOf(r.body.cols,r.base),extruder:r.base,subtype:"normal_part",extra:p.extra});
      r.body.holes.forEach((hm,k)=>bodyParts.push({name:tr("pim deliği")+" "+(k+1),verts:hm.verts,tris:hm.tris,paint:null,extruder:r.base,subtype:"negative_part",connector:true,link:hm.link}));
      (r.body.pins||[]).forEach((pm,k)=>bodyParts.push({name:tr("pim")+" "+(k+1),verts:pm.verts,tris:pm.tris,paint:null,extruder:r.base,subtype:"normal_part",connector:true,link:pm.link}));
      r.pieces.forEach(pc=>{const sp=Core.shellSplit(pc);dropped+=sp.dropped;sp.shells.forEach((s,k)=>{if(k)loose++;pieces.push(s);});});nLock+=r.unlocked||0;}
    /* birbirine kilitlenen küçük parçalar (göz beyazı ile çerçevesi) tek boyalı parça olur */
    let locked=0;{const lk=Core.lockMerge(pieces,{maxDim:25,frac:0.4,fitGap:opt.fitGap});if(lk.merged){pieces.length=0;pieces.push(...lk.pieces);locked=lk.merged;}}
    /* farklı filamentli katı parçalar (boyasız) da ayrı parça sayılır */
    const exts=[...new Set(bodyParts.filter(p=>p.subtype!=="negative_part").map(p=>p.extruder))];
    if(!pieces.length&&exts.length<2)return null;
    const mk=(name,parts)=>({name,colored:true,colours:it.src.colours||(S.pal.length?S.pal:null),fileKey:it.src.fileKey,asm:null,parts});
    const body=mkItem(mk(it.name+" · "+tr("gövde"),[...bodyParts,...others]),false);const sg={id:Math.random().toString(36).slice(2),fitGap:opt.fitGap};body.split={group:sg.id,fitGap:sg.fitGap,role:"body"};
    body.parent=it.parent;body.joint=it.joint?{...it.joint}:null;body.fit=null;body.off=[...it.off];S.parts.push(body);
    all().forEach(c=>{if(c.parent===it){c.parent=body;}});
    const made=[];
    pieces.forEach((pc,k)=>{const parts=[{name:tr("renk")+" "+pc.col,verts:pc.verts,tris:pc.tris,raw:pc.raw,paint:paintOf(pc.cols,pc.col),extruder:pc.col,subtype:"normal_part"}];
      pc.pins.forEach((pm,j)=>parts.push({name:tr("pim")+" "+(j+1),verts:pm.verts,tris:pm.tris,paint:null,extruder:pc.col,subtype:"normal_part",connector:true,link:pm.link}));
      pc.holes.forEach((hm,j)=>parts.push({name:tr("pim deliği")+" "+(j+1),verts:hm.verts,tris:hm.tris,paint:null,extruder:pc.col,subtype:"negative_part",connector:true,link:hm.link}));
      const x=mkItem(mk(it.name+" · "+tr("renk")+" "+pc.col+" #"+(k+1),parts),false);x.split={group:sg.id,fitGap:sg.fitGap,role:"piece"};
      const n=pc.normal,a=Math.abs(n[0])<0.9?[1,0,0]:[0,1,0];
      const uu=(()=>{const c=[n[1]*a[2]-n[2]*a[1],n[2]*a[0]-n[0]*a[2],n[0]*a[1]-n[1]*a[0]],L=Math.hypot(...c);return c.map(v=>v/L);})(),vv=[n[1]*uu[2]-n[2]*uu[1],n[2]*uu[0]-n[0]*uu[2],n[0]*uu[1]-n[1]*uu[0]];
      x.parent=body;x.joint={R:[1,0,0,0,1,0,0,0,1],t:[0,0,0],n:[n[0],n[1],n[2]],u:uu,v:vv,c:[...pc.centroid],spin:0,depth:0,du:0,dv:0};S.parts.push(x);made.push(x);});
    removeItem(it);
    return {body,pieces:made,pins:pieces.reduce((s,p)=>s+p.pins.length,0)+bodyParts.filter(p=>p.connector&&p.subtype==="normal_part").length,small,cut:nCut,inlay:nInlay,unlocked:nLock,mode,repaired,maxC,loose,dropped,locked};
  }
  function placeBeside(it,W){
    if(W){/* ayrılmadan önceki dönüşü koru: yerel köşeleri döndürüp yeniden yerleştirmek yerine, ayrı model olarak kalan kök dönüşü I olduğundan
             parçanın kendi şeklini dünya duruşuna çevir */
      const R=W.R;if(Math.abs(R[0]-1)+Math.abs(R[4]-1)+Math.abs(R[8]-1)>1e-9){const M={R,t:[0,0,0]};it.src.parts.forEach(p=>{p.verts=Core.apply(p.verts,M,Float64Array);});it.src.asm=it.src.asm?Core.mul(it.src.asm,ginv(M)):null;regeom(it);
        /* ona bağlı parçaların bağlantısı yeni yerel düzene çevrilir */
        all().forEach(c=>{if(c.parent!==it||!c.joint)return;const j=c.joint,J=Core.mul(M,Core.jointM(j)),rv=x=>[R[0]*x[0]+R[1]*x[1]+R[2]*x[2],R[3]*x[0]+R[4]*x[1]+R[5]*x[2],R[6]*x[0]+R[7]*x[1]+R[8]*x[2]];
          c.joint={...j,R:J.R,t:J.t,n:rv(j.n),u:rv(j.u),v:rv(j.v),c:rv(j.c),spin:0,tiltA:0,tiltB:0,depth:0,du:0,dv:0};});}}
    it.off=[0,0,0];placeAll();
    const others=all().filter(o=>!group(it).includes(o)),B=boxOf(others.length?others:[it]),b=boxOf(group(it));
    it.off=[B.max.x+10-b.min.x,(B.min.y+B.max.y)/2-(b.min.y+b.max.y)/2,S.plateZ-b.min.z];placeAll();
  }
  function assemble(){
    const list=asmItems();if(list.length<2)return;
    const byFile=new Map();let dowels=0;list.forEach(it=>{if(it.src.dowel){detach(it);dowels++;return;}const k=(it.src.fileKey||"")+"|"+(it.src.asmSet||"");(byFile.get(k)||byFile.set(k,[]).get(k)).push(it);});
    pushUndo();let placed=0,root0=null,loose=0;const roots=[];
    for(const group of byFile.values()){if(group.length<2)continue;
      const root=group.reduce((a,b)=>Math.hypot(...b.topo.bb.size)>Math.hypot(...a.topo.bb.size)?b:a);
      group.forEach(it=>{all().forEach(c=>{if(c.parent===it&&!group.includes(c))detach(c);});detach(it);});
      const T=contactTree(group,root);
      if(![...T.par].some(x=>x>=0)){loose+=group.length;continue;} /* bu kümede birbirine değen hiçbir şey yok: montaj bilgisi gerçek değil */
      loose+=[...T.par].filter(x=>x===-2).length;
      roots.push(root);
      group.forEach((it,i)=>{const pi=T.par[i];if(pi<0)return;const par=group[pi],iP=ginv(par.src.asm),J=Core.mul(iP,it.src.asm);
        /* Temas noktası ve itme yönü (bağlı olduğu parçanın kendi koordinatlarında): temastan parçanın ortasına doğru. */
        const cA=T.contact(i,pi)||T.centre(i),mid=T.centre(i),c=Core.apply(Float64Array.from(cA),iP,Float64Array),m=Core.apply(Float64Array.from(mid),iP,Float64Array);
        let nn=[m[0]-c[0],m[1]-c[1],m[2]-c[2]],L=Math.hypot(...nn);nn=L>1e-6?nn.map(x=>x/L):[0,0,1];
        /* Daha iyisi: bağlı olduğu parçanın temas yerindeki yüzey normali (dışa doğru). Gömme parçayı o yüzeye dik iter.
           Halka gibi her yönden saran temaslarda normaller birbirini götürür; o zaman merkez yönü kalır. */
        const sn=surfNormal(par,c,Math.max(2,Math.hypot(...it.topo.bb.size)*0.08));if(sn&&sn[0]*nn[0]+sn[1]*nn[1]+sn[2]*nn[2]>-0.2)nn=sn;
        const a=Math.abs(nn[0])<0.9?[1,0,0]:[0,1,0],uu0=[nn[1]*a[2]-nn[2]*a[1],nn[2]*a[0]-nn[0]*a[2],nn[0]*a[1]-nn[1]*a[0]],lu=Math.hypot(...uu0),uu=uu0.map(x=>x/lu);
        const vv=[nn[1]*uu[2]-nn[2]*uu[1],nn[2]*uu[0]-nn[0]*uu[2],nn[0]*uu[1]-nn[1]*uu[0]];
        it.parent=par;it.fit=null;it.joint={R:J.R,t:J.t,n:nn,u:uu,v:vv,c:[c[0],c[1],c[2]],spin:0,depth:0,du:0,dv:0};placed++;});}
    /* Birden çok küme ya da serbest parça kaldıysa ana modelin sağına dizilir; iç içe girmezler. */
    placeAll();roots.forEach(settle);if(roots.length>1||loose||dowels)arrange();
    root0=anchorRoot();S.active=null;clearTarget();refresh();if(root0)focus(group(root0));
    const head=roots.length>1?tr("{0} parça dosyadaki montaj konumuna yerleşti. Dosyada ayrı montajlanmış {1} küme var (ör. kesilmiş şapka); her biri kendi içinde birleşti ve yan yana dizildi. Kümeyi yerine koymak için iki yüzeye sırayla tıkla.",placed,roots.length)
      :tr("{0} parça dosyadaki montaj konumuna yerleşti. Her parça değdiği parçaya bağlandı: birini ayarlayınca ona bağlı olanlar da gelir, Derinlik parçayı bağlı olduğu yere iter.",placed);
    msg(head+" "+tr("Dosyadaki montaj bilgisi tasarımcının kaydettiği gibidir; dosya hatalı ya da eksik kaydedildiyse parçalar yanlış yere gidebilir. Sonucu kontrol et, gerekirse Ctrl+Z.")+(loose?" "+tr("{0} parçanın dosyada gerçek montaj konumu yok (tasarımcı onları sonradan bir araya toplamış); serbest bırakıldı, yüzeylerine tıklayarak yerine koy.",loose):"")+(dowels?" "+tr("{0} bağlantı pimi (dowel) ayrı basılacak parça olarak yanına dizildi; baskıdan sonra deliklerine takılır.",dowels):""),"ok");
  }
  async function loadFiles(files){
    if(!files.length)return;pushUndo();
    try{
      msg("Okunuyor…");
      const srcs=[];
      for(const [i,f] of files.entries()){
        await busy("Okunuyor: {0} ({1}/{2})",f.name,i+1,files.length);
        const buf=await f.arrayBuffer(),pk=buf.byteLength>4&&new DataView(buf).getUint32(0,true)===0x04034b50;
        if(pk||/\.3mf$/i.test(f.name)){
          const r=await Core.parse3MF(buf);
          if(r.colours&&!S.pal.length){S.pal.push(...r.colours.map(c=>c.slice(0,7)));S.palOrigin.push(...r.colours.map((_,i)=>i));S.project=r.project;}
          const fk=f.name+"#"+(++fileSeq);r.items.forEach(s=>{s.colours=r.colours?S.pal:null;s.fileKey=fk;srcs.push(...splitLoose(s));});
        }else{const w=Core.weld(Core.parseSTL(buf));srcs.push({name:f.name,colored:false,parts:[{name:f.name,verts:w.verts,tris:w.tris,paint:null,extruder:1}]});}
      }
      all().filter(p=>p.sample).forEach(removeItem);
      await busy("Modeller hazırlanıyor ({0} model)…",srcs.length);
      /* Ana model yok: hepsi tablaya konur, en büyük grup ortada kalır, gerisi önüne dizilir. */
      srcs.forEach(addPart);arrange();
      if(asmItems().length>1)msg("{0} model yüklü. Bu dosyada tasarımcının montaj bilgisi var: Montaja göre birleştir ile hepsini tek tıkla yerine koyabilirsin.","ok",all().length);
      else msg("{0} model yüklü. İki modelde birbirine değecek yüzeylere sırayla tıkla.","",all().length);
    }catch(err){msg(err.message||"Dosya okunamadı.","warn");}
    idle();
    if(narrow.matches&&all().length)setMenu(false);
    refresh();frame();
  }
  $("filePart").addEventListener("change",e=>{loadFiles([...e.target.files]);e.target.value="";});
  function loadSample(){
    pushUndo();all().forEach(removeItem);resetPal();
    const s=Core.sample(),mk=(pos,name)=>{const w=Core.weld(pos);return {name,colored:false,parts:[{name,verts:w.verts,tris:w.tris,paint:null,extruder:1}]};};
    addPart(mk(s.body,tr("örnek-gövde")));s.parts.forEach((p,i)=>addPart(mk(p,tr("örnek-parça-{0}",i+1))));all().forEach(p=>{p.sample=true;});
    arrange();refresh();frame();
    msg("Örnek: bir gövde, iki parça. Birbirine değecek iki yüzeye sırayla tıkla.");
  }
  $("btnSample").addEventListener("click",loadSample);
  $("btnReset").addEventListener("click",()=>{pushUndo();all().forEach(removeItem);resetPal();buildGrid();refresh();msg("Temizlendi. Menüden modellerini yükle.");});
  $("tol").addEventListener("input",()=>{
    $("tolOut").textContent=$("tol").value+"°";
    const t=S.target;if(t){const reg=Core.growRegion(t.item.pos,t.item.topo,t.seed,tol());if(reg)setTarget(t.item,reg,t.seed);}
    refresh();
  });
  const setParam=(k,v)=>{const a=S.active;if(a&&a.joint){pushUndo("param"+k+a.name);a.joint[k]=v;light();}};
  /* Açı: kaydırıcı kaba ayar, kutu elle giriş (0,1° adım), ±1° ve ±90° düğmeleri. Değer hep -180..180 aralığına sarılır. */
  const wrap=v=>{v=((v+180)%360+360)%360-180;return v===-180?180:v;};
  const setSpin=(v,from)=>{v=r1(wrap(v));if(from!=="range")$("spin").value=v;if(from!=="num")$("spinNum").value=v;setParam("spin",v);};
  $("spin").addEventListener("input",()=>setSpin(+$("spin").value,"range"));
  $("spinNum").addEventListener("input",()=>{const v=parseFloat(String($("spinNum").value).replace(",","."));if(Number.isFinite(v)&&v>=-180&&v<=180)setSpin(v,"num");});
  $("spinNum").addEventListener("change",()=>{const v=parseFloat(String($("spinNum").value).replace(",","."));setSpin(Number.isFinite(v)?v:+$("spin").value);});
  document.querySelectorAll("[data-spin]").forEach(b=>b.addEventListener("click",()=>setSpin(+$("spin").value+(+b.dataset.spin))));
  ["tiltA","tiltB"].forEach(id=>$(id).addEventListener("input",()=>{const v=parseFloat(String($(id).value).replace(",","."));if(Number.isFinite(v))setParam(id,Math.max(-90,Math.min(90,v)));}));
  /* Gömme sadece seçili parçaya ait: başka parçaya geçince onun kendi değeri görünür; yeni oturtmalar hep varsayılan 0.1 mm ile başlar. */
  $("depth").addEventListener("input",()=>{const v=$("depth").value;if(v===""||v==="-"||isNaN(+v))return;setParam("depth",+v);});
  ["du","dv"].forEach(id=>$(id).addEventListener("input",()=>setParam(id,+$(id).value||0)));
  $("plate").addEventListener("input",()=>{buildGrid(true);output();render();});
  $("btnDetach").addEventListener("click",()=>{if(S.active&&S.active.parent){pushUndo();const host=S.active.parent,me=S.active;
    /* ayrılan parça bulunduğu yerden düşmesin: dünyadaki duruşunu koruyarak bütün modellerin sağına, tablaya, düzgünce konur */
    const W=world(me);detach(me);placeBeside(me,W);settle(host);msg("Model ayrıldı, yanına kondu.");refresh();}});
  $("btnDelSel").addEventListener("click",()=>{if(S.active){pushUndo();const n=S.active.name,host=S.active.parent;removeItem(S.active);if(host)settle(host);msg("{0} silindi.","",n);refresh();}});
  $("btnUnpaint").addEventListener("click",()=>{const a=S.active;if(!a)return;pushUndo();let n=0;a.src.parts.filter(isSolid).forEach(p=>{if(p.paint){n+=p.paint.filter(Boolean).length;p.paint=null;p._uses=null;}});a._cs=null;
    recolour(a);msg("{0}: {1} boyalı üçgenin boyası kaldırıldı; parça tek renk, kendi filamentiyle basılacak.","ok",a.name,n);refresh();});
  $("maxFil").addEventListener("input",()=>{output();renderFilBtns();});
  $("btnAddFil").addEventListener("click",()=>{pushUndo();const def=["#ffffff","#1b1b1b","#d92b2b","#2b6fd9","#f2c230","#3fae49","#9b4dca","#ff8a2b"];
    S.pal.push(def[S.pal.length%def.length]);S.palOrigin.push(-1);all().forEach(it=>{if(!it.src.colours&&it.src.colored)it.src.colours=S.pal;});
    msg("{0} numaralı renk eklendi. Rengini kutuya tıklayarak seç, sonra bir parçayı ona al.","ok",S.pal.length);renderPalette(true);refresh();});
  $("btnPruneFil").addEventListener("click",pruneFil);
  $("btnAssemble").addEventListener("click",assemble);
  $("btnAuto").addEventListener("click",async()=>{const a=S.active;if(!a)return;pushUndo();await busy("Uyan yüzeyler aranıyor…");
    try{const r=await autoSeat(a);placeAll();
      if(!r)msg("{0} için birbirine uyan yüzey bulunamadı. İki yüzeye sırayla tıklayarak elle oturt.","warn",a.name);
      else if(r.fromFile){settle(a);msg("{0}, dosyadaki montaj bilgisine göre {1} ile birlikte tasarımcının koyduğu yere geri kondu.","ok",a.name,r.target.name);}
      else if(r.stay)msg("{0} için şimdiki yerinden daha iyi oturan bir yer bulunamadı; olduğu yerde bırakıldı.","",a.name);
      else{settle(a);msg("{0}, {1} üzerindeki en iyi uyan yüzeye oturdu (benzerlik farkı {2}). Yanlışsa Ctrl+Z ile geri al, ya da yüzeylere tıklayarak elle oturt.","ok",a.name,r.target.name,fmt(r.score,2));}}
    catch(err){msg(err.message||"Oturtulamadı.","warn");}
    idle();refresh();});
  $("btnMesh").addEventListener("click",async()=>{const a=S.active;if(!a)return;await busy("Mesh kontrol ediliyor…");
    try{const tot={open:0,nonManifold:0,flipped:0,degenerate:0,duplicate:0,inverted:0,crumbs:0,problems:0},fix={holes:0,flipped:0,crumbs:0,inverted:0};let changed=false,undo=false;
      for(let k=0;k<a.src.parts.length;k++){const p=a.src.parts[k];if(!isSolid(p))continue;const ck=Core.meshCheck(p.verts,p.tris);Object.keys(tot).forEach(x=>tot[x]+=ck[x]);
        if(!ck.problems)continue;if(!undo){pushUndo();undo=true;}const R=Core.meshRepair(p.verts,p.tris,p.paint);a.src.parts[k]={...p,verts:R.verts,tris:R.tris,paint:R.paint};
        Object.keys(fix).forEach(x=>fix[x]+=R.report[x]);changed=true;}
      if(changed){regeom(a);placeAll();}
      if(!tot.problems)msg("{0}: mesh temiz. Açık kenar, ters yüz, tekrar eden ya da sıfır alanlı üçgen yok.","ok",a.name);
      else{let left=0;a.src.parts.filter(isSolid).forEach(p=>{left+=Core.meshCheck(p.verts,p.tris).problems;});
        msg("{0}: {1} sorun bulundu (açık kenar {2}, çok yüzlü kenar {3}, ters yüz {4}, sıfır alanlı {5}, tekrar eden {6}, içi dışına dönmüş kabuk {7}, kırıntı {8}). Onarıldı: {9} delik kapatıldı, {10} üçgen çevrildi, {11} bozuk üçgen ya da kırıntı atıldı."+(left?" Onarılamayan {12} sorun kaldı (çoğu üçten fazla yüzün paylaştığı kenar); dilimleyici bunları kendisi düzeltir.":" Şimdi temiz."),left?"warn":"ok",
          a.name,tot.problems,tot.open,tot.nonManifold,tot.flipped,tot.degenerate,tot.duplicate,tot.inverted,tot.crumbs,fix.holes,fix.flipped+fix.inverted,fix.crumbs+tot.degenerate+tot.duplicate,left);}}
    catch(err){msg(err.message||"Kontrol edilemedi.","warn");}
    idle();refresh();});
  $("btnColorSplit").addEventListener("click",async()=>{const a=S.active;if(!a)return;pushUndo();await busy("Renge göre bölünüyor…");
    try{const r=await colorSplitItem(a);
      if(!r)msg("{0} içinde ayrılacak ikinci bir renk yok.","warn",a.name);
      else if(r.mode==="budget"){placeAll();S.active=r.body;$("sepObjects").checked=true;$("layFlat").checked=true;$("plateMode").value="colour";
        msg("{0}: {1} parçaya ayrıldı, her biri en çok {2} renk"+(r.small?"; {3} küçük renk parçası (göz, kaş, düğme) değdiği parçaya katıldı":"")+"; {4} pim. "+(r.repaired?"Bölmeden önce {5} mesh sorunu onarıldı. ":"")+"İndirirken her parça kendi tablasına, kesim yüzü aşağıda yatırılır.","ok",a.name,r.pieces.length+1,r.maxC,r.small,r.pins,r.repaired);}
      else{placeAll();nameSplit(r.body,r.pieces);S.active=r.body;$("sepObjects").checked=true;$("plateMode").value="colour";$("guidePdf").checked=true;renderList();
        msg("{0}: {1} renk parçası çıkarıldı ({4} dolu kesim, {5} yüzey kakması), {2} pim eklendi"+(r.small?"; {3} basılamayacak kadar küçük renk kırıntısı bulunduğu parçanın rengine katıldı":"")+(r.unlocked?". İç içe geçip çıkarılamayan parçalar renk sınırına oturan düz kesimlerle yeniden bölündü; kesimin renk sınırına denk gelmediği yerdeki başka renkli şerit ayrıca kakma parçası olarak çıkarıldı, her parça tek renk":"")+". İndirirken her parça ayrı nesne olur.","ok",a.name,r.pieces.length,r.pins,r.small,r.cut,r.inlay);}
      if(r&&r.locked)$("msg").textContent+=" "+tr("Birbirine kilitlenen {0} küçük parça (göz beyazı ile çerçevesi gibi) tek parçada birleşti; renkleri boya olarak kaldı, AMS ile tek seferde basılır.",r.locked);
      if(r&&(r.loose||r.dropped))$("msg").textContent+=" "+tr("Ana parçasına değmeyen {0} kabuk (göz, düğme gibi) havada kalmasın diye ayrı parça yapıldı"+(r.dropped?"; {1} basılamayacak kırıntı atıldı":"")+".",r.loose,r.dropped);}
    catch(err){msg(err.message||"Bölünemedi.","warn");}
    idle();refresh();});
  /* Kesimi kaydır: renk parçası ile komşusu (gövde ya da başka bir renk parçası) arasındaki düz kesim yüzünü normali boyunca kaydırır.
     İkisi küçültülmemiş hâlleriyle birleştirilip yeni düzlemle sadece o kesimin çevresinde kesilir; aradaki pim ve delik de kayar. */
  async function shiftActiveCut(sign){const a=S.active;if(!a||!a.split||a.split.role!=="piece")return;
    const d=sign*Math.max(0.05,Math.min(3,+$("cutShift").value||0.2));
    const main=a.src.parts.find(p=>p.raw);if(!main)return;
    /* komşu: aynı bölmeden, en çok ortak köşesi olan parça */
    const kf=(V,i)=>V[3*i].toFixed(4)+","+V[3*i+1].toFixed(4)+","+V[3*i+2].toFixed(4),pk=new Set();const PV=main.raw.verts;for(let i=0;i<PV.length/3;i++)pk.add(kf(PV,i));
    const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<PV.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],PV[i+k]-0.01);hi[k]=Math.max(hi[k],PV[i+k]+0.01);}
    let nb=null,nbP=null,best=0;for(const o of all()){if(o===a||!o.split||o.split.group!==a.split.group)continue;const m=o.src.parts.find(p=>p.raw);if(!m)continue;const V=m.raw.verts;let c=0;
      for(let i=0;i<V.length;i+=3){if(V[i]<lo[0]||V[i]>hi[0]||V[i+1]<lo[1]||V[i+1]>hi[1]||V[i+2]<lo[2]||V[i+2]>hi[2])continue;if(pk.has(kf(V,i/3)))c++;}if(c>best){best=c;nb=o;nbP=m;}}
    if(!nb||best<3){msg("{0} için kesim yüzünü paylaştığı komşu parça bulunamadı.","warn",a.name);return;}
    pushUndo();await busy("Kesim kaydırılıyor…");
    try{const r=Core.shiftCut(main.raw,nbP.raw,d);
      if(r.error){msg(r.error==="düz değil"?"{0}: bu parçanın kesim yüzü düz değil (eğri kapakla kapatılmış), kaydırılamaz.":r.error==="parça kalmadı"?"{0}: kesim bu kadar kayınca parçadan bir şey kalmıyor; daha küçük bir değer dene.":"{0}: kesim bu kadar dışarı kayınca çevredeki yüzeyi de kesiyor; daha küçük bir değer dene.","warn",a.name);}
      else{const fit=(it,P,m)=>{P.raw=m;P.tris=m.tris;P.verts=it.split.role==="piece"&&it.split.fitGap>0?Core.shrinkMesh(m.verts,m.tris,it.split.fitGap):m.verts;P.paint=null;P._uses=null;};
        fit(a,main,r.piece);fit(nb,nbP,r.nb);
        /* iki parça arasındaki pim ve delikler kesimle birlikte kayar */
        const la=new Set(a.src.parts.filter(p=>p.link!=null).map(p=>p.link)),ln=new Set(nb.src.parts.filter(p=>p.link!=null).map(p=>p.link));
        for(const it of [a,nb])for(const p of it.src.parts){if(p.link==null||!(la.has(p.link)&&ln.has(p.link)))continue;const V=Float64Array.from(p.verts);for(let i=0;i<V.length;i+=3){V[i]+=r.move[0];V[i+1]+=r.move[1];V[i+2]+=r.move[2];}p.verts=V;}
        regeom(a);regeom(nb);recolour(a);recolour(nb);placeAll();
        a.split.shift=(a.split.shift||0)+d;
        msg("{0}: kesim yüzü {1} mm kaydırıldı (toplam {2} mm {3}).","ok",a.name,fmt(Math.abs(d),2),fmt(Math.abs(a.split.shift),2),tr(a.split.shift>=0?"içeri":"dışarı"));}}
    catch(err){msg(err.message||"Kaydırılamadı.","warn");}
    idle();refresh();}
  $("btnCutIn").addEventListener("click",()=>shiftActiveCut(1));$("btnCutOut").addEventListener("click",()=>shiftActiveCut(-1));
  $("btnSnug").addEventListener("click",async()=>{const a=S.active;if(!a||!a.parent)return;const r=Math.min(5,Math.max(0.3,+$("gapMax").value||1));
    pushUndo();await busy("Uyan yere oturtuluyor…");
    try{const f=fitSnug(a,r);placeAll();settle(a);
      if(!f)msg("{0} çevresinde {1} mm içinde karşısına bakan yüzey bulunamadı. Boşluk değerini büyütüp yeniden dene.","warn",a.name,fmt(r));
      else msg("{0} şeklini bozmadan uyan yere oturdu: yüz yüze bakan yüzeyler arası ortalama mesafe {1} mm → {2} mm.","ok",a.name,fmt(f.before.err,2),fmt(f.after.err,2));}
    catch(err){msg(err.message||"Oturtulamadı.","warn");}
    idle();refresh();});
  $("btnGap").addEventListener("click",async()=>{const a=S.active;if(!a||group(a).length<2)return;const r=Math.min(5,Math.max(0.1,+$("gapMax").value||1));
    pushUndo();await busy("Boşluklar kapatılıyor…");
    try{const n=await closeGaps(rootOf(a),r,false,a);placeAll();settle(a);
      msg(n?"{2}: {0} köşe karşı yüzeye kadar esnetildi; {1} mm'den dar boşluklar kapandı.":"{2} çevresinde {1} mm'den dar boşluk bulunmadı. Boşluk değerini büyütüp yeniden dene.",n?"ok":"",n,fmt(r),a.name);}
    catch(err){msg(err.message||"Boşluklar kapatılamadı.","warn");}
    idle();refresh();});
  $("btnFuse").addEventListener("click",async()=>{const a=S.active;if(!a||group(a).length<2)return;pushUndo();await busy("Tek gövde yapılıyor…");
    try{const root=rootOf(a),off=[...root.off],r=fuseGroup(root);group(root).slice().forEach(removeItem);
      const it=mkItem(r.src,false);it.off=off;S.parts.push(it);placeAll();settle(it);S.active=it;
      msg("{0} parça tek gövde oldu; birbirine değen {1} yüzey üçgeni silindi"+(r.dropped?", {2} pim deliği kapatıldı":"")+".","ok",r.count,r.removed,r.dropped);}
    catch(err){msg(err.message||"Birleştirilemedi.","warn");}
    idle();refresh();});
  $("btnSplit").addEventListener("click",async()=>{if(!S.active)return;pushUndo();await busy("Parçalara bölünüyor…");splitItem(S.active);idle();refresh();});
  $("btnCopySel").addEventListener("click",()=>{if(S.active){pushUndo();
    /* Kopya, aslının hemen yanına konur; elle yerleştirdiğin diğer parçalar yerinden oynamaz. */
    const o=S.active,ob=boxOf(group(o)),c=addPart({...cloneSrc(o.src),asm:null});placeAll();const cb=boxOf([c]);
    c.off=[ob.max.x+8-cb.min.x,ob.min.y-cb.min.y,ob.min.z-cb.min.z];S.active=c;reveal=true;refresh();focus(all());}});
  $("onlyFree").addEventListener("change",refresh);
  $("btnArrange").addEventListener("click",()=>{pushUndo();arrange();refresh();focus(all());msg("Serbest parçalar en büyük grubun önüne dizildi.");});
  const MODES={face:"Tıklama: yüzey",part:"Tıklama: parça",rotate:"Tıklama: döndür"};
  const setMode=m=>{mode=m;$("btnMode").setAttribute("aria-pressed",String(m!=="face"));$("btnMode").textContent=tr(MODES[m]);canvas.style.cursor=m==="part"?"pointer":m==="rotate"?"ew-resize":"crosshair";
    if(m==="rotate"&&!(S.active&&S.active.joint))msg("Döndürme modu: önce oturmuş bir parçaya tıklayıp seç, sonra sürükle.");};
  $("btnMode").addEventListener("click",()=>setMode(mode==="face"?"part":mode==="part"?"rotate":"face"));
  /* Kısayollar. Bir yazı kutusundayken tarayıcının kendi geri alması çalışsın diye karışmıyoruz. */
  addEventListener("keydown",e=>{
    const typing=/^(INPUT|TEXTAREA|SELECT)$/.test((e.target&&e.target.tagName)||"")&&!["checkbox","range","color","file","button"].includes(e.target.type);
    const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
    if(mod&&k==="z"&&!typing){e.preventDefault();e.shiftKey?redo():undo();return;}
    if(mod&&k==="y"&&!typing){e.preventDefault();redo();return;}
    if(typing)return;
    if(mod&&k==="d"){e.preventDefault();$("btnCopySel").click();return;}
    if(mod||e.altKey)return;
    if(e.key==="Escape"){if(S.target){clearTarget();refresh();}else if(S.active){S.active=null;refresh();}return;}
    if((e.key==="Delete"||e.key==="Backspace")&&S.active){e.preventDefault();$("btnDelSel").click();return;}
    if(k==="f"){$("btnCenter").click();return;}
  });
  $("btnUndo").addEventListener("click",undo);$("btnRedo").addEventListener("click",redo);undoBtns();
  $("btnSuggest").addEventListener("click",()=>{const t=S.target,s=(S.sugg||[])[0];if(!t||!s)return;
    let tgt={item:t.item,region:t.region},mov={item:s.item,region:s.region};if(sizeOf(mov.item)>sizeOf(tgt.item)){const x=tgt;tgt=mov;mov=x;}
    pushUndo();clearTarget();mount(tgt,mov);placeAll();settle(tgt.item);focus(group(tgt.item));refresh();});
  $("btnClear").addEventListener("click",()=>{clearTarget();msg("İki modelde birbirine değecek yüzeylere sırayla tıkla.");refresh();});

  /* ---- Montaj kılavuzu (PDF) ----
     Renge göre bölünen parçalar P01, P02… diye adlandırılır (gövde P01, sonra büyükten küçüğe). İndirirken 3MF'in yanına bir PDF konur:
     ilk sayfada bütün model ve parça listesi (renk, tabla, boyut, takıldığı parça), sonra her parça için bir adım: önceki parçalar gri,
     takılan parça kendi renginde, bütün görünüm ve yakın görünüm. Takıldığı parça, dünya konumunda en çok değdiği önceki parçadır. */
  const COLNAMES=[["Beyaz",[245,245,245]],["Siyah",[25,25,25]],["Gri",[128,128,128]],["Kırmızı",[200,30,30]],["Turuncu",[240,130,30]],["Sarı",[240,210,40]],["Yeşil",[40,160,60]],["Mavi",[40,90,200]],["Lacivert",[25,35,90]],["Mor",[120,50,160]],["Pembe",["240","150","190"].map(Number)],["Kahverengi",[110,65,30]],["Ten",[235,200,170]],["Krem",[242,228,200]],["Altın",[200,160,60]]];
  const EN_COL={"Beyaz":"White","Siyah":"Black","Gri":"Grey","Kırmızı":"Red","Turuncu":"Orange","Sarı":"Yellow","Yeşil":"Green","Mavi":"Blue","Lacivert":"Navy","Mor":"Purple","Pembe":"Pink","Kahverengi":"Brown","Ten":"Skin","Krem":"Cream","Altın":"Gold"};
  const colName=hex=>{if(!hex)return "";const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));let b=null;for(const [n,r] of COLNAMES){const d=(c[0]-r[0])**2+(c[1]-r[1])**2+(c[2]-r[2])**2;if(!b||d<b.d)b={n,d};}return lang==="en"?EN_COL[b.n]:b.n;};
  const itemFil=it=>{const p=it.src.parts.find(isSolid)||it.src.parts[0];return p.extruder||1;};
  const itemHex=it=>{const p=it.src.parts.find(isSolid)||it.src.parts[0],cols=it.src.colours||S.pal||[];const h=cols[(p.extruder||1)-1];return h?String(h).slice(0,7):"#b0b0b0";};
  const mainPart=it=>it.src.parts.find(p=>isSolid(p)&&!p.connector)||it.src.parts[0];
  const meshVol=p=>{const V=p.verts,T=p.tris;let v=0;for(let t=0;t<T.length;t+=3){const A=3*T[t],B=3*T[t+1],D=3*T[t+2];v+=V[A]*(V[B+1]*V[D+2]-V[B+2]*V[D+1])-V[A+1]*(V[B]*V[D+2]-V[B+2]*V[D])+V[A+2]*(V[B]*V[D+1]-V[B+1]*V[D]);}return Math.abs(v/6);};
  /* Takılma sırası ve yönü: model küçük küplere (voksel) bölünür, her parçanın yüzeyi işaretlenir. Her parça 26 yönde sürülür;
     yolunda çarptığı parçalar onun önünü kesen parçalardır. Parçalar sondan başa sökülür: her adımda önü açık olan en küçük parça,
     dışa en yakın serbest yönde çıkarılır. Takma sırası bunun tersidir, yani hiçbir parça yerine girmeden önce önü kapanmaz. */
  function assemblyPlan(list){
    const n=list.length,W=list.map(it=>{const p=mainPart(it);return {V:Core.apply(p.verts,world(it),Float64Array),T:p.tris};});
    const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];W.forEach(w=>{const V=w.V;for(let i=0;i<V.length;i+=3)for(let d=0;d<3;d++){const x=V[i+d];if(x<lo[d])lo[d]=x;if(x>hi[d])hi[d]=x;}});
    const span=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]),s=Math.max(0.5,span/220),pad=2;
    const nx=Math.ceil((hi[0]-lo[0])/s)+2*pad+1,ny=Math.ceil((hi[1]-lo[1])/s)+2*pad+1,nz=Math.ceil((hi[2]-lo[2])/s)+2*pad+1,G=new Uint16Array(nx*ny*nz);
    const vid=(x,y,z)=>{const i=Math.floor((x-lo[0])/s)+pad,j=Math.floor((y-lo[1])/s)+pad,k=Math.floor((z-lo[2])/s)+pad;return i<0||j<0||k<0||i>=nx||j>=ny||k>=nz?-1:(k*ny+j)*nx+i;};
    W.forEach((w,k)=>{const V=w.V,T=w.T,lab=k+1;for(let i=0;i<V.length;i+=3){const q=vid(V[i],V[i+1],V[i+2]);if(q>=0)G[q]=lab;}
      for(let t=0;t<T.length;t+=3){const a=3*T[t],b=3*T[t+1],c=3*T[t+2],L=Math.max(Math.hypot(V[a]-V[b],V[a+1]-V[b+1],V[a+2]-V[b+2]),Math.hypot(V[b]-V[c],V[b+1]-V[c+1],V[b+2]-V[c+2]),Math.hypot(V[a]-V[c],V[a+1]-V[c+1],V[a+2]-V[c+2]));
        if(L<=s*0.8)continue;const m=Math.ceil(L/(s*0.7));for(let u=0;u<=m;u++)for(let v=0;v<=m-u;v++){const w1=u/m,w2=v/m,w0=1-w1-w2,q=vid(V[a]*w0+V[b]*w1+V[c]*w2,V[a+1]*w0+V[b+1]*w1+V[c+1]*w2,V[a+2]*w0+V[b+2]*w1+V[c+2]*w2);if(q>=0)G[q]=lab;}}});
    const D=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){if(!x&&!y&&!z)continue;const l=Math.hypot(x,y,z);D.push([x/l,y/l,z/l]);}
    const cen=W.map(w=>{const V=w.V,c=[0,0,0],m=V.length/3;for(let i=0;i<V.length;i+=3)for(let d=0;d<3;d++)c[d]+=V[i+d]/m;return c;});
    const maxL=span*1.6;
    const B=W.map((w,k)=>{const V=w.V,m=V.length/3,st=Math.max(1,Math.floor(m/260)),smp=[];for(let i=0;i<m;i+=st)smp.push(i);const lim=Math.max(2,Math.ceil(smp.length*0.03));
      return D.map(d=>{const cnt=new Map();for(const i of smp){const x=V[3*i],y=V[3*i+1],z=V[3*i+2];for(let t=0.75*s;t<maxL;t+=0.9*s){const q=vid(x+d[0]*t,y+d[1]*t,z+d[2]*t);if(q<0)break;const L=G[q];if(!L||L===k+1)continue;cnt.set(L-1,(cnt.get(L-1)||0)+1);break;}}
        const out=new Map();cnt.forEach((c,y)=>{if(c>=lim)out.set(y,c/smp.length);});return out;});});
    /* sökme: her adımda yolunu kesen parçaların payı (örnek noktaların ne kadarı çarpıyor) en az olan parça, en az sürten yönde çıkar.
       Tamamen serbest yön yoksa (saçın içine gömülü yüz gibi) en az sürtünen yön seçilir ve parça "sıkı" diye işaretlenir. */
    const vol=list.map(it=>meshVol(mainPart(it))),R=new Set(list.map((_,i)=>i)),seq=[],dirOf=new Array(n).fill(null),tight=new Array(n).fill(null);
    while(R.size>1){let best=null;let mc=[0,0,0],mv=0;R.forEach(y=>{for(let d=0;d<3;d++)mc[d]+=cen[y][d]*vol[y];mv+=vol[y];});mc=mc.map(v=>v/(mv||1));
      for(const x of R){if(x===0)continue;const o=[cen[x][0]-mc[0],cen[x][1]-mc[1],cen[x][2]-mc[2]],ol=Math.hypot(...o)||1;
        let bd=0,bf=Infinity,bs=-Infinity;for(let d=0;d<26;d++){let f=0;B[x][d].forEach((v,y)=>{if(R.has(y))f+=v;});const sc=(D[d][0]*o[0]+D[d][1]*o[1]+D[d][2]*o[2])/ol;
          if(f<bf-1e-9||(Math.abs(f-bf)<1e-9&&sc>bs)){bf=f;bs=sc;bd=d;}}
        if(!best||bf<best.f-1e-9||(Math.abs(bf-best.f)<1e-9&&vol[x]<best.vol))best={x,f:bf,vol:vol[x],d:bd};}
      R.delete(best.x);seq.push(best.x);dirOf[best.x]=D[best.d];
      if(best.f>0){const by=[];B[best.x][best.d].forEach((v,y)=>{if(R.has(y))by.push(y);});tight[best.x]=by;}}
    const order=[0,...seq.reverse()];
    return {order,dir:dirOf,tight};
  }
  function nameSplit(body,pieces){
    const all0=[body,...pieces.slice().sort((a,b)=>meshVol(mainPart(b))-meshVol(mainPart(a)))];let list=all0,plan=null;
    try{plan=assemblyPlan(all0);list=plan.order.map(i=>all0[i]);all0.forEach((it,i)=>{it.guideDir=plan.dir[i];it.guideTight=plan.tight[i]?plan.tight[i].map(y=>all0[y]):null;});}catch(e){console.warn(e);}
    /* aynı ada düşen farklı filamentler (beyaz ve krem gibi) numarayla ayrılır */
    const byName=new Map();list.forEach(it=>{const n=colName(itemHex(it));if(!byName.has(n))byName.set(n,new Set());byName.get(n).add(itemFil(it));});
    list.forEach((it,k)=>{const no="P"+String(k+1).padStart(2,"0"),cn0=colName(itemHex(it)),cn=byName.get(cn0).size>1?cn0+" "+itemFil(it):cn0;it.name=no+" · "+(k?cn:tr("Gövde")+" ("+cn+")");it.guideNo=k+1;});
    return list;
  }
  /* parçaların dünya konumundaki köşeleri (seyrek) ve hangi parçaya değdiği */
  function touchMatrix(list){
    const pts=list.map(it=>{const p=mainPart(it),W=Core.apply(p.verts,world(it),Float64Array),n=W.length/3,st=Math.max(1,Math.floor(n/40000)),o=[];for(let i=0;i<n;i+=st)o.push(W[3*i],W[3*i+1],W[3*i+2]);return Float64Array.from(o);});
    const cs=1.0,key=(x,y,z)=>(Math.floor(x/cs)*73856093)^(Math.floor(y/cs)*19349663)^(Math.floor(z/cs)*83492791);
    const grids=pts.map(P=>{const g=new Map();for(let i=0;i<P.length;i+=3){const k=key(P[i],P[i+1],P[i+2]);let l=g.get(k);if(!l)g.set(k,l=[]);l.push(i);}return g;});
    const touch=(a,b)=>{const P=pts[a],Q=pts[b],g=grids[b];let n=0;const st=3*Math.max(1,Math.floor(P.length/3/3000));
      for(let i=0;i<P.length;i+=st){let hit=false;for(let dx=-1;dx<=1&&!hit;dx++)for(let dy=-1;dy<=1&&!hit;dy++)for(let dz=-1;dz<=1&&!hit;dz++){const l=g.get(key(P[i]+dx*cs,P[i+1]+dy*cs,P[i+2]+dz*cs));if(!l)continue;
        for(const j of l)if((Q[j]-P[i])**2+(Q[j+1]-P[i+1])**2+(Q[j+2]-P[i+2])**2<0.64){hit=true;break;}}if(hit)n++;}return n;};
    return list.map((_,a)=>list.map((_,b)=>a===b?0:touch(a,b)));
  }
  function attachMap(list,M0){const M=M0||touchMatrix(list);return list.map((_,k)=>{if(!k)return -1;let best=-1,bn=0;for(let j=0;j<k;j++){const n=M[k][j];if(n>bn){bn=n;best=j;}}return best<0?0:best;});}
  function pdfFromJpegs(pages){
    const te=new TextEncoder(),chunks=[],offs=[];let len=0;const put=x=>{const b=typeof x==="string"?te.encode(x):x;chunks.push(b);len+=b.length;};
    const obj=(n,body)=>{offs[n]=len;put(n+" 0 obj\n");body();put("\nendobj\n");};
    put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");const N=pages.length,kids=pages.map((_,i)=>(3+3*i)+" 0 R").join(" ");
    obj(1,()=>put("<< /Type /Catalog /Pages 2 0 R >>"));obj(2,()=>put(`<< /Type /Pages /Kids [${kids}] /Count ${N} >>`));
    pages.forEach((pg,i)=>{const p=3+3*i,c=p+1,im=p+2,cs=te.encode("q 595.28 0 0 841.89 0 0 cm /Im0 Do Q");
      obj(p,()=>put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${c} 0 R >>`));
      obj(c,()=>{put(`<< /Length ${cs.length} >>\nstream\n`);put(cs);put("\nendstream");});
      obj(im,()=>{put(`<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >>\nstream\n`);put(pg.bytes);put("\nendstream");});});
    const xref=len,n=3+3*N;let x=`xref\n0 ${n}\n0000000000 65535 f \n`;for(let i=1;i<n;i++)x+=String(offs[i]).padStart(10,"0")+" 00000 n \n";
    put(x+`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);return Core.cat(chunks);
  }
  async function buildGuide(list,layout,title){
    const plateOf=new Map((layout||[]).map(x=>[x.name,x.plate]));const TM=touchMatrix(list),att=attachMap(list,TM);
    const RW=1000,RH=760,rd=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false});rd.setPixelRatio(1);rd.setSize(RW,RH,false);rd.setClearColor(0xdfe4ea,1);
    const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight(0xffffff,0x8a9096,0.75));const dl1=new THREE.DirectionalLight(0xffffff,0.55);sc.add(dl1);sc.add(dl1.target);
    const cam=new THREE.PerspectiveCamera(30,RW/RH,0.1,10000);cam.up.set(0,0,1);
    const grey=new THREE.MeshLambertMaterial({color:0xd4d8dc}),mats=new Map();
    const meshes=list.map(it=>{const W=world(it),R=W.R,t=W.t,m=new THREE.Mesh(it.mesh.geometry,grey);m.matrixAutoUpdate=false;
      m.matrix.set(R[0],R[1],R[2],t[0],R[3],R[4],R[5],t[1],R[6],R[7],R[8],t[2],0,0,0,1);m.updateMatrixWorld(true);sc.add(m);return m;});
    const fades=new Map(),fadeMat=it=>{if(!fades.has(it)){const g=it.mesh.geometry;fades.set(it,g.getAttribute&&g.getAttribute("color")?new THREE.MeshLambertMaterial({vertexColors:true,emissive:0x3c3c3c}):new THREE.MeshLambertMaterial({color:new THREE.Color(itemHex(it)),emissive:0x3c3c3c}));}return fades.get(it);};
    const colMat=it=>{if(!mats.has(it)){const g=it.mesh.geometry;mats.set(it,g.getAttribute&&g.getAttribute("color")?new THREE.MeshLambertMaterial({vertexColors:true}):new THREE.MeshLambertMaterial({color:new THREE.Color(itemHex(it))}));}return mats.get(it);};
    const boxOfM=ms=>{const b=new THREE.Box3();ms.forEach(m=>{if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();const bb=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);b.union(bb);});return b;};
    const all=boxOfM(meshes),C=all.getCenter(new THREE.Vector3());
    const arrow=(g,a,b)=>{const pa=a.clone().project(cam),pb=b.clone().project(cam),x1=(pa.x+1)/2*RW,y1=(1-pa.y)/2*RH,x2=(pb.x+1)/2*RW,y2=(1-pb.y)/2*RH,L=Math.hypot(x2-x1,y2-y1);if(L<12)return;
      const ux=(x2-x1)/L,uy=(y2-y1)/L,hl=Math.min(34,L*0.4),draw=(col,w)=>{g.strokeStyle=col;g.fillStyle=col;g.lineWidth=w;g.lineCap="round";g.beginPath();g.moveTo(x1,y1);g.lineTo(x2-ux*hl*0.8,y2-uy*hl*0.8);g.stroke();
        g.beginPath();g.moveTo(x2,y2);g.lineTo(x2-ux*hl-uy*hl*0.55,y2-uy*hl+ux*hl*0.55);g.lineTo(x2-ux*hl+uy*hl*0.55,y2-uy*hl-ux*hl*0.55);g.closePath();g.fill();};
      draw("#ffffff",13);draw("#e0452b",7);};
    const aim=(dir,box,pad)=>{const c=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).length()/2*pad,d=dir.clone().normalize();
      const dist=r/Math.sin(THREE.MathUtils.degToRad(15))/Math.min(1,RW/RH);cam.position.copy(c).addScaledVector(d,dist);cam.lookAt(c);cam.near=dist/50;cam.far=dist*4;cam.updateProjectionMatrix();return {c,dist};};
    /* görünürlük: küçük bir hedefe takılan parça kırmızı, diğerleri siyah çizilir; kırmızı piksel sayısı o açıdan parçanın ne kadar göründüğüdür */
    const VW=160,VH=122,rt=new THREE.WebGLRenderTarget(VW,VH),hiM=new THREE.MeshBasicMaterial({color:0xff0000}),loM=new THREE.MeshBasicMaterial({color:0x000000}),px=new Uint8Array(VW*VH*4);
    const visible=(dir,box,pad,k)=>{aim(dir,box,pad);const keep=meshes.map(m=>m.material);meshes.forEach((m,j)=>{m.material=j===k?hiM:loM;});rd.setRenderTarget(rt);rd.render(sc,cam);rd.readRenderTargetPixels(rt,0,0,VW,VH,px);rd.setRenderTarget(null);
      meshes.forEach((m,j)=>{m.material=keep[j];});let n=0;for(let i=0;i<px.length;i+=4)if(px[i]>200&&px[i+1]<60)n++;return n;};
    const bestDir=(box,pad,k,gd)=>{let best=null;for(let a=0;a<8;a++)for(const el of [0.3,0.8]){const az=a*Math.PI/4,d=new THREE.Vector3(Math.cos(az),Math.sin(az),el).normalize();
        let sc2=visible(d,box,pad,k);if(gd)sc2*=1-0.6*Math.abs(d.dot(gd));sc2*=1+0.2*Math.max(0,-d.y);if(!best||sc2>best.s)best={d,s:sc2};}return best.d;};
    const shot=(dir,box,pad,arr)=>{const {c,dist}=aim(dir,box,pad);
      dl1.position.copy(cam.position).add(new THREE.Vector3(0,0,dist*0.6));dl1.target.position.copy(c);rd.render(sc,cam);const cv=document.createElement("canvas");cv.width=RW;cv.height=RH;const g2=cv.getContext("2d");g2.drawImage(rd.domElement,0,0);if(arr)arrow(g2,arr[0],arr[1]);return cv;};
    const front=new THREE.Vector3(0.35,-1,0.42);
    const PW=1240,PH=1754,pages=[],fnt=(s,w="")=>`${w} ${s}px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif`;
    const newPage=()=>{const cv=document.createElement("canvas");cv.width=PW;cv.height=PH;const g=cv.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,PW,PH);g.fillStyle="#1d2329";return {cv,g};};
    const finish=async p=>{p.g.fillStyle="#8a939b";p.g.font=fnt(18);p.g.fillText(tr("Sayfa {0}",pages.length+1),PW-150,PH-40);
      const blob=await new Promise(r=>p.cv.toBlob(r,"image/jpeg",0.86));pages.push({bytes:new Uint8Array(await blob.arrayBuffer()),w:PW,h:PH});};
    const sizeOf=it=>{const p=mainPart(it),b=Core.bbox(p.verts);return b.size.map(v=>Math.round(v)).join("×")+" mm";};
    const sw=(g,x,y,hex)=>{g.fillStyle=hex;g.fillRect(x,y,26,26);g.strokeStyle="#7c858d";g.lineWidth=1;g.strokeRect(x+0.5,y+0.5,25,25);};
    /* kapak: renkli bütün model + parça listesi */
    meshes.forEach((m,k)=>m.material=colMat(list[k]));
    let p=newPage();p.g.font=fnt(44,"700");p.g.fillStyle="#1d2329";p.g.fillText(tr("Montaj kılavuzu"),60,95);p.g.font=fnt(24);p.g.fillStyle="#56606a";p.g.fillText(title+" · "+tr("{0} parça",list.length),60,135);
    p.g.drawImage(shot(front,all,1.05),70,165,1100,836);
    let y=1040;const head=()=>{p.g.font=fnt(20,"700");p.g.fillStyle="#56606a";[[tr("Parça"),60],[tr("Renk"),430],[tr("Tabla"),640],[tr("Boyut"),760],[tr("Takıldığı yer"),960]].forEach(([s,x])=>p.g.fillText(s,x,y));y+=14;p.g.fillStyle="#d8dde1";p.g.fillRect(60,y,1120,2);y+=34;};head();
    for(let k=0;k<list.length;k++){if(y>PH-90){await finish(p);p=newPage();y=90;head();}const it=list[k],hex=itemHex(it);p.g.font=fnt(21);p.g.fillStyle="#1d2329";
      p.g.fillText(it.name,60,y);sw(p.g,430,y-21,hex);p.g.fillStyle="#1d2329";p.g.fillText(colName(hex)+" · F"+itemFil(it),466,y);p.g.fillText(String(plateOf.get(it.name)||"–"),640,y);p.g.fillText(sizeOf(it),760,y);
      p.g.fillText(k?list[att[k]].name.split(" · ")[0]:"–",960,y);y+=40;}
    await finish(p);
    /* adımlar: sayfa başına iki */
    p=null;
    for(let k=0;k<list.length;k++){const it=list[k];if(k%2===0){if(p)await finish(p);p=newPage();}
      meshes.forEach((m,j)=>{m.visible=j<=k;m.material=j===k?colMat(list[j]):fadeMat(list[j]);});
      const top=k%2===0?60:900,seat=boxOfM([meshes[k]]),c=seat.getCenter(new THREE.Vector3());let big,zoom;
      if(!k){big=shot(front,boxOfM(meshes.slice(0,1)),1.05);zoom=shot(new THREE.Vector3(-0.35,1,0.42),seat,1.05);}
      else{/* parça takılacağı yönün tersine çekilir, ok yerine gösterir */
        const gd=it.guideDir?new THREE.Vector3(...it.guideDir):c.clone().sub(C);if(gd.length()<1e-6)gd.set(0,-1,0);gd.normalize();
        const sz=seat.getSize(new THREE.Vector3()).length(),dist=Math.min(Math.max(sz*0.9,8),Math.max(all.getSize(new THREE.Vector3()).length()*0.3,8)),m=meshes[k],m0=m.matrix.clone();
        m.matrix.premultiply(new THREE.Matrix4().makeTranslation(gd.x*dist,gd.y*dist,gd.z*dist));m.matrixWorldNeedsUpdate=true;m.updateMatrixWorld(true);
        const from=c.clone().addScaledVector(gd,dist*0.82),to=c.clone().addScaledVector(gd,dist*0.12);
        /* kamera: okun yanından (ok kısalmasın), önden ve biraz yukarıdan */
        const up=new THREE.Vector3(0,0,1);let side=new THREE.Vector3().crossVectors(up,gd);if(side.length()<0.2)side.set(1,0,0);side.normalize();
        let cd=gd.clone().multiplyScalar(0.6).add(side.clone().multiplyScalar(0.8)).add(new THREE.Vector3(0,0,0.45));const cd2=gd.clone().multiplyScalar(0.6).sub(side.clone().multiplyScalar(0.8)).add(new THREE.Vector3(0,0,0.45));if(cd2.y<cd.y)cd=cd2;
        const zb=seat.clone().union(boxOfM([m]));
        /* yakın görünüm: sadece bu parça ve ona değen önceki parçalar (öbürleri görüşü kapatmasın); açı, parçanın en iyi göründüğü yön */
        const near=new Set([k,att[k]]);for(let j=0;j<k;j++)if(TM[k][j]>0)near.add(j);meshes.forEach((mm,j)=>{mm.visible=near.has(j);});
        const zd=bestDir(zb,1.5,k,gd);zoom=shot(zd,zb,1.5,[from,to]);
        meshes.forEach((mm,j)=>{mm.visible=j<=k;});const bb=boxOfM(meshes.slice(0,k+1)),bd=bestDir(bb,1.05,k,gd);big=shot(bd,bb,1.05,[from,to]);
        m.matrix.copy(m0);m.matrixWorldNeedsUpdate=true;m.updateMatrixWorld(true);}
      p.g.font=fnt(34,"700");p.g.fillStyle="#1d2329";p.g.fillText(tr("Adım {0}",k+1)+" · "+it.name,60,top+40);
      p.g.drawImage(big,60,top+70,560,426);p.g.drawImage(zoom,640,top+70,560,426);p.g.strokeStyle="#d8dde1";p.g.lineWidth=2;p.g.strokeRect(60,top+70,560,426);p.g.strokeRect(640,top+70,560,426);
      p.g.font=fnt(22);p.g.fillStyle="#56606a";p.g.fillText(tr("Bütün görünüm"),60,top+525);p.g.fillText(k?tr("Yakın görünüm"):tr("Arkadan"),640,top+525);
      const pins=it.src.parts.filter(q=>q.connector&&isSolid(q)).length,holes=it.src.parts.filter(q=>q.connector&&!isSolid(q)).length,hex=itemHex(it);
      p.g.font=fnt(25);p.g.fillStyle="#1d2329";let ty=top+580;
      const line=s=>{let cur="";for(const w of s.split(" ")){const t=cur?cur+" "+w:w;if(p.g.measureText(t).width>1120&&cur){p.g.fillText(cur,60,ty);ty+=36;cur=w;}else cur=t;}if(cur){p.g.fillText(cur,60,ty);ty+=40;}};
      sw(p.g,60,ty-22,hex);p.g.fillStyle="#1d2329";p.g.fillText(tr("Renk: {0} · Tabla {1} · Boyut {2}",colName(hex)+" ("+tr("filament {0}",itemFil(it))+")",plateOf.get(it.name)||"–",sizeOf(it)),100,ty);ty+=40;
      line(k?tr("Nereye: {0} parçasına, oktaki yönde takılır (soluk renkli olanlar önceden takılmış parçalar).",list[att[k]].name):tr("Temel parça: diğer bütün parçalar bunun üstüne takılır."));
      if(it.guideTight&&it.guideTight.length)line(tr("Dikkat: {0} ile iç içe, sıkı geçer. Oktaki yönde yavaşça it; takılırsa kenarını hafifçe esnet ya da zımparala.",it.guideTight.map(x=>x.name.split(" · ")[0]).join(", ")));
      if(pins||holes)line(tr("Bağlantı: {0} pim, {1} pim deliği. Pimi karşı parçadaki deliğe it; gerekirse bir damla yapıştırıcı.",pins,holes));
      else if(k)line(tr("Pimsiz: yuvasına oturt, bir damla yapıştırıcıyla sabitle."));}
    if(p)await finish(p);
    rd.dispose();rt.dispose();hiM.dispose();loM.dispose();fades.forEach(m=>m.dispose());mats.forEach(m=>m.dispose());grey.dispose();
    return pdfFromJpegs(pages);
  }
  async function save(kind){
    all().filter(p=>!p.parent).forEach(settle);placeAll();
    const parts=exportParts();if(!parts||!canSave)return;
    $("btnSave").disabled=true;$("btnSave3mf").disabled=true;note("Hazırlanıyor…");await busy("Dosya hazırlanıyor…");
    try{
      let inner,data,skipped=0;
      const whole=exportList().all;
      let layout=null,pdf=null;
      if(kind==="3mf"){inner="tek-parca.3mf";data=await Core.build3MF(parts,{onLayout:x=>{layout=x;},separate:true,plates:$("plateMode").value,colourName:c=>tr("Renk {0}",c),layFlat:$("layFlat").checked,name:"tek-parca",project:$("keepProject").checked&&S.project?projectFor():null,plate:+$("plate").value||256});}
      if(kind==="3mf"&&$("guidePdf").checked){const list=exportList().list.filter(it=>it.guideNo).sort((a,b)=>a.guideNo-b.guideNo);
        if(list.length>1){$("loadingText").textContent=tr("Montaj kılavuzu hazırlanıyor…");await tick();
          try{pdf=await buildGuide(list,layout,list[0].name.replace(/^P01 · /,""));}catch(e){console.warn(e);pdf=null;}}}
      if(kind!=="3mf"){inner="tek-parca.stl";const solid=parts.filter(isSolid);skipped=parts.length-solid.length;data=Core.writeSTL(Core.soup(solid));}
      if(dl){
        /* Claude içinde: indirme izinli uzantılarla sınırlı, dosya zip'e sarılır. */
        const blob=new Blob(await Core.zipBuild([{name:inner,data},...(pdf?[{name:"montaj-kilavuzu.pdf",data:pdf}]:[])],false));
        await dl.save({filename:kind==="3mf"?"tek-parca-3mf.zip":"tek-parca-stl.zip",data:blob});
        note(pdf?"İndirildi. Zip'i aç: {0} dilimleyici için, montaj-kilavuzu.pdf parçaları birleştirmek için.":"İndirildi. Zip'i aç, içindeki {0} dosyasını dilimleyicide aç.",inner);
      }else{
        /* Kendi sitende: dosya doğrudan iner. */
        const url=URL.createObjectURL(new Blob([data],{type:"application/octet-stream"})),a=document.createElement("a");
        a.href=url;a.download=inner;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
        if(pdf){const u2=URL.createObjectURL(new Blob([pdf],{type:"application/pdf"})),b=document.createElement("a");b.href=u2;b.download="montaj-kilavuzu.pdf";document.body.append(b);b.click();b.remove();setTimeout(()=>URL.revokeObjectURL(u2),30000);}
        note("İndirildi: {0}",inner);
      }
      if(skipped)note("İndirildi: {0}. STL boşluk ve ayar parçalarını taşıyamaz; {1} negatif ya da değiştirici parça atlandı, içi boşaltılmış yerler STL'de dolu çıkar. Bunun için 3MF indir.",inner,skipped);
    }catch(err){
      const c=err&&err.code;
      if(c==="declined")note("İndirme iptal edildi.");else if(c==="rate_limited")note("Bir indirme penceresi zaten açık. Onu kapatıp tekrar dene.");
      else if(c)note("Bu görünümde indirme yapılamıyor.");else note("Dosya hazırlanamadı: {0}",tr(err&&err.message||"bilinmeyen hata"));
    }
    idle();output();
  }
  $("btnSave").addEventListener("click",()=>save("stl"));
  $("btnSave3mf").addEventListener("click",()=>save("3mf"));
  (async()=>{
    try{dl=window.claude&&window.claude.use?await window.claude.use("downloads"):null;}catch(_){dl=null;}
    const standalone=!window.claude;
    canSave=!!dl||standalone;
    if(standalone)note("Birbirine oturmuş modeller tek dosya olarak iner; hiçbir şey birleştirilmediyse tabladaki bütün modeller ayrı nesneler olarak iner. 3MF'te her parçanın filamenti ve boyaması korunur; STL'de renk olmaz.");
    else if(!dl)note("Bu görünümde indirme kapalı.");
    else note("Birbirine oturmuş modeller tek dosya olarak, bir .zip içinde iner; hiçbir şey birleştirilmediyse tabladaki bütün modeller ayrı nesneler olarak iner. 3MF'te her parçanın filamenti ve boyaması korunur; STL'de renk olmaz.");
    output();
  })();

  function setLang(l){
    lang=l;try{localStorage.setItem("po-lang",l);}catch(_){}
    applyLang();$("btnLang").textContent=lang==="en"?"Türkçe":"English";
    $("btnMode").textContent=tr(MODES[mode]);
    $("tolOut").textContent=$("tol").value+"°";
    msg(lastMsg[0],lastMsg[1],...lastMsg[2]);if(lastNote)note(lastNote[0],...lastNote[1]);
    refresh();
  }
  $("btnLang").addEventListener("click",()=>setLang(lang==="en"?"tr":"en"));
  theme();resize();setLang(lang);
})();
