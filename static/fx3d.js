/* FoloCharge 3D effects (Three.js r149, served locally from /static/vendor)
   FX.bg(canvas)      animated energy-grid + particles + floating cells background
   FX.pack(canvas,o)  3D battery pack: set({mode:'soc'|'heat', level, heat, flow, trip})
   FX.wheel(canvas)   3D wheel with regen glow: set({kmh, kw})                       */
(function(){
'use strict';
const T=window.THREE,RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const FX=window.FX={ok:!!T,on:!RM,scenes:[]};
try{const s=localStorage.getItem('fc.fx');if(s==='on')FX.on=true;if(s==='off')FX.on=false}catch(e){}
if(!T){document.body.classList.add('nogl','no3d');FX.on=false;return}
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const col=(n,d)=>new T.Color(css(n)||d);
const isLight=()=>document.documentElement.dataset.theme==='light';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mouse={x:0,y:0};
addEventListener('pointermove',e=>{mouse.x=e.clientX/innerWidth*2-1;mouse.y=e.clientY/innerHeight*2-1},{passive:true});

function mk(canvas){
  try{
    const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
    r.setPixelRatio(Math.min(devicePixelRatio||1,1.75));r.setClearColor(0,0);return r;
  }catch(e){return null}
}
function reg(s,canvas){
  s.vis=true;s.w=0;s.h=0;FX.scenes.push(s);
  if('IntersectionObserver' in window)new IntersectionObserver(es=>{s.vis=es[0].isIntersecting}).observe(canvas);
  return s;
}
function fit(s){
  const c=s.canvas,w=c.clientWidth,h=c.clientHeight;
  if(w&&h&&(w!==s.w||h!==s.h)){s.w=w;s.h=h;s.r.setSize(w,h,false);s.cam.aspect=w/h;s.cam.updateProjectionMatrix()}
  return w&&h;
}
function drag(canvas,g){
  const st={d:false,x:0,v:0};
  canvas.addEventListener('pointerdown',e=>{st.d=true;st.x=e.clientX;st.v=0;canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(!st.d)return;const dx=e.clientX-st.x;st.x=e.clientX;g.rotation.y+=dx*.01;st.v=dx*.01});
  const up=()=>{st.d=false};canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  return st;
}

/* ---------------- background ---------------- */
FX.bg=function(canvas){
  const r=mk(canvas);if(!r)return null;
  const sc=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.1,200);cam.position.set(0,2,14);
  const S=reg({canvas,r,cam,sc,tick},canvas);
  // moving energy grid
  const pos=[];for(let z=-70;z<=20;z+=3){pos.push(-70,0,z,70,0,z)}for(let x=-70;x<=70;x+=3){pos.push(x,0,-70,x,0,20)}
  const gg=new T.BufferGeometry();gg.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const gm=new T.LineBasicMaterial({transparent:true,opacity:.28}),grid=new T.LineSegments(gg,gm);grid.position.y=-5;sc.add(grid);
  // particles
  const N=480,pp=new Float32Array(N*3),sp=new Float32Array(N);
  for(let i=0;i<N;i++){pp[i*3]=(Math.random()-.5)*80;pp[i*3+1]=(Math.random()-.5)*28;pp[i*3+2]=-45+Math.random()*58;sp[i]=.2+Math.random()*.7}
  const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pp,3));
  const pm=new T.PointsMaterial({size:.14,transparent:true,opacity:.85,depthWrite:false}),pts=new T.Points(pg,pm);sc.add(pts);
  // floating battery cells
  sc.add(new T.AmbientLight(0xffffff,.7));const pl=new T.PointLight(0xffffff,1.2,60);pl.position.set(0,4,8);sc.add(pl);
  const cg=new T.CylinderGeometry(.55,.55,1.9,20),eg=new T.EdgesGeometry(cg),cells=[];
  [[-11,2.5,-4],[-14,-1.5,-9],[-8,-3,-12],[11,3,-6],[14,-2,-10],[9,-3.2,-3],[0,5.5,-18],[-3,-4,-16]].forEach((p,i)=>{
    const m=new T.Mesh(cg,new T.MeshStandardMaterial({color:0x1a2040,roughness:.4,metalness:.6,emissiveIntensity:.5,transparent:true,opacity:.4})),
      e=new T.LineSegments(eg,new T.LineBasicMaterial({transparent:true,opacity:.8}));
    m.add(e);m.position.set(...p);m.userData={e,ph:i*1.3,sp:.15+i*.03};sc.add(m);cells.push(m)});
  S.recolor=()=>{
    const a=col('--pr','#ffb020'),L=isLight();
    gm.color.copy(a);gm.opacity=L?.22:.3;pm.color.copy(a);pm.blending=L?T.NormalBlending:T.AdditiveBlending;pm.opacity=L?.6:.85;pm.needsUpdate=true;
    cells.forEach(m=>{m.material.emissive.copy(a);m.material.color.set(L?0xc9d1ea:0x1a2040);m.userData.e.material.color.copy(a)});
    sc.fog=new T.FogExp2(col('--bg','#070a14'),.022);
  };S.recolor();
  function tick(t,dt){
    if(!fit(S))return;
    grid.position.z=(t*2.2)%3;
    const a=pg.attributes.position.array;
    for(let i=0;i<N;i++){a[i*3+1]+=sp[i]*dt;if(a[i*3+1]>14)a[i*3+1]=-14}
    pg.attributes.position.needsUpdate=true;
    cells.forEach(m=>{const u=m.userData;m.rotation.y=t*u.sp;m.rotation.x=Math.sin(t*.3+u.ph)*.4;m.position.y+=Math.sin(t*.6+u.ph)*.004;m.material.emissiveIntensity=.35+.3*Math.sin(t*1.5+u.ph)});
    cam.position.x+=(mouse.x*1.8-cam.position.x)*.03;
    cam.position.y+=(2-mouse.y*.9-scrollY*.0016-cam.position.y)*.03;
    cam.lookAt(0,0,0);r.render(sc,cam);
  }
  return S;
};

/* ---------------- battery pack ---------------- */
FX.pack=function(canvas,o={}){
  if(!canvas)return null;const r=mk(canvas);if(!r)return null;
  const sc=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.1,100);cam.position.set(8.5,5.5,12.5);cam.lookAt(0,.2,0);
  const S=reg({canvas,r,cam,sc,tick,st:Object.assign({mode:'soc',level:1,heat:0,flow:0,trip:false,auto:false},o)},canvas);
  sc.add(new T.AmbientLight(0xffffff,.75));
  const dl=new T.DirectionalLight(0xffffff,1.1);dl.position.set(5,9,7);sc.add(dl);
  const pl=new T.PointLight(0xffffff,1.4,30);pl.position.set(0,0,7);sc.add(pl);
  const g=new T.Group();sc.add(g);
  const COLS=6,DEEP=3,LAY=4,SP=1.12,LH=1.08,cg=new T.CylinderGeometry(.47,.47,.92,18),cells=[];
  for(let y=0;y<LAY;y++)for(let x=0;x<COLS;x++)for(let z=0;z<DEEP;z++){
    const m=new T.Mesh(cg,new T.MeshStandardMaterial({color:0x1b2238,roughness:.35,metalness:.55,emissiveIntensity:0}));
    m.position.set((x-(COLS-1)/2)*SP,(y-(LAY-1)/2)*LH,(z-(DEEP-1)/2)*SP);
    m.userData={i:cells.length,x,y,th:(y+.6*x/(COLS-1))/(LAY+.6),n:Math.random()};g.add(m);cells.push(m)}
  const W=COLS*SP+.3,H=LAY*LH+.25,D=DEEP*SP+.3;
  const box=new T.BoxGeometry(W,H,D),shell=new T.Mesh(box,new T.MeshBasicMaterial({transparent:true,opacity:.07,depthWrite:false}));
  const edge=new T.LineSegments(new T.EdgesGeometry(box),new T.LineBasicMaterial({transparent:true,opacity:.85}));g.add(shell,edge);
  const tg=new T.CylinderGeometry(.22,.22,.28,14),tp=new T.Mesh(tg,new T.MeshStandardMaterial({color:0xff4b3a,metalness:.7,roughness:.3})),tn=new T.Mesh(tg,new T.MeshStandardMaterial({color:0x9aa4c0,metalness:.7,roughness:.3}));
  tp.position.set(-1.3,H/2+.14,0);tn.position.set(1.3,H/2+.14,0);g.add(tp,tn);
  // energy rings
  const rings=[0,1].map(i=>{const m=new T.Mesh(new T.TorusGeometry(4.2,.035,8,90),new T.MeshBasicMaterial({transparent:true,opacity:0}));m.rotation.x=Math.PI/2;m.position.y=-H/2-.2;sc.add(m);return m});
  // sparks
  const N=90,sp=new Float32Array(N*3),sv=new Float32Array(N);
  const rs=i=>{sp[i*3]=(Math.random()-.5)*W;sp[i*3+1]=-H/2+Math.random()*.4;sp[i*3+2]=(Math.random()-.5)*D;sv[i]=.8+Math.random()*1.6};
  for(let i=0;i<N;i++){rs(i);sp[i*3+1]=-H/2+Math.random()*H}
  const sg=new T.BufferGeometry();sg.setAttribute('position',new T.BufferAttribute(sp,3));
  const sm=new T.PointsMaterial({size:.11,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}),spk=new T.Points(sg,sm);g.add(spk);
  const ds=drag(canvas,g),ray=new T.Raycaster(),nd=new T.Vector2();
  canvas.addEventListener('pointermove',e=>{if(ds.d||!S.onHover)return;const b=canvas.getBoundingClientRect();
    nd.set((e.clientX-b.left)/b.width*2-1,-((e.clientY-b.top)/b.height*2-1));ray.setFromCamera(nd,cam);
    const h=ray.intersectObjects(cells,false)[0];const i=h?h.object.userData.i:-1;S.st.hi=i;S.onHover(i,e.clientX-b.left,e.clientY-b.top)});
  canvas.addEventListener('pointerleave',()=>{S.st.hi=-1;S.onHover&&S.onHover(-1,0,0)});
  let A=col('--pr','#ffb020'),dim=new T.Color(0x1b2238);
  S.recolor=()=>{A=col('--pr','#ffb020');dim=new T.Color(isLight()?0xc3cbe3:0x1b2238);
    edge.material.color.copy(A);shell.material.color.copy(A);rings.forEach(m=>m.material.color.copy(A));sm.color.copy(A)};S.recolor();
  S.set=p=>{Object.assign(S.st,p)};
  const heatCol=(h,c)=>{h=clamp(h);const a=new T.Color(0x38e1ff),b=new T.Color(0xffc23d),d=new T.Color(0xff3b30);
    return h<.5?c.copy(a).lerp(b,h/.5):c.copy(b).lerp(d,(h-.5)/.5)};
  const okc=new T.Color(0x2fd685),tmp=new T.Color();
  function tick(t,dt){
    if(!fit(S))return;const s=S.st;
    if(s.auto){const k=(t*.14)%1.3;s.level=clamp(k);s.flow=k<1?1:0}
    if(!ds.d){g.rotation.y+=dt*.28+ds.v;ds.v*=.94}
    g.rotation.x+=((mouse.y*.12)-g.rotation.x)*.05;
    const flick=s.trip?(Math.sin(t*28)>0?1:.12):1;
    for(const m of cells){
      const u=m.userData,mt=m.material;let k,c;
      if(s.mode==='cells'){const h=clamp(s.cells&&s.cells[m.userData.i]!=null?s.cells[m.userData.i]:1);
        c=(h>=.5?tmp.copy(new T.Color(0xffc23d)).lerp(okc,(h-.5)/.5):tmp.copy(new T.Color(0xff3b30)).lerp(new T.Color(0xffc23d),h/.5));
        mt.emissiveIntensity=(.3+(1-h)*.35+(h<.3?.2*Math.sin(t*6):0))*flick+(m.userData.i===s.hi?.7:0);mt.color.copy(dim).lerp(c,.4)}
      else if(s.mode==='heat'){k=1;c=heatCol(s.heat+(u.n-.5)*.1*(s.heat>.3?1:0),tmp);
        mt.emissiveIntensity=(.22+s.heat*.55+.12*Math.sin(t*(2+s.heat*6)+u.x))*flick;
        mt.color.copy(dim).lerp(c,.45)}
      else{k=clamp((s.level*1.2-u.th)*5);
        const w=s.flow>0?.5+.5*Math.sin(t*4.5-u.x*.9-u.y*.6):0;
        c=tmp.copy(A).lerp(okc,Math.pow(s.level,3));
        mt.emissiveIntensity=k*(.28+.45*w*s.flow);mt.color.copy(dim).lerp(c,k*.35)}
      mt.emissive.copy(c);
    }
    const on=(s.mode==='soc'&&s.flow>.02)||(s.mode==='heat'&&s.heat>.7&&!s.trip);
    rings.forEach((m,i)=>{const k=((t*.7+i*.5)%1);m.scale.setScalar(.55+k*.85);m.material.opacity=on?(1-k)*.55:0});
    sm.opacity+=(((s.mode==='soc'&&s.flow>.02)?.9:(s.mode==='heat'&&s.heat>.5?.8:0))-sm.opacity)*.08;
    if(sm.opacity>.02){const a=sg.attributes.position.array,hot=s.mode==='heat'?1+s.heat*2:1;
      for(let i=0;i<N;i++){a[i*3+1]+=sv[i]*dt*hot;if(a[i*3+1]>H/2+1.2)rs(i)}sg.attributes.position.needsUpdate=true}
    const pulse=1+(s.mode==='soc'&&s.flow>.02?.5+.5*Math.sin(t*5):0)*.5;pl.intensity=1.4*pulse;pl.color.copy(s.mode==='heat'?heatCol(s.heat,tmp.clone()):A);
    r.render(sc,cam);
  }
  return S;
};

/* ---------------- wheel + regen ---------------- */
FX.wheel=function(canvas){
  if(!canvas)return null;const r=mk(canvas);if(!r)return null;
  const sc=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.1,100);cam.position.set(3,1.6,15.5);cam.lookAt(0,-.4,0);
  const S=reg({canvas,r,cam,sc,tick,st:{kmh:0,kw:0},v:0},canvas);
  sc.add(new T.AmbientLight(0xffffff,.8));const dl=new T.DirectionalLight(0xffffff,1.2);dl.position.set(4,6,8);sc.add(dl);
  const gl=new T.PointLight(0xffffff,2,12);gl.position.set(0,0,2);sc.add(gl);
  const w=new T.Group();sc.add(w);
  const tire=new T.Mesh(new T.TorusGeometry(1.6,.6,20,60),new T.MeshStandardMaterial({color:0x14161f,roughness:.95}));w.add(tire);
  // tread blocks so rotation is visible
  const tb=new T.BoxGeometry(.22,.3,1.0),tm=new T.MeshStandardMaterial({color:0x090a10,roughness:1});
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2,m=new T.Mesh(tb,tm);m.position.set(Math.cos(a)*2.18,Math.sin(a)*2.18,0);m.rotation.z=a;w.add(m)}
  const metal=new T.MeshStandardMaterial({color:0xaab3d0,metalness:.9,roughness:.28});
  const rim=new T.Mesh(new T.CylinderGeometry(1.2,1.2,.5,40),metal);rim.rotation.x=Math.PI/2;w.add(rim);
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2,s=new T.Mesh(new T.BoxGeometry(.28,1.05,.34),new T.MeshStandardMaterial({color:0xd7def5,metalness:.9,roughness:.2}));
    s.position.set(Math.cos(a)*.65,Math.sin(a)*.65,.12);s.rotation.z=a-Math.PI/2;w.add(s)}
  const hub=new T.Mesh(new T.CylinderGeometry(.28,.28,.6,20),metal);hub.rotation.x=Math.PI/2;w.add(hub);
  const discM=new T.MeshStandardMaterial({color:0x222,emissive:0xffb020,emissiveIntensity:0,metalness:.6,roughness:.4});
  const disc=new T.Mesh(new T.TorusGeometry(.98,.09,12,56),discM);disc.position.z=-.1;w.add(disc);
  w.rotation.y=-.35;
  // road
  const road=new T.Mesh(new T.PlaneGeometry(40,5),new T.MeshBasicMaterial({transparent:true,opacity:.35,color:0x000000}));road.rotation.x=-Math.PI/2;road.position.y=-2.2;sc.add(road);
  const dg=new T.BoxGeometry(1.4,.02,.16),dm=new T.MeshBasicMaterial({transparent:true,opacity:.8}),dashes=[];
  for(let i=0;i<16;i++){const m=new T.Mesh(dg,dm);m.position.set(-16+i*2.5,-2.19,1.1);sc.add(m);dashes.push(m)}
  const A0=()=>col('--pr','#ffb020');S.recolor=()=>{dm.color.copy(A0());road.material.color.set(isLight()?0x8892b5:0x000000)};S.recolor();
  S.set=p=>Object.assign(S.st,p);const ds=drag(canvas,sc);const okc=new T.Color(0x2fd685);
  function tick(t,dt){
    if(!fit(S))return;
    const tgt=S.st.kmh/3.6;S.v+=(tgt-S.v)*Math.min(1,dt*6);
    w.rotation.z-=S.v*dt*.55;dashes.forEach(m=>{m.position.x-=S.v*dt*1.4;if(m.position.x<-20)m.position.x+=40});
    w.position.y=Math.sin(t*14)*.012*Math.min(1,S.v/6);
    if(!ds.d)sc.rotation.y+=((mouse.x*.35)-sc.rotation.y)*.04;
    const kw=S.st.kw,k=clamp(Math.abs(kw)/60),c=kw<0?okc:A0();
    discM.emissive.copy(c);discM.emissiveIntensity=.15+k*1.6;gl.color.copy(c);gl.intensity=.5+k*5;
    r.render(sc,cam);
  }
  return S;
};

/* ---------------- loop + toggle ---------------- */
let last=0;
function loop(ms){
  requestAnimationFrame(loop);
  const t=ms/1000,dt=Math.min(.05,t-last);last=t;
  if(!FX.on||document.hidden)return;
  for(const s of FX.scenes)if(s.vis)s.tick(t,dt);
}
FX.refresh=()=>FX.scenes.forEach(s=>s.recolor&&s.recolor());
FX.setOn=v=>{FX.on=!!v;document.body.classList.toggle('no3d',!FX.on);document.body.classList.toggle('has3d',FX.on&&!!FX.lab);
  try{localStorage.setItem('fc.fx',FX.on?'on':'off')}catch(e){}
  const b=document.getElementById('fx');if(b)b.classList.toggle('off',!FX.on)};
FX.start=()=>{FX.setOn(FX.on);requestAnimationFrame(loop)};
})();
