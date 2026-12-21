globalThis.PulseMotion={
visuals(opts){
  const panel=document.getElementById('glass');
  PulseGlass.optics(opts.glassDepth,opts.reflectionPower??opts.reflection,opts.refraction);
  panel.classList.toggle('art-glint',opts.artGlint!==false);
  panel.classList.toggle('cut-color',opts.colorFade===false);
  panel.classList.toggle('liquid',!!opts.liquidArt);
  const hue=opts.artAccent??(Pulse.hasCover?.()?Pulse.palettes['По обложке'][0]:null);
  panel.classList.toggle('cast-light',!!opts.dynamicLight&&!!hue);
  panel.style.setProperty('--art-lamp',hue||'transparent');
  PulseMotion.backdrop();
},
backdrop(){
  const panel=document.getElementById('glass'),scene=document.getElementById('scene');
  const cover=document.getElementById('cover');
  const src=panel.classList.contains('liquid')&&!cover.hidden?cover.getAttribute('src'):'';
  const old=scene.querySelector('.liquidLayer:not(.out)');
  if((old?.artSource||'')===(src||''))return;
  const animate=panel.classList.contains('ui-motion')&&!panel.classList.contains('cut-color');
  const duration=560/(Number(panel.dataset.speed)||1);
  scene.querySelector('.liquidLayer.out')?.remove();
  if(old){
    old.classList.add('out');
    if(animate)old.animate([{opacity:1},{opacity:0}],{duration,fill:'forwards'}).onfinish=()=>old.remove();
    else old.remove();
  }
  if(!src)return;
  const layer=document.createElement('div');
  layer.className='liquidLayer';layer.artSource=src;
  for(let i=0;i<2;i++){
    const image=document.createElement('img');
    image.alt='';image.referrerPolicy='no-referrer';image.src=src;
    layer.append(image);
  }
  scene.append(layer);
  if(animate)layer.animate([{opacity:0},{opacity:1}],{duration});
},
beat(bass,hit){
  const scene=document.getElementById('scene');
  let glow=scene.querySelector('.beatGlow');
  if(!glow){glow=document.createElement('div');glow.className='beatGlow';scene.append(glow)}
  clearTimeout(glow.release);
  glow.style.opacity=Math.min(.76,bass*.4+hit*.51);
  glow.style.transform='scale('+(1+bass*.18+hit*.14)+')';
  if(bass||hit)glow.release=setTimeout(()=>PulseMotion.beat(0,0),220);
},
slide(outgoing,incoming,direction,speed){
  // Only composite the two content layers. The host resizes once per switch.
  const enter=incoming.animate([
    {opacity:0,transform:'translate3d('+direction*19+'px,0,0)'},
    {opacity:1,transform:'translate3d(0,0,0)'}
  ],{duration:245/speed,delay:36/speed,easing:'cubic-bezier(.16,.76,.22,1)',fill:'backwards'});
  const leave=outgoing.animate([
    {opacity:1,transform:'translate3d(0,0,0)'},
    {opacity:0,transform:'translate3d('+direction*-13+'px,0,0)'}
  ],{duration:115/speed,easing:'ease-out',fill:'forwards'});
  return [enter,leave];
},
buttons(enabled,ui){
  const root=document.documentElement;
  const reset=PulseGlass.reset;
  document.getElementById('glass').addEventListener('pointerleave',reset);
  document.addEventListener('pointerout',e=>{if(!e.relatedTarget)reset()});
  document.addEventListener('pointercancel',reset);
  document.addEventListener('visibilitychange',reset);
  window.addEventListener('blur',reset);
  ui?.addEventListener('change',reset);
  document.getElementById('windowFrame')?.addEventListener('change',reset);
  document.addEventListener('pointermove',e=>{
    if(!enabled()||root.classList.contains('no-frame'))return;
    PulseGlass.move(e);
  },{passive:true});
for(const button of document.querySelectorAll('header button,#transport button,#foldPlayer')){
  function clearTilt(){
    for(const prop of ['--rx','--ry','--px','--py'])button.style.removeProperty(prop);
  }
  button.addEventListener('pointermove',e=>{
    if(!enabled()||e.pointerType==='touch')return;
    const rect=button.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
    button.style.setProperty('--rx',(0.5-y)*20+'deg');
    button.style.setProperty('--ry',(x-0.5)*20+'deg');
    button.style.setProperty('--px',x*100+'%');
    button.style.setProperty('--py',y*100+'%');
  });
  for(const event of ['pointerleave','pointercancel','blur'])button.addEventListener(event,clearTilt);
  ui?.addEventListener('change',clearTilt);
}
},
artwork($){
  const art=$('art'),cover=$('cover'),panel=$('glass');
  const note=document.createElementNS('http://www.w3.org/2000/svg','svg');
  note.setAttribute('viewBox','0 0 24 24');note.setAttribute('aria-hidden','true');
  note.classList.add('emptyArt');
  const path=document.createElementNS(note.namespaceURI,'path');
  path.setAttribute('d','M11 17V5.8a1.5 1.5 0 0 1 1-1.42l4.8-1.6a.9.9 0 0 1 1.2.86V6a1.6 1.6 0 0 1-1 1.5L11 9.6M11 17a3.9 3.2-20 1 1-7.5 2A3.9 3.2-20 1 1 11 17Z');
  note.append(path);art.prepend(note);
  let key='',seq=0,fade,loading;
  function show(src){
    if(src===cover.getAttribute('src')||!src&&cover.hidden)return;
    fade?.cancel();art.querySelector('.pastArt')?.remove();
    const old=cover.hidden?null:cover.cloneNode();
    if(old){old.removeAttribute('id');old.className='pastArt';art.append(old)}
    if(src){cover.src=src;cover.hidden=false}else{cover.hidden=true;cover.removeAttribute('src')}
    note.classList.toggle('covered',!!src);
    PulseMotion.backdrop();
    if(!panel.classList.contains('ui-motion')){old?.remove();return}
    const opts={duration:(src?320:150)/(Number(panel.dataset.speed)||1),easing:'cubic-bezier(.2,.72,.28,1)'};
    if(old){
      fade=old.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.09)'}],opts);
      fade.onfinish=()=>old.remove();
    }else if(src)cover.animate([{opacity:0},{opacity:1}],opts);
  }
  return async (urls,trackKey='')=>{
    const stamp=JSON.stringify([trackKey,urls]);
    if(stamp===key)return;
    key=stamp;
    const token=++seq;
    clearTimeout(loading);
    if(!urls.length){show('');return}
    // Bound the old picture's lifetime even when a CDN request hangs.
    if(!cover.hidden)loading=setTimeout(()=>{if(token===seq)show('')},420);
    for(const url of urls){
      const image=new Image();image.referrerPolicy='no-referrer';image.src=url;
      try{await image.decode()}catch{if(token!==seq)return;continue}
      if(token!==seq)return;
      clearTimeout(loading);show(url);
      return;
    }
    if(token===seq){clearTimeout(loading);show('')}
  };
},
cover($){
  const art=$('art'),panel=$('glass');
  let frame=0,x=0,y=0,targetX=0,targetY=0,last=0;
  function follow(now){
    const amount=last?1-Math.exp(-Math.max(1,now-last)/47):1;
    last=now;
    x+=(targetX-x)*amount;y+=(targetY-y)*amount;
    art.style.setProperty('--sx',x*100+'%');
    art.style.setProperty('--sy',y*100+'%');
    art.style.setProperty('--foil',(x*.67+y*.33)*100+'%');
    frame=Math.abs(x-targetX)+Math.abs(y-targetY)>.002?requestAnimationFrame(follow):0;
  }
  function move(e){
    if(e.pointerType==='touch'||!panel.classList.contains('ui-motion'))return;
    const r=art.getBoundingClientRect();
    if(!r.width||!r.height)return;
    targetX=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
    targetY=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
    art.style.setProperty('--x',(.5-targetY)*25+'deg');
    art.style.setProperty('--y',(targetX-.5)*25+'deg');
    art.style.setProperty('--zoom','1.055');
    art.classList.add('lit');
    if(!frame&&panel.classList.contains('art-glint')){
      if(!last)follow(performance.now());
      else frame=requestAnimationFrame(follow);
    }
  }
  function leave(){
    cancelAnimationFrame(frame);frame=0;last=0;
    art.classList.remove('lit');
    // Keep the reflection anchored to the last contact point until it fades.
    for(const prop of ['--x','--y','--zoom'])art.style.removeProperty(prop);
  }
  art.onpointerenter=art.onpointermove=move;
  art.onpointerleave=art.onpointercancel=leave;
  window.addEventListener('blur',leave);
  document.addEventListener('visibilitychange',leave);
},
player($,send){
  const seek=$('seek'),library=PulseMotion.library($);
  let current,drag=false;
  const time=document.createElement('b'),end=document.createElement('span');
  $('elapsed').replaceChildren(time,end);
  const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  function tick(){
    if(!current||document.hidden)return;
    const d=current.duration;
    const elapsed=drag?Number(seek.value):current.paused?current.position||0:current.start?Date.now()/1000-current.start:0;
    const pos=Math.max(0,Math.min(d||0,elapsed));
    if(!drag)seek.value=pos;
    seek.style.setProperty('--pos',(d?100*pos/d:0)+'%');
    time.textContent=d?fmt(pos):'';
    end.textContent=d?fmt(d):'';
    seek.setAttribute('aria-valuetext',d?fmt(pos)+' / '+fmt(d):'');
    seek.dataset.preview=fmt(pos);
  }
  setInterval(tick,250);
  const release=()=>{seek.classList.remove('scrub')};
  seek.onpointerdown=e=>{
    seek.classList.add('scrub');
    seek.setPointerCapture?.(e.pointerId);
  };
  seek.onlostpointercapture=seek.onpointerup=seek.onblur=release;
  seek.oninput=()=>{drag=true;tick()};
  seek.onpointercancel=()=>{drag=false;release();tick()};
  seek.onchange=()=>{
    if(!drag)return;
    const position=Number(seek.value);
    drag=false;
    if(current){current.position=position;current.start=Date.now()/1000-position}
    send({type:'control',command:'seek',position});
  };
  for(const btn of document.querySelectorAll('[data-cmd]'))btn.onclick=()=>send({type:'control',command:btn.dataset.cmd,key:current?.key});
  return t=>{
    if(t?.key!==current?.key){drag=false;release()}
    library(t);current=t?{...t}:null;
    const playing=!!t&&!t.paused;
    $('playIcon').setAttribute('d',playing?'M6 5h4v14H6zM14 5h4v14h-4z':'M6 4l13 8L6 20z');
    PulseLang.label($('togglePlay'),playing?'Пауза':'Воспроизвести','aria-label');
    seek.disabled=!t?.duration;
    seek.max=t?.duration||1;tick();
  };
},
library($){
  const plus=$('library'),symbol=$('libraryIcon');
  let reset,feedback,lastKey,lastValue;
  return track=>{
    const key=track?.key||track?.fullId||JSON.stringify([track?.title,track?.artist]);
    const added=track?.added??null;
    if(lastKey===key&&lastValue===added)return;
    const changed=key===lastKey&&added!==null;
    lastKey=key;lastValue=added;
    clearTimeout(reset);feedback?.cancel();
    const draw=removed=>{
      plus.dataset.state=added?'added':removed?'removed':'available';
      const title=added?'Убрать из моей музыки':added===false?'Добавить в мою музыку':'В мою музыку · добавить или убрать';
      PulseLang.label(plus,title,'title');PulseLang.label(plus,title,'aria-label');
      plus.setAttribute('aria-pressed',added===null?'mixed':String(added));
      symbol.setAttribute('d',added?'M4 13l5 5L20 6':removed?'M5 12h14':'M5 12h14M12 5v14');
    };
    draw(changed&&!added);
    if(changed&&!added)reset=setTimeout(()=>draw(false),650);
    if(changed&&$('glass').classList.contains('ui-motion'))feedback=symbol.animate([
      {transform:'scale(.35) rotate(-35deg)',opacity:.15},{transform:'scale(1.23) rotate(4deg)',offset:.63},
      {transform:'scale(1) rotate(0)',opacity:1}],{duration:420/Number($('glass').dataset.speed||1),easing:'ease-out'});
  };
}
};
