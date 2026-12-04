/*
 * Air Presenter - hands-free slide presenter using webcam hand tracking.
 * Hand tracking: MediaPipe Hand Landmarker (tasks-vision). Everything runs in the browser.
 */
(function(){
const $ = id => document.getElementById(id);
const cv = $('stage'), ctx = cv.getContext('2d');
const pvc = $('pvc'), pvx = pvc.getContext('2d');
const vid = $('vid'), bar = $('bar'), poseEl = $('pose'), infoEl = $('info'), camSel = $('camSel');
let W, H, DPR;
function resize(){ DPR=Math.min(devicePixelRatio||1,2); W=innerWidth; H=innerHeight; cv.width=W*DPR; cv.height=H*DPR; ctx.setTransform(DPR,0,0,DPR,0,0); }
addEventListener('resize', resize); resize();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

/* ---------------- slides ---------------- */
function demo(title, lines, hue){
  const c=document.createElement('canvas'); c.width=1280; c.height=720; const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,1280,720); g.addColorStop(0,`hsl(${hue},55%,16%)`); g.addColorStop(1,`hsl(${hue+50},60%,28%)`);
  x.fillStyle=g; x.fillRect(0,0,1280,720);
  x.fillStyle='#fff'; x.font='bold 72px system-ui,Arial'; x.fillText(title,80,170);
  x.font='36px system-ui,Arial'; x.fillStyle='rgba(255,255,255,.88)';
  lines.forEach((l,i)=>x.fillText(l,80,280+i*62));
  return c;
}
let slides=[
  demo('Air Presenter',['Control your slides with your hands.','No clicker. No mouse. Just your webcam.','','Point at the RIGHT edge of the screen to start →'],230),
  demo('Gestures',['☝  Point  →  laser pointer (or spotlight)','☝  Hold on a toolbar button  →  pick tool / colour','☝  Hold at screen edge, or ✋ swipe  →  next / previous','🤏  Pinch  →  draw, highlight or erase','✊  Hold a fist 1 sec  →  clear drawing'],280),
  demo('Try drawing',['Pinch your thumb and index finger together,','then move your hand to write on this slide.','','Release to lift the pen. Pick colours on the toolbar below.'],160),
  demo('Use your own slides',['In PowerPoint: File → Export → Change File Type → PNG','(choose "All Slides"), then click "Load slides" above','and select all the exported images.'],20)
];
let strokes=slides.map(()=>[]), idx=0;
const inkColors=['#ff4d6d','#ffd23f','#3ddcff','#7dff9a','#ffffff'];
let tool='pen', colorI=0, sizeMul=1, spot=false, trail=[], tStart=performance.now();
let tbItems=[], tbRect={x:0,y:0,w:0,h:0}, hoverId=null, hoverT0=0, hoverProg=0, hoverDone=false;
$('saveBtn').onclick=()=>saveSlide();
$('undoBtn').onclick=undo; $('clrBtn').onclick=clearInk;
$('fsBtn').onclick=()=>{ document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen(); };
function undo(){ strokes[idx].pop(); }
function clearInk(){ strokes[idx]=[]; toast('Drawing cleared'); }
$('files').onchange=async e=>{
  const fl=[...e.target.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  if(!fl.length) return;
  const imgs=await Promise.all(fl.map(f=>new Promise(r=>{ const i=new Image(); i.onload=()=>r(i); i.src=URL.createObjectURL(f); })));
  slides=imgs; strokes=slides.map(()=>[]); idx=0; toast(slides.length+' slides loaded');
};
function go(d){ const n=clamp(idx+d,0,slides.length-1); if(n!==idx){ idx=n; toast(d>0?'Next slide ▶':'◀ Previous slide'); } else toast(d>0?'Last slide':'First slide'); }
addEventListener('keydown',e=>{
  if(['ArrowRight','PageDown',' '].includes(e.key)) go(1);
  else if(['ArrowLeft','PageUp'].includes(e.key)) go(-1);
  else if(e.key==='f'||e.key==='F') $('fsBtn').click();
  else if(e.key==='c'||e.key==='C') clearInk();
  else if(e.key==='z'||e.key==='Z') undo();
  else if(e.key==='p'||e.key==='P') trigger('t:pen');
  else if(e.key==='h'||e.key==='H') trigger('t:hl');
  else if(e.key==='e'||e.key==='E') trigger('t:eraser');
  else if(e.key==='s'||e.key==='S') trigger('t:spot');
  else if(e.key>='1'&&e.key<='5') trigger('c:'+(+e.key-1));
});
let toastText='', toastUntil=0;
function toast(t){ toastText=t; toastUntil=performance.now()+1400; }
let lastAct=performance.now();
addEventListener('mousemove',()=>{ lastAct=performance.now(); bar.classList.remove('hide'); });

/* ---------------- camera ---------------- */
const BAD=/phone|iphone|android|camo|droidcam|iriun|epoccam|link to|virtual|obs|ivcam|continuity|nvidia broadcast/i;
const GOOD=/integrated|built-?in|internal|facetime|laptop|hd webcam|uvc|webcam|front/i;
let stream=null, devs=[], camIdx=0, blackCount=0, camTried=0, switching=false, camMsg='';
async function openStream(deviceId){
  if(stream) stream.getTracks().forEach(t=>t.stop());
  const base={width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}};
  const v=deviceId?{...base,deviceId:{exact:deviceId}}:{...base,facingMode:'user'};
  stream=await navigator.mediaDevices.getUserMedia({video:v});
  vid.srcObject=stream; await vid.play(); blackCount=0;
}
async function listCams(keepIdx){
  devs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
  const tr=stream&&stream.getVideoTracks()[0];
  const curId=(tr&&tr.getSettings().deviceId)||'';
  camSel.innerHTML='';
  devs.forEach((d,i)=>{ const o=document.createElement('option'); o.value=d.deviceId;
    o.textContent=d.label||((d.deviceId===curId&&tr&&tr.label)||('Camera '+(i+1))); camSel.appendChild(o); });
  if(!keepIdx){ const f=devs.findIndex(d=>d.deviceId===curId); camIdx=f>=0?f:0; }
  camSel.selectedIndex=camIdx;
}
async function setupCamera(){
  await openStream(); await listCams();
  let saved=null; try{ saved=localStorage.getItem('airCam'); }catch(e){}
  const pick=devs.findIndex(d=>d.deviceId&&d.deviceId===saved);
  let g=pick>=0?pick:devs.findIndex(d=>GOOD.test(d.label)&&!BAD.test(d.label));
  if(g<0) g=devs.findIndex(d=>d.label&&!BAD.test(d.label));
  if(g>=0&&g!==camIdx) await useCam(g);
}
async function useCam(i){
  if(switching||!devs.length) return; switching=true;
  try{
    camIdx=((i%devs.length)+devs.length)%devs.length;
    await openStream(devs[camIdx].deviceId);
    await listCams(true);
    try{ localStorage.setItem('airCam',devs[camIdx].deviceId); }catch(e){}
  }catch(e){ toast('Could not open that camera'); }
  switching=false;
}
camSel.onchange=()=>{ camTried=0; useCam(camSel.selectedIndex); };
$('camBtn').onclick=()=>{ camTried=0; useCam(camIdx+1); toast('Trying next camera…'); };
addEventListener('pagehide',()=>{ if(stream) stream.getTracks().forEach(t=>t.stop()); });

// detects a black / dead camera feed and automatically tries the next camera
const probe=document.createElement('canvas'); probe.width=16; probe.height=12;
const prx=probe.getContext('2d',{willReadFrequently:true}); let lastProbe=0;
function probeCam(now){
  if(now-lastProbe<500||vid.readyState<2||switching) return; lastProbe=now;
  prx.drawImage(vid,0,0,16,12);
  const d=prx.getImageData(0,0,16,12).data; let mx=0;
  for(let i=0;i<d.length;i+=4) mx=Math.max(mx,d[i],d[i+1],d[i+2]);
  if(mx<12) blackCount++; else { blackCount=0; camMsg=''; camTried=0; }
  if(blackCount>=6){
    if(devs.length>1&&camTried<devs.length){ camTried++; blackCount=0; camMsg='Camera feed is black — trying next camera…'; useCam(camIdx+1); }
    else camMsg='Camera feed is BLACK: close other tabs/apps using the camera, check the privacy shutter, or pick another camera';
  }
}

/* ---------------- model ---------------- */
let landmarker=null;
async function initModel(){
  const {HandLandmarker,FilesetResolver}=await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14");
  const fs=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  const opts=d=>({baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:d},
    runningMode:"VIDEO",numHands:1,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.6});
  try{ landmarker=await HandLandmarker.createFromOptions(fs,opts("GPU")); }
  catch(e){ landmarker=await HandLandmarker.createFromOptions(fs,opts("CPU")); }
}

/* ---------------- gesture logic ---------------- */
const CONN=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
const POSE_TXT={point:'☝ Pointing (laser)',pinch:'🤏 Pinching (drawing)',open:'✋ Open palm (swipe to change slide)',fist:'✊ Fist (hold to clear)',none:'Hand seen — no gesture'};
let lm=null, lostFrames=99, pinching=false, pose='none', candPose='none', candN=0;
let sm=null, ptr={x:W/2,y:H/2};
let zoneKey=null, zoneT0=0, zoneDone=false, zoneProg=0;
let fistT0=0, fistProg=0, fistDone=false;
let hist=[], lastSwipe=0, cur=null;

function fitRect(s){
  const sw=s.width||s.naturalWidth, sh=s.height||s.naturalHeight;
  const sc=Math.min(W/sw,H/sh)*0.96; const w=sw*sc, h=sh*sc;
  return {x:(W-w)/2,y:(H-h)/2,w,h};
}

function handle(res){
  const now=performance.now();
  lm=res.landmarks&&res.landmarks[0]||null;
  if(!lm){
    lostFrames++;
    if(lostFrames>8){ endStroke(); pose='none'; candPose='none'; zoneKey=null; zoneProg=0; fistT0=0; fistProg=0; hist=[]; sm=null; }
    return;
  }
  lostFrames=0;
  const size=dist(lm[0],lm[9])||.1;
  const ext=(t,p)=>dist(lm[t],lm[0])>dist(lm[p],lm[0])*1.08;
  const e=[ext(8,6),ext(12,10),ext(16,14),ext(20,18)];
  const pd=dist(lm[4],lm[8])/size;
  pinching = pinching ? pd<.42 : pd<.27;
  let raw='none';
  if(pinching) raw='pinch';
  else if(e[0]&&!e[1]&&!e[2]&&!e[3]) raw='point';
  else if(e.every(Boolean)) raw='open';
  else if(!e.some(Boolean)) raw='fist';
  if(raw===candPose) candN++; else { candPose=raw; candN=1; }
  if(candN>=3 && pose!==candPose){ if(pose==='pinch') endStroke(); pose=candPose; zoneKey=null; zoneProg=0; fistT0=0; fistProg=0; fistDone=false; if(pose!=='open') hist=[]; }

  // pointer position (mirrored, with comfort margins so you can reach the edges)
  const p = pinching ? {x:(lm[4].x+lm[8].x)/2,y:(lm[4].y+lm[8].y)/2} : lm[8];
  const tx=clamp(((1-p.x)-.12)/.76,0,1)*W, ty=clamp((p.y-.08)/.62,0,1)*H;
  if(!sm) sm={x:tx,y:ty};
  const d=Math.hypot(tx-sm.x,ty-sm.y), a=clamp(d/150,.15,.8);
  sm.x+=(tx-sm.x)*a; sm.y+=(ty-sm.y)*a; ptr={x:sm.x,y:sm.y};

  if(pose==='point'){
    const z=ptr.x<W*.1?'prev':ptr.x>W*.9?'next':null;
    if(z){
      if(z!==zoneKey){ zoneKey=z; zoneT0=now; zoneDone=false; }
      zoneProg=clamp((now-zoneT0)/800,0,1);
      if(zoneProg>=1&&!zoneDone){ zoneDone=true; go(z==='next'?1:-1); }
    } else { zoneKey=null; zoneProg=0; }
    const hit=tbItems.find(it=>ptr.x>=it.x&&ptr.x<=it.x+it.w&&ptr.y>=it.y&&ptr.y<=it.y+it.w);
    if(hit){
      if(hit.id!==hoverId){ hoverId=hit.id; hoverT0=now; hoverDone=false; }
      hoverProg=clamp((now-hoverT0)/700,0,1);
      if(hoverProg>=1&&!hoverDone){ hoverDone=true; trigger(hit.id); }
    } else { hoverId=null; hoverProg=0; }
  } else { hoverId=null; hoverProg=0; }
  if(pose==='pinch'){
    const r=fitRect(slides[idx]);
    const nx=(ptr.x-r.x)/r.w, ny=(ptr.y-r.y)/r.h;
    const inTB=ptr.x>=tbRect.x&&ptr.x<=tbRect.x+tbRect.w&&ptr.y>=tbRect.y&&ptr.y<=tbRect.y+tbRect.h;
    if(inTB){ endStroke(); }
    else if(tool==='eraser'){
      strokes[idx]=strokes[idx].filter(st=>!st.pts.some(q=>Math.hypot((q.x-nx)*r.w,(q.y-ny)*r.h)<26));
    } else {
      if(!cur){ cur={t:tool,c:inkColors[colorI],w:(tool==='hl'?24:5)*sizeMul,pts:[]}; strokes[idx].push(cur); }
      const L=cur.pts[cur.pts.length-1];
      if(!L||Math.hypot((nx-L.x)*r.w,(ny-L.y)*r.h)>2) cur.pts.push({x:nx,y:ny});
    }
  } else endStroke();
  if(pose==='fist'){
    if(!fistT0) fistT0=now;
    fistProg=clamp((now-fistT0)/1000,0,1);
    if(fistProg>=1&&!fistDone){ fistDone=true; clearInk(); }
  } else { fistT0=0; fistProg=0; }
  if(pose==='open'){
    hist.push({t:now,x:1-lm[9].x});
    while(hist.length&&now-hist[0].t>400) hist.shift();
    if(now-lastSwipe>1000&&hist.length>3){
      const dx=hist[hist.length-1].x-hist[0].x;
      if(Math.abs(dx)>.28){ go(dx<0?1:-1); lastSwipe=now; hist=[]; }
    }
  }
}
function endStroke(){ cur=null; }

/* ---------------- ink, toolbar, save ---------------- */
function drawInk(c,x0,y0,w,h,list){
  const sc=w/1280; c.lineCap='round'; c.lineJoin='round';
  list.forEach(st=>{
    c.save(); c.strokeStyle=st.c; c.lineWidth=st.w*sc;
    if(st.t==='hl') c.globalAlpha=.38; else { c.shadowColor=st.c; c.shadowBlur=6; }
    c.beginPath();
    st.pts.forEach((q,i)=>{ const x=x0+q.x*w,y=y0+q.y*h; i?c.lineTo(x,y):c.moveTo(x,y); });
    if(st.pts.length===1) c.lineTo(x0+st.pts[0].x*w+.1,y0+st.pts[0].y*h);
    c.stroke(); c.restore();
  });
}
function saveSlide(){
  const sl=slides[idx], sw=sl.width||sl.naturalWidth, sh=sl.height||sl.naturalHeight;
  const c=document.createElement('canvas'); c.width=sw; c.height=sh; const x=c.getContext('2d');
  x.drawImage(sl,0,0,sw,sh); drawInk(x,0,0,sw,sh,strokes[idx]);
  const a=document.createElement('a'); a.href=c.toDataURL('image/png'); a.download='slide-'+(idx+1)+'-annotated.png'; a.click();
  toast('Saved slide '+(idx+1)+' with your drawing');
}
function trigger(id){
  const [k,v]=id.split(':');
  if(k==='t'){
    if(v==='spot'){ spot=!spot; toast(spot?'Spotlight ON':'Spotlight off'); }
    else { tool=v; toast({pen:'Pen',hl:'Highlighter',eraser:'Eraser'}[v]); }
  } else if(k==='c'){ colorI=+v; if(tool==='eraser') tool='pen'; toast('Colour changed'); }
  else if(k==='s'){ sizeMul=+v; toast(sizeMul>1?'Thick':'Thin'); }
  else if(id==='a:undo') undo();
  else if(id==='a:clear') clearInk();
  else if(id==='a:save') saveSlide();
}
function isActive(id){
  if(id==='t:spot') return spot;
  if(id[0]==='t') return id==='t:'+tool;
  if(id[0]==='c') return id==='c:'+colorI;
  if(id[0]==='s') return id==='s:'+sizeMul;
  return false;
}
function layoutToolbar(){
  const items=[{id:'t:pen',ic:'✏️'},{id:'t:hl',ic:'🖍️'},{id:'t:eraser',ic:'🧽'},{id:'t:spot',ic:'🔦'},
    ...inkColors.map((c,i)=>({id:'c:'+i,col:c})),
    {id:'s:1',ic:'•'},{id:'s:2',ic:'●'},{id:'a:undo',ic:'↩'},{id:'a:clear',ic:'🗑️'},{id:'a:save',ic:'💾'}];
  const n=items.length, b=clamp((W-600)/n-6,30,50), gap=6, tw=n*(b+gap)+gap, x0=(W-tw)/2+gap, y=H-b-44;
  items.forEach((it,i)=>{ it.x=x0+i*(b+gap); it.y=y; it.w=b; });
  tbItems=items; tbRect={x:(W-tw)/2,y:y-gap,w:tw,h:b+2*gap};
}
function drawToolbar(){
  ctx.fillStyle='rgba(14,17,38,.85)'; ctx.beginPath(); ctx.roundRect(tbRect.x,tbRect.y,tbRect.w,tbRect.h,16); ctx.fill();
  tbItems.forEach(it=>{
    const act=isActive(it.id), hov=hoverId===it.id;
    ctx.fillStyle=act?'rgba(125,255,154,.22)':hov?'rgba(255,255,255,.18)':'rgba(255,255,255,.06)';
    ctx.beginPath(); ctx.roundRect(it.x,it.y,it.w,it.w,10); ctx.fill();
    if(act){ ctx.strokeStyle='#7dff9a'; ctx.lineWidth=2; ctx.stroke(); }
    const cx=it.x+it.w/2, cy=it.y+it.w/2;
    if(it.col){ ctx.fillStyle=it.col; ctx.beginPath(); ctx.arc(cx,cy,it.w*.28,0,6.283); ctx.fill(); }
    else { ctx.fillStyle='#fff'; ctx.font=Math.round(it.w*.46)+'px system-ui,"Segoe UI Emoji"'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(it.ic,cx,cy+1); ctx.textBaseline='alphabetic'; }
  });
}

/* ---------------- render ---------------- */
function render(){
  const now=performance.now();
  ctx.fillStyle='#0b0d17'; ctx.fillRect(0,0,W,H);
  const s=slides[idx], r=fitRect(s);
  ctx.shadowColor='rgba(0,0,0,.6)'; ctx.shadowBlur=30; ctx.drawImage(s,r.x,r.y,r.w,r.h); ctx.shadowBlur=0;
  drawInk(ctx,r.x,r.y,r.w,r.h,strokes[idx]);
  if(spot&&lm&&lostFrames<=8&&pose==='point'){
    const g=ctx.createRadialGradient(ptr.x,ptr.y,90,ptr.x,ptr.y,170);
    g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,'rgba(0,0,0,.78)'); ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  }
  // edge zones
  [['prev',0],['next',W*.9]].forEach(([k,x])=>{
    const active=zoneKey===k, g=ctx.createLinearGradient(k==='prev'?x:x+W*.1,0,k==='prev'?x+W*.1:x,0);
    g.addColorStop(0,active?'rgba(125,255,154,.35)':'rgba(255,255,255,.07)'); g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g; ctx.fillRect(x,0,W*.1,H);
    ctx.fillStyle='rgba(255,255,255,.55)'; ctx.font='bold 34px system-ui'; ctx.textAlign='center';
    ctx.fillText(k==='prev'?'◀':'▶', x+W*.05, H/2+12);
    if(active){ ctx.strokeStyle='#7dff9a'; ctx.lineWidth=6; ctx.beginPath(); ctx.arc(x+W*.05,H/2,34,-Math.PI/2,-Math.PI/2+zoneProg*6.283); ctx.stroke(); }
  });
  // counter
  ctx.fillStyle='rgba(255,255,255,.7)'; ctx.font='14px system-ui'; ctx.textAlign='center';
  ctx.fillText((idx+1)+' / '+slides.length, W/2, H-14);
  layoutToolbar(); drawToolbar();
  ctx.fillStyle='rgba(125,255,154,.8)'; ctx.fillRect(0,H-3,W*(idx+1)/slides.length,3);
  const sec=Math.floor((now-tStart)/1000);
  ctx.fillStyle='rgba(255,255,255,.7)'; ctx.font='14px system-ui'; ctx.textAlign='left';
  ctx.fillText('⏱ '+String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0'),16,H-14);
  const seen=lm&&lostFrames<=8;
  if(seen&&pose==='point'&&hoverId){
    const it=tbItems.find(q=>q.id===hoverId);
    if(it){ ctx.strokeStyle='#7dff9a'; ctx.lineWidth=4; ctx.beginPath(); ctx.arc(it.x+it.w/2,it.y+it.w/2,it.w/2+5,-Math.PI/2,-Math.PI/2+hoverProg*6.283); ctx.stroke(); }
  }
  if(seen&&pose==='point'){ trail.push({x:ptr.x,y:ptr.y,t:now}); } else trail=[];
  trail=trail.filter(q=>now-q.t<300);
  if(seen){
    const col=inkColors[colorI];
    if(pose==='point'){
      if(!spot){
        for(let i=1;i<trail.length;i++){
          ctx.strokeStyle='rgba(255,59,92,'+(1-(now-trail[i].t)/300)*.7+')'; ctx.lineWidth=7;
          ctx.beginPath(); ctx.moveTo(trail[i-1].x,trail[i-1].y); ctx.lineTo(trail[i].x,trail[i].y); ctx.stroke();
        }
      }
      ctx.shadowColor='#ff2d55'; ctx.shadowBlur=26; ctx.fillStyle='#ff3b5c';
      ctx.beginPath(); ctx.arc(ptr.x,ptr.y,spot?6:11+Math.sin(now/120)*1.5,0,6.283); ctx.fill();
    } else if(pose==='pinch'){
      if(tool==='eraser'){ ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(ptr.x,ptr.y,26,0,6.283); ctx.stroke(); }
      else if(tool==='hl'){ ctx.globalAlpha=.45; ctx.fillStyle=col; ctx.beginPath(); ctx.arc(ptr.x,ptr.y,12*sizeMul,0,6.283); ctx.fill(); ctx.globalAlpha=1; }
      else { ctx.shadowColor=col; ctx.shadowBlur=18; ctx.fillStyle=col; ctx.beginPath(); ctx.arc(ptr.x,ptr.y,4+2*sizeMul,0,6.283); ctx.fill(); }
    } else {
      ctx.strokeStyle='rgba(255,255,255,.6)'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(ptr.x,ptr.y,14,0,6.283); ctx.stroke();
    }
    ctx.shadowBlur=0;
    if(fistProg>0){ ctx.strokeStyle='#ffd23f'; ctx.lineWidth=6; ctx.beginPath(); ctx.arc(W/2,H/2,40,-Math.PI/2,-Math.PI/2+fistProg*6.283); ctx.stroke(); }
  }
  // toast
  if(now<toastUntil){
    ctx.font='bold 22px system-ui'; const w=ctx.measureText(toastText).width+40;
    ctx.fillStyle='rgba(20,24,50,.88)'; ctx.fillRect(W/2-w/2,60,w,44);
    ctx.fillStyle='#fff'; ctx.textAlign='center'; ctx.fillText(toastText,W/2,90);
  }
  // preview
  pvx.save(); pvx.scale(-1,1);
  if(vid.readyState>=2) pvx.drawImage(vid,-260,0,260,195); pvx.restore();
  if(lm&&lostFrames<=8){
    pvx.strokeStyle='#7dff9a'; pvx.lineWidth=2; pvx.beginPath();
    CONN.forEach(([a,b])=>{ pvx.moveTo((1-lm[a].x)*260,lm[a].y*195); pvx.lineTo((1-lm[b].x)*260,lm[b].y*195); }); pvx.stroke();
    pvx.fillStyle='#ff6b9a'; lm.forEach(q=>pvx.fillRect((1-q.x)*260-2,q.y*195-2,4,4));
  }
  poseEl.textContent = camMsg ? camMsg : !landmarker ? 'Loading hand model…' : (lm&&lostFrames<=8 ? POSE_TXT[pose] : 'No hand detected — show your hand');
  if(now-lastAct>4000) bar.classList.add('hide');
}

let lastT=-1, frames=0, fpsT=performance.now();
function loop(){
  requestAnimationFrame(loop);
  if(landmarker&&vid.readyState>=2&&vid.currentTime!==lastT){
    lastT=vid.currentTime;
    try{ handle(landmarker.detectForVideo(vid,performance.now())); }catch(e){}
    frames++;
  }
  render(); probeCam(performance.now());
  const n=performance.now();
  if(n-fpsT>1000){ const f=Math.round(frames*1000/(n-fpsT)); infoEl.textContent='Tracking '+f+' FPS'+(f<15?' (low — close other tabs, improve lighting)':''); frames=0; fpsT=n; }
}

(async()=>{
  try{ await setupCamera(); }catch(e){ toast('Camera error: '+(e.message||e)); poseEl.textContent='Camera blocked — allow it in the address bar'; }
  try{ await initModel(); }catch(e){ poseEl.textContent='Model failed to load — check internet'; }
})();
loop();
})();
