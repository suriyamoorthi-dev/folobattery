const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],root=$('#root'),page=document.body.dataset.page;
const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN'),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const get=(u,o)=>fetch(u,o).then(r=>r.json()),tag=t=>`<span class="tag ${esc(t).toLowerCase()}">${esc(t)}</span>`;
const ls={g:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},s:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const stat=(l,v,s='',ic='')=>`<div class="card stat"><div class="l">${ic?`<i class="si">${ic}</i>`:''}${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
const table=(h,rows)=>`<div class="wrap"><table><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${h.length}">No data</td></tr>`}</table></div>`;
function bars(rows,f=v=>v){const m=Math.max(1,...rows.map(r=>r[1]));return rows.map(r=>`<div class="bar"><span title="${esc(r[0])}">${esc(r[0])}</span><div><i data-w="${r[1]/m*100}"></i></div><span>${f(r[1])}</span></div>`).join('')}
const ring=(v,sz=52,cl0)=>{const r=sz/2-5,c=2*Math.PI*r,cl=cl0||v>=70?'var(--ok)':v>=40?'var(--wa)':'var(--er)',h=sz/2;
 return `<svg class="ring" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}"><circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="var(--tr)" stroke-width="5"/><circle class="rg" cx="${h}" cy="${h}" r="${r}" fill="none" stroke="${cl}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-o="${c*(1-v/100)}" transform="rotate(-90 ${h} ${h})"/><text class="rt" x="50%" y="50%" text-anchor="middle" dominant-baseline="central">${Math.round(v)}</text></svg>`};
function donut(rows,label){const tot=rows.reduce((a,r)=>a+r[1],0)||1,R=52,C=2*Math.PI*R;let off=0;
 const arcs=rows.map(([n,v,c])=>{const len=v/tot*C,s=`<circle class="dn" r="${R}" cx="70" cy="70" fill="none" stroke="${c}" stroke-width="16" stroke-dasharray="0 ${C}" data-d="${Math.max(0,len-2)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${esc(n)}: ${v}</title></circle>`;off+=len;return s}).join('');
 return `<div class="donut"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="${R}" fill="none" stroke="var(--tr)" stroke-width="16"/>${arcs}<text x="70" y="68" text-anchor="middle" class="dv">${tot}</text><text x="70" y="86" text-anchor="middle" class="dl">${label}</text></svg><ul>${rows.map(r=>`<li><i style="background:${r[2]}"></i>${esc(r[0])}<b>${r[1]}</b></li>`).join('')}</ul></div>`}
const grow=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
 $$('i[data-w]').forEach(i=>i.style.width=i.dataset.w+'%');$$('.rg').forEach(i=>i.style.strokeDashoffset=i.dataset.o);$$('.dn').forEach(i=>i.style.strokeDasharray=i.dataset.d)}));
const deb=(f,t=250)=>{let h;return(...a)=>{clearTimeout(h);h=setTimeout(()=>f(...a),t)}};
const SEV={Critical:'#ff5b4d',High:'#f0701f',Medium:'#ffc23d',Low:'#2fd685'};
function uploader(kind,label){return `<div class="bar-actions"><label class="btn">${label}<input type="file" accept=".csv" data-up="${kind}" hidden></label>
 <button data-sample="${kind=='logs'?'logs':'sessions'}">Load sample</button>${kind=='logs'?'<button data-sample="predictive">Load predictive sample</button>':''}</div>`}
function wireUploads(reload){
 $$('[data-up]').forEach(i=>i.onchange=async()=>{const fd=new FormData();fd.append('file',i.files[0]);const r=await get('/api/upload/'+i.dataset.up,{method:'POST',body:fd});toast(r.error||'Loaded '+i.files[0].name);reload()});
 $$('[data-sample]').forEach(b=>b.onclick=async()=>{await get('/api/sample/'+b.dataset.sample,{method:'POST'});toast('Sample data loaded');reload()})}

/* ---------- toast, count-up, drawer ---------- */
const toast=m=>{let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';document.body.appendChild(t)}t.textContent=m;t.classList.add('on');clearTimeout(t.h);t.h=setTimeout(()=>t.classList.remove('on'),2600)};
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
function countUp(el){if(el.dataset.a)return;el.dataset.a=1;const m=el.textContent.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);if(!m||RM)return;const to=parseFloat(m[2].replace(/,/g,'')),dec=(m[2].split('.')[1]||'').length,t0=performance.now();
 (function f(t){const k=Math.min(1,(t-t0)/900),e=1-Math.pow(1-k,3),v=to*e;el.textContent=m[1]+(dec?v.toFixed(dec):Math.round(v).toLocaleString('en-IN'))+m[3];if(k<1)requestAnimationFrame(f)})(t0)}
new MutationObserver(()=>$$('.stat .v:not([data-a])').forEach(countUp)).observe(root||document.body,{childList:true,subtree:true});
function drawer(html){let o=$('#ov'),d=$('#dr');if(!o){o=document.createElement('div');o.id='ov';o.className='ov';d=document.createElement('aside');d.id='dr';d.className='drawer';document.body.append(o,d);o.onclick=()=>closeDrawer()}
 d.innerHTML=`<button class="x ghost" aria-label="Close">✕</button>`+html;d.querySelector('.x').onclick=closeDrawer;o.classList.add('on');d.classList.add('on')}
function closeDrawer(){$('#ov')&&$('#ov').classList.remove('on');$('#dr')&&$('#dr').classList.remove('on')}
const meter=(l,v,max,u,warn)=>{const k=Math.min(100,v/max*100),c=v>=warn?'e':v>=warn*.8?'w':'';return `<div class="meter"><span>${l}</span><div><i class="${c}" style="width:${k}%"></i></div><b>${v}${u}</b></div>`};

/* ---------- charts ---------- */
function ch(el,S,o={}){
 const W=700,H=o.h||230,L=46,R=14,T=14,B=28,pts=S.flatMap(s=>s.pts),x1=Math.max(...pts.map(p=>p[0]))||1,Y0=o.y0??0,Y1=o.y1??(Math.max(...pts.map(p=>p[1]))*1.1||1),nice=(a,b)=>{const r=(b-a)||1,u=Math.pow(10,Math.floor(Math.log10(r/4))),f=r/4/u,st=(f<1.5?1:f<3.5?2:f<7.5?5:10)*u;return[Math.floor(a/st)*st,Math.ceil(b/st)*st,st]},[y0,y1,ys]=nice(Y0,Y1),xs=o.xf?Math.max(1,Math.ceil(x1/7)):nice(0,x1)[2];
 const X=v=>L+v/x1*(W-L-R),Y=v=>T+(1-(v-y0)/(y1-y0))*(H-T-B),xl=v=>o.xf?o.xf(v):+v.toFixed(v<10?1:0);let g='';
 for(let v=y0;v<=y1+1e-9;v+=ys){g+=`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--bd)"/><text x="6" y="${Y(v)+4}">${+v.toFixed(v<10?1:0)}</text>`}
 for(let v=0;v<=x1+1e-9;v+=xs){if(o.xl&&X(v)>W-R-80)continue;g+=`<text x="${X(v)-(o.xf?14:8)}" y="${H-8}">${xl(v)}</text>`}
 if(o.xl)g+=`<text x="${W-R-60}" y="${H-8}" text-anchor="end">${o.xl}</text>`;
 if(o.ref!=null)g+=`<line x1="${L}" x2="${W-R}" y1="${Y(o.ref)}" y2="${Y(o.ref)}" stroke="var(--er)" stroke-dasharray="5 4"/><text x="${L+4}" y="${Y(o.ref)-4}" style="fill:var(--er)">${o.refl||''}</text>`;
 if(o.zero)g+=`<line x1="${L}" x2="${W-R}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--mu)" stroke-opacity=".5"/>`;
 const id='g'+Math.random().toString(36).slice(2,7);
 S.forEach((s,i)=>{const d=s.pts.map((p,j)=>(j?'L':'M')+X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('');
  g+=`<defs><linearGradient id="${id}${i}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.c}" stop-opacity=".32"/><stop offset="1" stop-color="${s.c}" stop-opacity="0"/></linearGradient></defs><path class="ar" d="${d}L${X(s.pts.at(-1)[0])} ${Y(y0)}L${X(0)} ${Y(y0)}Z" fill="url(#${id}${i})"/><path class="ln" pathLength="1" d="${d}" stroke="${s.c}" style="color:${s.c}"/>`});
 g+=`<line id="${id}c" y1="${T}" y2="${H-B}" stroke="var(--tx)" stroke-opacity=".5" style="display:none"/>`+S.map((s,i)=>`<circle id="${id}d${i}" r="5" fill="${s.c}" stroke="var(--card)" stroke-width="2" style="display:none"/>`).join('');
 el.innerHTML=`<div class="legend">${S.map(s=>`<span><i style="background:${s.c}"></i>${s.n}</span>`).join('')}</div><div class="ch"><svg viewBox="0 0 ${W} ${H}">${g}</svg><div class="tip"></div></div>`;
 const svg=el.querySelector('svg'),tip=el.querySelector('.tip'),near=(s,x)=>s.pts.reduce((a,p)=>Math.abs(p[0]-x)<Math.abs(a[0]-x)?p:a);
 const cur=x=>{const c=svg.querySelector('#'+id+'c');c.style.display='';c.setAttribute('x1',X(x));c.setAttribute('x2',X(x));return S.map((s,i)=>{const p=near(s,x),d=svg.querySelector('#'+id+'d'+i);d.style.display='';d.setAttribute('cx',X(p[0]));d.setAttribute('cy',Y(p[1]));return[s,p]})};
 svg.onmousemove=e=>{const r=svg.getBoundingClientRect(),x=((e.clientX-r.left)/r.width*W-L)/(W-L-R)*x1;if(x<0||x>x1)return;const h=cur(x);tip.style.opacity=1;tip.style.left=(e.clientX-r.left)+'px';tip.style.top=(e.clientY-r.top)+'px';tip.innerHTML=h.map(([s,p])=>`${s.n}: <b>${p[1]}</b>`).join('<br>')+`<br>${o.xf?'':'t = '}${xl(near(S[0],x)[0])}`};
 svg.onmouseleave=()=>{tip.style.opacity=0};
 return{cur}}
function play(n,ms,cb,done){if(RM){cb(n-1);done&&done();return()=>{}}let on=true;const t0=performance.now();(function f(t){if(!on)return;const k=Math.max(0,Math.min(1,(t-t0)/ms));cb(Math.max(0,Math.min(n-1,Math.floor(k*(n-1)))));if(k<1)requestAnimationFrame(f);else done&&done()})(t0);return()=>{on=false}}

/* ---------- pages ---------- */
const P={};
P.dashboard=async()=>{
 const [s,tl,h,f]=await Promise.all([get('/api/summary'),get('/api/timeline'),get('/api/predictive'),get('/api/faults')]);
 const sev=Object.entries(s.bySeverity).map(([k,v])=>[k,v,SEV[k]||'#888']);
 root.innerHTML=`<div class="hero"><canvas id="hero3d"></canvas><div class="hc"><span class="pill"><i></i>Live · ${esc(s.source)} data</span><h2>Charger operations at a glance</h2><p>${s.faults} faults across ${s.chargers} chargers. Drag the 3D battery pack, or jump into the engineering labs to simulate charging, heat and range.</p>
 <div class="hl"><a href="/charging-lab">🔌 Charging curve</a><a href="/thermal-lab">🌡️ Thermal</a><a href="/drive-cycle-lab">🛣️ Drive cycle</a><a href="/battery-twin">🔋 Battery twin</a><a href="#" id="pr">🖨️ Print report</a></div>
 <div class="kp"><div><b>${s.chargers}</b><small>chargers</small></div><div><b>${s.atRisk}</b><small>at risk</small></div><div><b>${inr(s.loss)}</b><small>revenue lost</small></div></div></div></div>
 <div class="grid">${stat('Faults detected',s.faults,`${s.critical} critical`,'⚠️')}${stat('Chargers at risk',s.atRisk,`of ${s.chargers} with faults`,'🛰️')}${stat('Downtime',s.downtime+' h','estimated','⏱️')}${stat('Revenue loss',inr(s.loss),'from downtime','📉')}${stat('Session revenue',inr(s.revenue),s.sessions+' sessions','💰')}</div>
 <div class="grid two"><div class="card"><h2>Fault timeline</h2><div id="tl"></div></div><div class="card"><h2>Severity mix</h2>${donut(sev,'faults')}</div></div>
 <div class="card"><h2>Fleet health <small style="color:var(--mu);font-weight:400">· click a charger to inspect its faults</small></h2><div class="fleet">${h.map(x=>`<a class="ft tl r-${x.riskLevel.toLowerCase()}" href="/fault-diagnosis?q=${encodeURIComponent(x.chargerId)}">${ring(x.healthScore,50)}<div><b>${esc(x.chargerId)}</b><small>${x.faultCount} faults</small>${tag(x.riskLevel)}</div></a>`).join('')}</div></div>
 <div class="grid two"><div class="card"><h2>Faults by type</h2>${bars(s.byType)}</div><div class="card"><h2>Revenue by site</h2>${bars(s.sites,inr)}</div></div>
 <div class="card"><h2>Recent activity</h2><ul class="feed">${f.slice(0,7).map(x=>`<li><i class="dot ${x.severity.toLowerCase()}"></i><div><b>${esc(x.faultType)}</b> on ${esc(x.chargerId)}<small>${esc(x.timestamp)} · ${esc(x.rootCause.split(',')[0])}</small></div><span style="margin-left:auto">${tag(x.severity)}</span></li>`).join('')}</ul></div>
 <p class="sub">Data source: ${esc(s.source)}. Upload your own CSVs on the Fault Diagnosis and Performance pages.</p>`;
 grow();ch($('#tl'),[{n:'Faults / day',c:'#ffb020',pts:tl.map((d,i)=>[i,d.faults])},{n:'Downtime (h)',c:'#38e1ff',pts:tl.map((d,i)=>[i,d.downtime])}],{xf:v=>(tl[Math.round(v)]||{day:''}).day.slice(5),h:250});
 $('#pr').onclick=e=>{e.preventDefault();print()};
 window.FX&&FX.pack($('#hero3d'),{auto:true,mode:'soc'})};
P.faults=async()=>{
 const f=await get('/api/faults'),Q={q:new URLSearchParams(location.search).get('q')||'',sv:'',k:'timestamp',d:-1,p:0},N=12;
 const sevs=['Critical','High','Medium','Low'];
 root.innerHTML=uploader('logs','Upload log CSV')+`<div class="bar-actions"><input id="q" placeholder="Search charger, fault, cause…" style="min-width:260px" value="${esc(Q.q)}"><div class="chips" id="chips" style="margin:0"></div><span class="sp"></span><a class="btn" href="/api/faults.csv">⬇ Export CSV</a></div><div class="card" id="tb"></div>`;
 const cols=[['timestamp','Time'],['chargerId','Charger'],['faultType','Fault'],['severity','Severity'],['downtime','Downtime']],rank=x=>SEV[x]?sevs.length-sevs.indexOf(x):0;
 const draw=()=>{const q=Q.q.toLowerCase();let r=f.filter(x=>(!Q.sv||x.severity==Q.sv)&&(`${x.chargerId} ${x.faultType} ${x.rootCause}`.toLowerCase().includes(q)));
  r.sort((a,b)=>{const A=Q.k=='severity'?rank(a.severity):a[Q.k],B=Q.k=='severity'?rank(b.severity):b[Q.k];return(A>B?1:A<B?-1:0)*Q.d});
  const pages=Math.max(1,Math.ceil(r.length/N));Q.p=Math.min(Q.p,pages-1);const pg=r.slice(Q.p*N,Q.p*N+N);
  $('#chips').innerHTML=`<button class="chipb ${Q.sv?'':'on'}" data-s="">All<b>${f.length}</b></button>`+sevs.map(s=>`<button class="chipb ${Q.sv==s?'on':''}" data-s="${s}">${s}<b>${f.filter(x=>x.severity==s).length}</b></button>`).join('');
  $$('#chips button').forEach(b=>b.onclick=()=>{Q.sv=b.dataset.s;Q.p=0;draw()});
  $('#tb').innerHTML=`<h2>${r.length} of ${f.length} faults</h2><div class="wrap"><table><tr>${cols.map(([k,l])=>`<th class="s ${Q.k==k?'on'+(Q.d<0?' d':''):''}" data-k="${k}">${l}</th>`).join('')}<th>Root cause</th></tr>${pg.map((x,i)=>`<tr class="cl" data-i="${i}"><td>${esc(x.timestamp)}</td><td>${esc(x.chargerId)}</td><td>${esc(x.faultType)}</td><td>${tag(x.severity)}</td><td>${x.downtime} h</td><td>${esc(x.rootCause)}</td></tr>`).join('')||'<tr><td colspan="6">No faults match</td></tr>'}</table></div>
   <div class="pager"><span>Page ${Q.p+1} / ${pages}</span><button id="pv" ${Q.p?'':'disabled'}>‹ Prev</button><button id="nx" ${Q.p<pages-1?'':'disabled'}>Next ›</button></div>`;
  $$('th.s').forEach(t=>t.onclick=()=>{Q.d=Q.k==t.dataset.k?-Q.d:1;Q.k=t.dataset.k;draw()});
  $('#pv').onclick=()=>{Q.p--;draw()};$('#nx').onclick=()=>{Q.p++;draw()};
  $$('tr.cl').forEach(t=>t.onclick=()=>{const x=pg[+t.dataset.i];
   drawer(`${tag(x.severity)}<h2>${esc(x.faultType)}</h2><p class="sub" style="margin:0">${esc(x.chargerId)} · connector ${esc(x.connectorId)} · ${esc(x.timestamp)}</p>
   <h3>What happened</h3><p>${esc(x.description)}</p><h3>Sensor readings</h3>${meter('Temperature',x.temperature,100,' °C',70)}${meter('Current',x.current,120,' A',80)}${meter('Voltage',x.voltage,500,' V',440)}
   <h3>Root cause</h3><p>${esc(x.rootCause)}</p><h3>Impact</h3><p>${esc(x.impact)} · est. downtime <b>${x.downtime} h</b></p><h3>Recommended fix</h3><p>${esc(x.resolution)}</p>
   <h3>Raw log</h3><p><code>${esc(x.errorCode)}</code> <code>${esc(x.ocppStatus)}</code></p><p class="sub" style="margin-top:6px">${esc(x.stop)}</p>`)})};
 $('#q').oninput=deb(()=>{Q.q=$('#q').value;Q.p=0;draw()},120);draw();wireUploads(()=>P.faults())};
P.cost=async()=>{
 const run=async(q='')=>{const c=await get('/api/cost'+q);$('#out').innerHTML=`<div class="grid">${stat('Total revenue lost',inr(c.total),'','💸')}${stat('Latest day',inr(c.latestDay),'','📅')}${stat('Latest month',inr(c.latestMonth),'','🗓️')}${stat('Hourly revenue',inr(c.hourly),'per charger hour','⏱️')}</div><div class="grid two"><div class="card"><h2>Loss share by fault</h2>${bars(c.top.map(t=>[t[0],t[1]]),inr)}</div><div class="card"><h2>Costliest faults</h2>${table(['Fault','Loss','Count'],c.top.map(t=>[esc(t[0]),inr(t[1]),t[2]]))}</div></div>`;grow()};
 const c0=await get('/api/cost');root.innerHTML=`<div class="card"><h2>Cost assumptions</h2><div class="fields"><label class="f">Average session value (₹)<input id="a" type="number" min="1" value="${c0.params.avgSessionValue}"></label><label class="f">Sessions per day<input id="b" type="number" min="1" value="${c0.params.sessionsPerDay}"></label></div></div><div id="out"></div>`;
 const go=deb(()=>run(`?avgSessionValue=${$('#a').value}&sessionsPerDay=${$('#b').value}`));$('#a').oninput=go;$('#b').oninput=go;run()};
P.predictive=async()=>{const h=await get('/api/predictive');const n=k=>h.filter(x=>x.riskLevel==k).length;
 root.innerHTML=`<div class="grid">${stat('Critical',n('Critical'),'','🔴')}${stat('High risk',n('High'),'','🟠')}${stat('Medium',n('Medium'),'','🟡')}${stat('Low',n('Low'),'','🟢')}</div><div class="card"><h2>Charger health</h2>`+
 table(['Charger','Health','Risk','Faults','Patterns','Est. loss'],h.map(x=>[`<a href="/fault-diagnosis?q=${encodeURIComponent(x.chargerId)}">${esc(x.chargerId)}</a>`,ring(x.healthScore,46),tag(x.riskLevel),x.faultCount,x.patterns.length?`<ul class="pat">${x.patterns.map(p=>`<li>${esc(p)}</li>`).join('')}</ul>`:'None',inr(x.estimatedLoss)]))+`</div><p class="sub">Health starts at 100 and drops with fault severity, weighted so recent faults count more. Severity rises with repeats within 24 hours and with extreme sensor readings.</p>`;grow()};
P.whatif=async()=>{
 root.innerHTML=`<div class="grid two"><div class="card"><h2>Scenario</h2>
 ${[['fr','Fewer faults (preventive maintenance)',30],['mr','Faster repairs (shorter downtime)',25]].map(([k,l,v])=>`<label class="f">${l}: <b id="${k}v">${v}%</b><input type="range" id="${k}" min="0" max="80" value="${v}"></label>`).join('<br>')}
 <div class="fields" style="margin-top:14px"><label class="f">Preventive cost / month (₹)<input id="pm" type="number" min="0" value="15000"></label></div></div><div id="res"></div></div>`;
 const run=async()=>{$('#frv').textContent=$('#fr').value+'%';$('#mrv').textContent=$('#mr').value+'%';
  const w=await get(`/api/whatif?fr=${$('#fr').value}&mr=${$('#mr').value}&pm=${$('#pm').value}`);
  $('#res').innerHTML=`<div class="grid">${stat('Baseline loss / month',inr(w.baseline),'','📉')}${stat('Scenario loss / month',inr(w.scenario),'','🧪')}${stat('Net benefit',inr(w.net),w.roi===null?'':'ROI '+w.roi+'%','🏆')}</div>`;
  $('#cmp').innerHTML=`<div class="grid two"><div class="card"><h2>Baseline loss by fault</h2>${bars(w.byType.map(r=>[r[0],r[1]]),inr)}</div><div class="card"><h2>Scenario loss by fault</h2>${bars(w.byType.map(r=>[r[0],r[2]]),inr)}</div></div>`;grow()};
 root.insertAdjacentHTML('beforeend','<div id="cmp"></div>');
 const go=deb(run,150);['fr','mr','pm'].forEach(i=>$('#'+i).oninput=go);run()};
P.alerts=async()=>{const a=await get('/api/alerts'),done=new Set(await get('/api/ack')),K=x=>x.chargerId+'|'+x.rootFault;let flt='';
 const n=p=>a.filter(x=>x.priority==p).length;
 const draw=()=>{$('#al').innerHTML=a.filter(x=>!flt||x.priority==flt).map(x=>`<div class="card ac ${x.priority} ${done.has(K(x))?'done':''}"><h2>${esc(x.chargerId)} ${tag(x.priority)} ${tag(x.severity)}<button class="${done.has(K(x))?'':'p'}" data-k="${esc(K(x))}">${done.has(K(x))?'↺ Reopen':'✓ Acknowledge'}</button></h2>
 <p><b>${esc(x.rootFault)}</b> · ${x.faultCount} faults · ${x.confidence}% confidence · act by ${x.deadline} · est. loss ${inr(x.estimatedLoss)}</p>
 <p class="sub" style="margin:0 0 4px">Cause: ${esc(x.cause)} → ${esc(x.effect)}</p><p class="sub" style="margin:0 0 4px">Related: ${x.related.length?esc(x.related.join(', ')):'none'}</p><p>Fix: ${esc(x.resolution)}</p></div>`).join('')||'<p class="sub">No alerts in this view.</p>';
  $$('#al button').forEach(b=>b.onclick=async()=>{const k=b.dataset.k,r=await send('/api/ack','POST',{key:k});done.clear();(await get('/api/ack')).forEach(x=>done.add(x));toast(done.has(k)?'Alert acknowledged':'Alert reopened');draw();cnt()})};
 const cnt=()=>$('#ak').textContent=`${a.filter(x=>done.has(K(x))).length} of ${a.length} acknowledged`;
 root.innerHTML=`<div class="grid">${stat('Immediate',n('immediate'),'','🚨')}${stat('Urgent',n('urgent'),'','🔥')}${stat('Scheduled',n('scheduled'),'','🗓️')}${stat('Monitor',n('monitor'),'','👀')}</div>
 <div class="bar-actions"><div class="chips" style="margin:0">${['','immediate','urgent','scheduled','monitor'].map(p=>`<button class="chipb ${p?'':'on'}" data-p="${p}">${p||'All'}</button>`).join('')}</div><span class="sp"></span><span class="sub" id="ak" style="margin:0"></span></div><div id="al"></div>`;
 $$('.chips button').forEach(b=>b.onclick=()=>{flt=b.dataset.p;$$('.chips button').forEach(x=>x.classList.toggle('on',x==b));draw()});draw();cnt()};
P.perf=async()=>{const render=async()=>{const p=await get('/api/performance');root.innerHTML=uploader('sessions','Upload sessions CSV')+`<div class="card"><h2>Revenue by site</h2>${bars(p.sites.map(s=>[s.site,s.revenue]),inr)}</div><div class="card"><h2>Sites</h2>${table(['Site','Chargers','Sessions','Revenue','Energy kWh','Avg ₹/session','Utilisation'],p.sites.map(s=>[esc(s.site),s.chargers,s.sessions,inr(s.revenue),s.energy,inr(s.avgRevenue),s.utilization+'%']))}</div><div class="card"><h2>Chargers</h2>${table(['Charger','Site','Sessions/day','Revenue','Utilisation','Status'],p.chargers.map(c=>[esc(c.chargerId),esc(c.site),c.perDay,inr(c.revenue),c.utilization+'%',tag(c.performance)]))}</div>`;grow();wireUploads(render)};render()};
P.help=async()=>{const di=await get('/api/db/info');root.innerHTML=`<div class="card"><h2>Storage (SQLite)</h2><p>File <code>${esc(di.file)}</code> · ${di.kb} KB · ${di.packs} battery packs · ${di.readings} readings · ${di.acks} acknowledged alerts</p><p class="sub" style="margin:0">Uploads: ${di.uploads.length?di.uploads.map(u=>esc(u.kind)+': '+esc(u.filename)+' ('+esc(u.uploaded_at)+')').join(' · '):'none yet (using bundled samples)'}</p></div>`+`<div class="card"><h2>Log CSV columns</h2><p><code>timestamp, errorCode, connectorId, chargerId, temperature, voltage, current, ocppStatus, transactionStopReason</code></p><h2>Session CSV columns</h2><p><code>siteId, chargerId, connectorId, energy_kWh, sessionDurationMin, tariffINR, revenueINR, startTime, stopTime</code></p></div>
<div class="card"><h2>How it works</h2><p>Each log row is matched against 11 fault rules (keywords plus sensor limits such as current above 80 A or temperature above 70 °C) to give a fault type, severity, downtime and fix. Health scores, alert chains and the what-if simulator all build on those faults. Cost uses average session value × sessions per day ÷ 24 as hourly revenue.</p><p>Health and “latest day/month” are measured against the newest timestamp in your data, so older sample logs still give meaningful results.</p></div>
<div class="card"><h2>Shortcuts</h2><div class="help3"><span><kbd>Ctrl</kbd> <kbd>K</kbd></span><span>Command palette: jump to any page or action</span><span><kbd>T</kbd></span><span>Toggle light / dark theme</span><span><kbd>D</kbd></span><span>Toggle 3D effects (turn off on slow devices)</span><span><kbd>Esc</kbd></span><span>Close drawer or palette</span></div></div>`};

/* ---------- battery fleet (SQLite-backed) ---------- */
const send=(u,m,b)=>fetch(u,{method:m,headers:{'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({ok:r.ok,...(await r.json().catch(()=>({})))}));
P.fleet=async()=>{
 const GR={A:'#2fd685',B:'#86d957',C:'#ffc23d',D:'#f0701f',E:'#ff5b4d'},PAL=['#ffb020','#38e1ff','#a78bfa','#2fd685','#ff5b4d','#f472b6','#94a3b8','#facc15'];
 const gt=g=>`<span class="tag" style="background:${GR[g]||'#888'}">Grade ${g}</span>`,today=new Date().toISOString().slice(0,10);
 let packs=[],fl={},sel=+new URLSearchParams(location.search).get('pack')||null,view='v',cells=null,det=null,fx=null;
 root.innerHTML=`<div class="bar-actions"><button class="p" id="np">＋ Add pack</button><label class="btn">⬆ Import readings CSV<input type="file" accept=".csv" id="imp" hidden></label><button id="rst">↺ Reset demo data</button><span class="sp"></span><span class="sub" id="dbi" style="margin:0"></span></div>
 <div id="fh"></div>
 <div class="card"><h2>Packs <small style="color:var(--mu);font-weight:400">· click one to open its 3D cell map and forecast</small></h2><div class="fleet" id="tiles"></div></div>
 <div id="dt">
  <div class="grid two"><div class="card"><div class="bar-actions" style="margin:0 0 10px"><h2 style="margin:0">3D cell map</h2><span class="sp"></span><div class="seg" id="vw"><button data-v="v" class="on">Voltage</button><button data-v="t">Temperature</button></div></div>
   <div class="stage tall"><canvas id="c3d"></canvas><div class="ctip" id="ctip"></div><span class="hint">drag to rotate · hover a cell</span></div><div class="cleg"><span>weak</span><i></i><span>healthy</span></div><p class="sub" id="cinfo" style="margin:8px 0 0"></p></div>
  <div class="card" id="met"></div></div>
  <div class="grid" id="kp"></div>
  <div class="card"><h2>State of health: history and forecast</h2><div id="c-soh"></div></div>
  <div class="grid two"><div class="card"><h2>Internal resistance</h2><div id="c-ir"></div></div><div class="card"><h2>Temperature (°C)</h2><div id="c-t"></div></div></div>
  <div class="card"><h2>Alerts for this pack</h2><div id="al"></div></div>
  <div class="card"><h2>Log a reading</h2><div class="fields" id="frm">
   <label class="f">Date<input id="r_day" type="date" value="${today}"></label><label class="f">Cycle count<input id="r_cycle" type="number" min="0" style="width:110px"></label>
   <label class="f">Cell voltage (V)<input id="r_v" type="number" step=".001" value="3.72" style="width:110px"></label><label class="f">Temperature (°C)<input id="r_t" type="number" step=".1" value="30" style="width:110px"></label>
   <label class="f">Int. resistance<input id="r_ir" type="number" step=".001" value="0.08" style="width:110px"></label><label class="f">Measured SOH (optional, 0-1)<input id="r_s" type="number" step=".001" min=".3" max="1.05" placeholder="model estimates" style="width:150px"></label>
   <label class="f">&nbsp;<button class="p" id="r_add">Add reading</button></label></div><p class="sub" style="margin:0 0 10px">Leave measured SOH empty and the Python SOH model estimates it from voltage, temperature, resistance and cycles.</p><div id="rd"></div></div>
 </div>
 <div class="grid two"><div class="card"><h2>Grade mix</h2><div id="gm"></div></div><div class="card"><h2>Fleet alerts</h2><div id="fa"></div></div></div>
 <div class="card"><h2>Compare all packs: SOH vs cycles</h2><div id="cmp"></div></div>`;
 if(window.FX&&FX.ok){fx=FX.pack($('#c3d'),{mode:'cells'});if(fx){FX.lab=true;FX.setOn(FX.on);
  fx.onHover=(i,x,y)=>{const t=$('#ctip');if(i<0||!cells||cells.error){t.style.opacity=0;return}t.style.opacity=1;t.style.left=x+'px';t.style.top=y+'px';
   t.innerHTML=`<b>Cell #${i+1}</b> · layer ${Math.floor(i/18)+1}<br>${cells.v[i].toFixed(3)} V · ${cells.t[i]} °C`}}}
 const paintCells=()=>{if(!fx)return;if(!cells||cells.error){fx.set({mode:'soc',level:1,flow:0});return}
  const h=cells[view].map(x=>view=='v'?1-Math.abs(x-cells.vMean)*1000/80:1-(x-30)/30);fx.set({mode:'cells',cells:h})};
 const head=()=>{$('#fh').innerHTML=`<div class="grid">${stat('Packs',fl.packs,fl.kwh+' kWh installed','📦')}${stat('Average SOH',fl.avgSoh==null?'-':fl.avgSoh+'%','fleet health','🔋')}${stat('Need attention',fl.attention,'SOH under 80% or high alerts','🚨')}${stat('Second-life candidates',fl.secondLife,'60 to 80% SOH','♻️')}</div>`;
  $('#tiles').innerHTML=packs.map(p=>{const s=p.stats;return `<div class="ft tl ${p.id==sel?'sel':''}" data-id="${p.id}" tabindex="0">${s.empty?'<span style="width:50px;text-align:center">–</span>':ring(s.health,50,GR[s.grade])}<div><b>${esc(p.name)}</b><small>${s.empty?'no readings':s.cycle+' cycles · '+p.capacity_kwh+' kWh'}</small>${s.empty?'':gt(s.grade)}</div></div>`}).join('')||'<p class="sub">No packs yet. Add one or reset the demo data.</p>';
  $$('#tiles .ft').forEach(t=>{t.onclick=()=>pick(+t.dataset.id);t.onkeydown=e=>{if(e.key=='Enter')pick(+t.dataset.id)}});
  const gm=Object.entries(fl.grades||{}).filter(r=>r[1]).map(([g,n])=>['Grade '+g,n,GR[g]]);$('#gm').innerHTML=gm.length?donut(gm,'packs'):'<p class="sub">No data</p>';grow();
  $('#fa').innerHTML=(fl.alerts||[]).length?`<ul class="feed">${fl.alerts.slice(0,8).map(a=>`<li class="cl" data-id="${a.packId}" style="cursor:pointer"><i class="dot ${a.severity.toLowerCase()}"></i><div><b>${esc(a.title)}</b><small>${esc(a.pack)}</small></div><span style="margin-left:auto">${tag(a.severity)}</span></li>`).join('')}</ul>`:'<p class="sub">No alerts. Fleet looks healthy ✅</p>';
  $$('#fa li').forEach(l=>l.onclick=()=>{pick(+l.dataset.id);scrollTo({top:$('#dt').offsetTop-70,behavior:'smooth'})});
  const sr=packs.filter(p=>!p.stats.empty).map((p,i)=>({n:p.name.split('·').pop().trim(),c:PAL[i%PAL.length],pts:[]}));
  Promise.all(packs.filter(p=>!p.stats.empty).map(p=>get('/api/packs/'+p.id))).then(ds=>{ds.forEach((d,i)=>sr[i].pts=d.analysis.points.map(q=>[q[0],q[1]*100]));
   if(sr.length)ch($('#cmp'),sr,{y0:Math.max(40,Math.floor(Math.min(...sr.flatMap(s=>s.pts.map(q=>q[1]))))-5),y1:101,ref:80,refl:'80% end of life',xl:'cycles',h:260})})};
 const none=m=>`<p class="sub">${m}</p>`;
 const body=()=>{const p=det.pack,a=det.analysis;
  $('#met').innerHTML=`<h2>${esc(p.name)}</h2><p class="sub" style="margin:0 0 12px">${esc(p.vehicle||'Unassigned')} · ${esc(p.chemistry)} · ${p.capacity_kwh} kWh · rated ${p.rated_cycles} cycles${p.installed?' · installed '+esc(p.installed):''}</p>
  ${a.empty?none('No readings yet. Log the first reading below to see health, forecast and the 3D cell map.'):`<div class="lv" style="margin-bottom:14px"><div><small>Grade</small><b style="color:${GR[a.grade]}">${a.grade}</b></div><div><small>Usable energy</small><b>${(p.capacity_kwh*a.soh).toFixed(1)} kWh</b></div><div><small>Model SOH</small><b>${(a.predicted*100).toFixed(1)}%</b></div></div>
  <h3 style="font:600 11px var(--f);letter-spacing:.1em;text-transform:uppercase;color:var(--mu);margin:0 0 4px">Recommended action</h3><p style="margin:0 0 10px"><b>${esc(a.action)}</b></p>
  <h3 style="font:600 11px var(--f);letter-spacing:.1em;text-transform:uppercase;color:var(--mu);margin:0 0 4px">Lifecycle</h3><p style="margin:0 0 12px">${esc(a.secondLife)}</p>`}
  <div class="bar-actions" style="margin:0"><button id="ed">✎ Edit</button><a class="btn" href="/api/packs/${p.id}/readings.csv">⬇ CSV</a><button id="dl" style="color:var(--er)">🗑 Delete</button></div>`;
  $('#ed').onclick=()=>packForm(p);$('#dl').onclick=async()=>{if(confirm('Delete '+p.name+' and all its readings?')){await send('/api/packs/'+p.id,'DELETE');sel=null;toast('Pack deleted');reload()}};
  if(a.empty){$('#kp').innerHTML='';['#c-soh','#c-ir','#c-t'].forEach(i=>$(i).innerHTML=none('No readings yet'));$('#al').innerHTML=none('No readings yet');$('#cinfo').textContent='';
   $('#rd').innerHTML='';$('#r_cycle').value=0;return}
  $('#kp').innerHTML=stat('State of health',(a.soh*100).toFixed(1)+'%',`fade ${a.fadePct}% from new`,'🔋')+stat('Cycles to 80%',a.cyclesTo80,a.cyclesTo80?`~${a.yearsTo80} yrs · ${a.eolDate||''}`:'already reached','⏳')+stat('Fade rate',a.ratePer100+'%','SOH lost per 100 cycles','📉')+stat('Resistance growth',a.irGrowth==null?'-':(a.irGrowth>0?'+':'')+a.irGrowth+'%','vs first reading','🧲')+stat('Usage',a.cyclesPerDay,'cycles per day','🔁');
  const pts=a.points.map(q=>[q[0],q[1]*100]),last=pts.at(-1)[0],fc=a.forecast.map(q=>[last+q[0],q[1]*100]);
  ch($('#c-soh'),[{n:'SOH % (history)',c:'#ffb020',pts},{n:'Forecast',c:'#38e1ff',pts:fc}],{y0:Math.max(40,Math.floor(Math.min(...pts.map(q=>q[1]),...fc.map(q=>q[1])))-3),y1:101,ref:80,refl:'80% end of life',xl:'cycles',h:260});
  const rd=det.readings;ch($('#c-ir'),[{n:'Resistance',c:'#a78bfa',pts:rd.map(r=>[r.cycle,r.ir])}],{xl:'cycles',h:200});ch($('#c-t'),[{n:'Temperature',c:'#ff5b4d',pts:rd.map(r=>[r.cycle,r.temperature])}],{ref:45,refl:'45 °C warning',y0:15,y1:60,xl:'cycles',h:200});
  $('#al').innerHTML=a.alerts.length?`<ul class="feed">${a.alerts.map(x=>`<li><i class="dot ${x.severity.toLowerCase()}"></i><div><b>${esc(x.title)}</b><small>${esc(x.detail)}</small></div><span style="margin-left:auto">${tag(x.severity)}</span></li>`).join('')}</ul>`:'<p class="sub">No active alerts. This pack looks healthy ✅</p>';
  $('#r_cycle').value=a.cycle+25;
  $('#rd').innerHTML=table(['Date','Cycle','Voltage','Temp','Resistance','SOH',''],[...rd].reverse().slice(0,8).map(r=>[esc(r.day),r.cycle,r.voltage,r.temperature+' °C',r.ir,(r.soh*100).toFixed(1)+'%'+(r.soh_measured==null?' <small style="color:var(--mu)">model</small>':''),`<button class="ghost" data-del="${r.id}" aria-label="Delete reading">✕</button>`]));
  $$('[data-del]').forEach(b=>b.onclick=async()=>{await send('/api/readings/'+b.dataset.del,'DELETE');toast('Reading deleted');reload()})};
 const cellInfo=()=>{$('#cinfo').innerHTML=cells&&!cells.error?`Cell spread <b>${cells.deltaMv} mV</b> · weakest <b>#${cells.weakest+1}</b> · hottest <b>#${cells.hottest+1}</b> · mean ${cells.vMean} V / ${cells.tMean} °C <span style="color:var(--mu)">(estimated from pack data; connect real BMS cell data for exact values)</span>`:''};
 const pick=async id=>{sel=id;[det,cells]=await Promise.all([get('/api/packs/'+id),get('/api/packs/'+id+'/cells')]);$$('#tiles .ft').forEach(t=>t.classList.toggle('sel',+t.dataset.id==id));body();paintCells();cellInfo();history.replaceState(null,'','?pack='+id)};
 const reload=async()=>{[packs,fl]=await Promise.all([get('/api/packs'),get('/api/battery/fleet')]);const i=await get('/api/db/info');$('#dbi').textContent=`SQLite: ${i.file} · ${i.kb} KB · ${i.readings} readings`;
  if(!packs.some(p=>p.id==sel))sel=packs[0]&&packs[0].id;head();if(sel)pick(sel);else{$('#dt').style.display='none'}};
 function packForm(p){const v=p||{name:'',vehicle:'',chemistry:'NMC',capacity_kwh:40,rated_cycles:1500,installed:today};
  drawer(`<h2>${p?'Edit pack':'Add battery pack'}</h2><div style="display:grid;gap:12px;margin-top:14px"><label class="f">Name<input id="f_n" maxlength="80" value="${esc(v.name)}"></label><label class="f">Vehicle / site<input id="f_v" maxlength="80" value="${esc(v.vehicle)}"></label>
  <label class="f">Chemistry<select id="f_c">${['NMC','LFP','NCA','LTO','OTHER'].map(c=>`<option ${c==v.chemistry?'selected':''}>${c}</option>`).join('')}</select></label>
  <label class="f">Capacity (kWh)<input id="f_k" type="number" step=".1" value="${v.capacity_kwh}"></label><label class="f">Rated cycle life<input id="f_r" type="number" value="${v.rated_cycles}"></label><label class="f">Installed on<input id="f_i" type="date" value="${esc(v.installed||'')}"></label>
  <button class="p" id="f_s">${p?'Save changes':'Create pack'}</button></div>`);
  $('#f_s').onclick=async()=>{const r=await send(p?'/api/packs/'+p.id:'/api/packs',p?'PUT':'POST',{name:$('#f_n').value,vehicle:$('#f_v').value,chemistry:$('#f_c').value,capacity_kwh:$('#f_k').value,rated_cycles:$('#f_r').value,installed:$('#f_i').value});
   if(!r.ok)return toast(r.error||'Could not save');closeDrawer();toast(p?'Pack updated':'Pack created');if(!p)sel=r.id;reload()}}
 $('#np').onclick=()=>packForm();
 $('#rst').onclick=async()=>{if(confirm('Replace all packs and readings with the demo data?')){await send('/api/battery/reset-demo','POST');sel=null;toast('Demo data restored');reload()}};
 $('#imp').onchange=async e=>{const fd=new FormData();fd.append('file',e.target.files[0]);const r=await get('/api/packs/import',{method:'POST',body:fd});toast(r.error||`Imported ${r.added} readings (${r.skipped} skipped)`);reload()};
 $('#r_add').onclick=async()=>{const g=i=>$(i).value;const r=await send('/api/packs/'+sel+'/readings','POST',{day:g('#r_day'),cycle:g('#r_cycle'),voltage:g('#r_v'),temperature:g('#r_t'),ir:g('#r_ir'),soh_measured:g('#r_s')});
  if(!r.ok)return toast(r.error||'Invalid reading');toast('Saved · SOH '+(r.soh*100).toFixed(1)+'%');$('#r_s').value='';reload()};
 $$('#vw button').forEach(b=>b.onclick=()=>{view=b.dataset.v;$$('#vw button').forEach(x=>x.classList.toggle('on',x==b));paintCells()});
 reload()};

/* ---------- labs ---------- */
function lab(cfg){
 root.innerHTML=`<div class="lab"><div class="card ctl"><h2>${cfg.h}</h2>${cfg.presets?`<div class="presets">${cfg.presets.map((p,i)=>`<button class="chipb" data-p="${i}">${p.n}</button>`).join('')}</div>`:''}${cfg.defs.map(d=>d.opts?`<label class="f">${d.l}<select id="c_${d.k}">${d.opts.map(o=>`<option value="${o[0]}" ${o[0]==d.v?'selected':''}>${o[1]}</option>`).join('')}</select></label>`:`<label class="f">${d.l}: <b id="o_${d.k}"></b><input type="range" id="c_${d.k}" min="${d.min}" max="${d.max}" step="${d.step}" value="${d.v}"></label>`).join('')}</div>
 <div id="res"><div class="grid" id="cards"></div><div class="card"><div class="bar-actions" style="margin:0 0 12px"><h2 style="margin:0">Live simulation</h2><span class="sp"></span><div class="seg" id="spd">${[.5,1,2,4].map(s=>`<button data-s="${s}" class="${s==1?'on':''}">${s==.5?'½':s}×</button>`).join('')}</div><button class="p" id="pl">▶ Play</button></div>
 <div class="sim"><div class="stage"><canvas id="c3"></canvas><span class="hint">drag to rotate</span></div><div id="live"></div></div><input type="range" class="scrub" id="sc" min="0" max="1" value="1"></div><div id="charts"></div></div></div>`;
 const fx=window.FX&&FX.ok?(cfg.wheel?FX.wheel($('#c3')):FX.pack($('#c3'),{mode:cfg.mode})):null;if(fx){FX.lab=true;FX.setOn(FX.on)}
 let stop=()=>{},D,H=[],spd=1;const q=()=>cfg.defs.map(d=>d.k+'='+$('#c_'+d.k).value).join('&'),idle=()=>{$('#pl').textContent='▶ Play'};
 const show=i=>{$('#live').innerHTML=cfg.live(D,i);fx&&cfg.fx(D,i,fx);$('#sc').value=i;H.forEach(h=>h.cur(D.pts[i][0]))};
 const draw=async()=>{cfg.defs.forEach(d=>{const o=$('#o_'+d.k);if(o)o.textContent=$('#c_'+d.k).value+(d.u||'')});stop();idle();D=await get(cfg.api+'?'+q());
  $('#cards').innerHTML=cfg.cards(D);$('#charts').innerHTML=cfg.charts(D).map((c,i)=>`<div class="card"><h2>${c.t}</h2><div id="ch${i}"></div></div>`).join('');
  H=cfg.charts(D).map((c,i)=>ch($('#ch'+i),c.s,c.o));$('#sc').max=D.pts.length-1;show(D.pts.length-1)};
 $('#pl').onclick=()=>{stop();$('#pl').textContent='⏸ Playing…';stop=play(D.pts.length,(cfg.ms||5000)/spd,show,()=>{$('#pl').textContent='▶ Replay'})};
 $('#sc').oninput=e=>{stop();idle();show(+e.target.value)};
 $$('#spd button').forEach(b=>b.onclick=()=>{spd=+b.dataset.s;$$('#spd button').forEach(x=>x.classList.toggle('on',x==b))});
 $$('.presets button').forEach(b=>b.onclick=()=>{const p=cfg.presets[+b.dataset.p];Object.entries(p.v).forEach(([k,v])=>$('#c_'+k).value=v);toast('Preset: '+p.n);draw()});
 const go=deb(draw,160);cfg.defs.forEach(d=>$('#c_'+d.k).oninput=go);draw()}
const kv=a=>`<div class="lv">${a.map(([l,v])=>`<div><small>${l}</small><b>${v}</b></div>`).join('')}</div>`;
P.charging=()=>lab({h:'Vehicle & charger',api:'/api/auto/charging',ms:5000,mode:'soc',
 presets:[{n:'Tata Nexon EV',v:{cap:40,pv:50,cons:150,pc:60}},{n:'MG ZS EV',v:{cap:50,pv:76,cons:160,pc:120}},{n:'BYD Atto 3',v:{cap:60,pv:88,cons:155,pc:120}},{n:'Premium 800V',v:{cap:100,pv:240,cons:170,pc:350}}],
 defs:[{k:'cap',l:'Battery capacity',min:20,max:120,step:1,v:60,u:' kWh'},{k:'s0',l:'Start SOC',min:0,max:90,step:1,v:10,u:'%'},{k:'s1',l:'Target SOC',min:20,max:100,step:1,v:90,u:'%'},
 {k:'pc',l:'Charger power',min:7,max:350,step:1,v:120,u:' kW'},{k:'pv',l:'Vehicle max accept',min:30,max:250,step:1,v:100,u:' kW'},{k:'cons',l:'Consumption',min:120,max:250,step:5,v:160,u:' Wh/km'},{k:'tariff',l:'Tariff',min:8,max:30,step:1,v:18,u:' ₹/kWh'}],
 cards:d=>stat('Charge time',d.minutes+' min',`80% at ${d.t80??'-'} min`,'⏱️')+stat('Energy to battery',d.battKwh+' kWh',`${d.grid} kWh from grid`,'🔋')+stat('Cost',inr(d.cost),'incl. 8% losses','💳')+stat('Range added',d.rangeKm+' km',`avg ${d.avgKw} kW`,'🛣️'),
 charts:d=>[{t:'State of charge (%)',s:[{n:'SOC',c:'#ffb020',pts:d.pts.map(p=>[p[0],p[1]])}],o:{y0:0,y1:100,xl:'minutes'}},{t:'Charging power (kW): constant power, then taper above 80%',s:[{n:'Power',c:'#38e1ff',pts:d.pts.map(p=>[p[0],p[2]])}],o:{y0:0,xl:'minutes'}}],
 fx:(d,i,fx)=>{const p=d.pts[i];fx.set({mode:'soc',level:p[1]/100,flow:p[2]/Math.max(1,d.peakKw)})},
 live:(d,i)=>{const p=d.pts[i],km=Math.round((p[1]-d.params.s0)/100*d.params.cap*1000/d.params.cons);return `<div class="live"><div class="bat"><i style="width:${p[1]}%"></i><b>${p[1].toFixed(0)}%</b></div><div><div class="speedo">${p[1].toFixed(0)}<small> % SOC</small></div>${kv([['Power',p[2]+' kW'],['Elapsed',p[0]+' min'],['Range added','+'+km+' km']])}</div></div>`}});
P.thermal=()=>lab({h:'Thermal setup',api:'/api/auto/thermal',ms:6000,mode:'heat',
 presets:[{n:'Passive 200 A',v:{i:200,cool:0,derate:1,r:25}},{n:'Fan-cooled 250 A',v:{i:250,cool:1,derate:1,r:25}},{n:'Liquid 350 A',v:{i:350,cool:2,derate:1,r:20}},{n:'No protection',v:{i:300,cool:0,derate:0,r:30}}],
 defs:[{k:'i',l:'Current',min:50,max:400,step:10,v:200,u:' A'},{k:'r',l:'Contact + cable resistance',min:5,max:60,step:1,v:25,u:' mΩ'},{k:'amb',l:'Ambient',min:-10,max:50,step:1,v:30,u:' °C'},
 {k:'cool',l:'Cooling',v:1,opts:[[0,'Passive (natural convection)'],[1,'Forced air fan'],[2,'Liquid cooled']]},{k:'derate',l:'Thermal derating',v:1,opts:[[1,'On (cut current 50% at 60 °C)'],[0,'Off (no protection)']]},{k:'dur',l:'Duration',min:10,max:120,step:5,v:45,u:' min'}],
 cards:d=>stat('Peak temperature',d.peak+' °C',d.cooling+' cooling','🌡️')+stat('Heat generated',d.heatW+' W','I²R at full current','🔥')+stat('Reaches 60 °C',d.tLimit==null?'Never':d.tLimit+' min',`${d.events} derating events`,'⚠️')+stat('Safety trip (85 °C)',d.tTrip==null?'No trip':d.tTrip+' min',`steady state ${d.steady} °C`,'🛑'),
 charts:d=>[{t:'Temperature (°C)',s:[{n:'Temperature',c:'#ff5b4d',pts:d.pts.map(p=>[p[0],p[1]])}],o:{ref:60,refl:'60 °C derating limit',y0:Math.min(d.params.amb,20)-5,y1:Math.max(90,d.peak+5),xl:'minutes'}},{t:'Delivered current (A)',s:[{n:'Current',c:'#a78bfa',pts:d.pts.map(p=>[p[0],p[2]])}],o:{y0:0,xl:'minutes'}}],
 fx:(d,i,fx)=>{const p=d.pts[i];fx.set({mode:'heat',heat:(p[1]-20)/70,trip:p[2]==0})},
 live:(d,i)=>{const p=d.pts[i],t=p[1],col=t<45?'var(--ok)':t<60?'var(--wa)':'var(--er)',st=p[2]==0?['TRIPPED','h']:p[2]<d.params.i?['DERATING','w']:['NORMAL',''];
  return `<div class="live"><div class="therm"><i style="height:${Math.max(4,Math.min(100,(t+10)/110*100))}%;background:${col}"></i></div><div><div class="speedo">${t.toFixed(1)}<small> °C</small></div><span class="badge ${st[1]}">${st[0]}</span>${kv([['Current',p[2]+' A'],['Elapsed',p[0]+' min']])}</div></div>`}});
P.drive=()=>lab({h:'Vehicle & route',api:'/api/auto/drive',ms:6000,wheel:true,
 presets:[{n:'City hatchback',v:{mass:1100,cd:.3,batt:30,cycle:'city'}},{n:'Family SUV',v:{mass:1800,cd:.33,batt:60,cycle:'mixed'}},{n:'Aero sedan',v:{mass:1700,cd:.22,batt:75,cycle:'highway'}},{n:'Heavy e-van',v:{mass:3000,cd:.4,batt:100,cycle:'city'}}],
 defs:[{k:'cycle',l:'Drive cycle',v:'city',opts:[['city','Urban stop-go'],['highway','Highway'],['mixed','Mixed']]},{k:'mass',l:'Vehicle mass',min:900,max:3500,step:50,v:1800,u:' kg'},{k:'cd',l:'Drag coefficient Cd',min:.2,max:.5,step:.01,v:.28},
 {k:'crr',l:'Rolling resistance Crr',min:.006,max:.016,step:.001,v:.01},{k:'batt',l:'Battery capacity',min:30,max:120,step:1,v:60,u:' kWh'},{k:'regen',l:'Regen efficiency',min:0,max:95,step:5,v:60,u:'%'},{k:'aux',l:'Auxiliary load (HVAC etc.)',min:0,max:4,step:.1,v:.8,u:' kW'}],
 cards:d=>stat('Consumption',d.whKm+' Wh/km',`${d.whKmNoRegen} without regen`,'⚡')+stat('Real-world range',d.rangeKm+' km',`${d.rangeNoRegenKm} km without regen`,'🛣️')+stat('Regen recovered',d.regenKwh+' kWh',`${d.regenPct}% of traction energy`,'♻️')+stat('Trip',d.km+' km',`${d.minutes} min · avg ${d.avgKmh} km/h`,'🕒'),
 charts:d=>[{t:'Speed (km/h)',s:[{n:'Speed',c:'#38e1ff',pts:d.pts.map(p=>[p[0],p[1]])}],o:{y0:0,xl:'seconds'}},{t:'Battery power (kW): negative means regenerative braking',s:[{n:'Battery power',c:'#ffb020',pts:d.pts.map(p=>[p[0],p[2]])}],o:{y0:Math.min(-20,...d.pts.map(p=>p[2])),zero:1,xl:'seconds'}}],
 fx:(d,i,fx)=>{const p=d.pts[i];fx.set({kmh:p[1],kw:p[2]})},
 live:(d,i)=>{const p=d.pts[i],k=Math.max(-1,Math.min(1,p[2]/80)),w=Math.abs(k)*50;return `<div class="live"><div class="speedo">${Math.round(p[1])}<small> km/h</small></div><div>${kv([['Battery power',p[2]+' kW'],['Time',p[0]+' s']])}<div class="flowbar"><i style="${k>=0?`left:50%;width:${w}%;background:var(--er)`:`right:50%;width:${w}%;background:var(--ok)`};border-radius:7px"></i></div><small style="color:var(--mu)">${p[2]<0?'Regenerating, energy flows back into the battery':p[2]>0?'Drawing from the battery':'Coasting'}</small></div></div>`}});

/* ---------- shell: theme, accent, 3D, tilt, palette, shortcuts ---------- */
const setTheme=t=>{document.documentElement.dataset.theme=t;try{localStorage.setItem('fc.theme',t)}catch(e){}const f=$('#twin');f&&f.contentWindow&&f.contentWindow.postMessage({theme:t},location.origin);window.FX&&FX.refresh()};
const toggleTheme=()=>setTheme(document.documentElement.dataset.theme=='dark'?'light':'dark');
const setAccent=a=>{document.documentElement.dataset.accent=a;try{localStorage.setItem('fc.accent',a)}catch(e){}$$('#acc button').forEach(b=>b.classList.toggle('on',b.dataset.ac==a));window.FX&&FX.refresh()};
const setFx=v=>{window.FX&&FX.setOn(v);toast(v?'3D effects on':'3D effects off')};
$('#menu').onclick=()=>$('#side').classList.toggle('open');
$('#theme').onclick=toggleTheme;$('#fx').onclick=()=>setFx(!FX.on);$$('#acc button').forEach(b=>b.onclick=()=>setAccent(b.dataset.ac));
setAccent(document.documentElement.dataset.accent||'amber');
const tw=$('#twin');if(tw)tw.onload=()=>tw.contentWindow.postMessage({theme:document.documentElement.dataset.theme},location.origin);
// 3D card tilt + glare
let tf=0;document.addEventListener('pointermove',e=>{if(RM||(window.FX&&!FX.on)||e.pointerType==='touch')return;const c=e.target.closest&&e.target.closest('.tl,.grid>.card.stat');if(!c)return;
 cancelAnimationFrame(tf);tf=requestAnimationFrame(()=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;c.classList.remove('out');
  c.style.setProperty('--ry',((x-.5)*12).toFixed(2)+'deg');c.style.setProperty('--rx',((.5-y)*10).toFixed(2)+'deg');c.style.setProperty('--mx',x*100+'%');c.style.setProperty('--my',y*100+'%');c.style.setProperty('--gl',1)})},{passive:true});
document.addEventListener('pointerout',e=>{const c=e.target.closest&&e.target.closest('.tl,.grid>.card.stat');if(c&&!c.contains(e.relatedTarget)){c.classList.add('out');['--rx','--ry','--gl'].forEach(v=>c.style.removeProperty(v))}});
// command palette
const pal=document.createElement('div');pal.id='pal';pal.innerHTML='<input placeholder="Type a page or action…" aria-label="Command palette"><ul></ul>';const pov=document.createElement('div');pov.className='ov';pov.style.zIndex=40;document.body.append(pov,pal);
const ACT=[...(window.PAGES||[]).map(p=>({n:p[2],d:p[3],ic:p[4],go:()=>location.href=p[1]})),
 {n:'Toggle light / dark theme',ic:'🌓',d:'T',go:toggleTheme},{n:'Toggle 3D effects',ic:'🧊',d:'D',go:()=>setFx(!FX.on)},
 ...['amber','cyan','violet','green'].map(a=>({n:'Accent: '+a,ic:'🎨',d:'theme colour',go:()=>setAccent(a)})),
 {n:'Export faults as CSV',ic:'⬇️',d:'download',go:()=>location.href='/api/faults.csv'},{n:'Print report',ic:'🖨️',d:'Ctrl P',go:()=>print()}];
let pi=0,pl=ACT;const pin=pal.querySelector('input'),pul=pal.querySelector('ul');
const prender=()=>{pul.innerHTML=pl.map((a,i)=>`<li class="${i==pi?'on':''}" data-i="${i}"><span>${a.ic}</span>${esc(a.n)}<small>${esc(a.d)}</small></li>`).join('')||'<li>No match</li>';const on=pul.querySelector('.on');on&&on.scrollIntoView({block:'nearest'})};
const popen=()=>{pin.value='';pl=ACT;pi=0;prender();pal.classList.add('on');pov.classList.add('on');pin.focus()},pclose=()=>{pal.classList.remove('on');pov.classList.remove('on')};
const prun=i=>{const a=pl[i];if(a){pclose();a.go()}};
pin.oninput=()=>{const q=pin.value.toLowerCase();pl=ACT.filter(a=>(a.n+' '+a.d).toLowerCase().includes(q));pi=0;prender()};
pul.onclick=e=>{const li=e.target.closest('li[data-i]');li&&prun(+li.dataset.i)};pov.onclick=pclose;$('#pk').onclick=popen;
document.addEventListener('keydown',e=>{const typing=/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()=='k'){e.preventDefault();pal.classList.contains('on')?pclose():popen();return}
 if(pal.classList.contains('on')){if(e.key=='Escape')pclose();else if(e.key=='ArrowDown'){e.preventDefault();pi=Math.min(pl.length-1,pi+1);prender()}else if(e.key=='ArrowUp'){e.preventDefault();pi=Math.max(0,pi-1);prender()}else if(e.key=='Enter')prun(pi);return}
 if(e.key=='Escape')closeDrawer();
 if(typing||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key=='t')toggleTheme();else if(e.key=='d')setFx(!FX.on);else if(e.key=='/'){e.preventDefault();popen()}});

(P[page]||(()=>{}))();
if(window.FX&&FX.ok){FX.bg($('#bg'));FX.start()}else document.body.classList.add('no3d');
