(()=>{
  const $=id=>document.getElementById(id),root=document.documentElement,panel=$('glass');
  root.classList.add('desktop');
  const native=window.chrome.webview;
  const post=message=>native.postMessage(message);
  const render=PulseMotion.player($,post);
  let extra=0,animating=false,baseHeight=188,folding=null;
  const sound=PulseSound($,post,(height,reserve=false)=>{
    const hostHeight=reserve?Math.max(extra,height):height;
    if(extra!==hostHeight){
      extra=hostHeight;
      post({command:'drawer',height:extra});
    }else if(!reserve&&!animating&&panel.offsetHeight===baseHeight+height)return;
    animating=reserve;
    if(!reserve)panel.style.height=baseHeight+height+'px';
    scale();
  });
  PulseInputs.install($);
  const updateCover=PulseMotion.artwork($);
  let current,themeKey='',photoParts=[],imageURL='',artTimer;
  const fold=document.createElement('button');
  fold.id='foldPlayer';
  fold.setAttribute('aria-controls','transport soundSlot');
  fold.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg>';
  $('elapsed').after(fold);
  fold.onclick=()=>{
    if(!current?.pin)return;
    post({command:'compact',active:!current.hideButtons});
  };
  PulseMotion.buttons(()=>panel.classList.contains('ui-motion'));
  PulseMotion.cover($);
  $('floatPlayer').onclick=()=>post({command:'close'});
  for(const key of ['title','aria-label'])PulseLang.label($('floatPlayer'),'Закрыть плавающий плеер',key);
  $('now').onpointerdown=e=>{
    if(e.button===0&&!e.target.closest('input,button,.editable,#elapsed'))post({command:'drag'});
  };
  panel.oncontextmenu=e=>e.preventDefault();
  // Composite once at device resolution. Mirror the same coverage values
  // into all corners, including odd window sizes and fractional DPI scales.
  let edgeKey='';
  function maskWindow(radius,visible){
    const w=Math.round(innerWidth*devicePixelRatio),h=Math.round(visible*devicePixelRatio);
    if(!w||!h)return;
    const r=Math.min(w/2,h/2,radius*devicePixelRatio);
    const key=[w,h,r].join('/');
    if(key===edgeKey)return;
    const surface=document.createElement('canvas');
    surface.width=w;surface.height=h;
    const ctx=surface.getContext('2d');
    ctx.fillRect(0,0,w,h);
    const n=Math.ceil(r),corner=ctx.createImageData(n,n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const dx=Math.max(0,r-x-.5),dy=Math.max(0,r-y-.5);
      const coverage=Math.min(1,Math.max(0,.5+(r-Math.hypot(dx,dy))/1.35));
      corner.data[4*(y*n+x)+3]=Math.round(255*coverage);
    }
    const tile=document.createElement('canvas');
    tile.width=tile.height=n;
    tile.getContext('2d').putImageData(corner,0,0);
    for(const sx of [1,-1])for(const sy of [1,-1]){
      ctx.setTransform(sx,0,0,sy,sx<0?w:0,sy<0?h:0);
      ctx.clearRect(0,0,n,n);ctx.drawImage(tile,0,0);
    }
    document.body.style.maskSize='100% '+visible+'px';
    document.body.style.maskImage='url("'+surface.toDataURL()+'")';
    edgeKey=key;
  }
  function scale(){
    if(!current)return;
    const w=current.pin?394:344,h=current.pin?baseHeight+extra:72;
    const sx=innerWidth/w;
    const px=h*Math.max(.6,Math.min(1,(Number(current.size)||100)/100));
    // Match Math.Round in the WPF host, including exact half-pixel sizes.
    const visible=current.pin?(px%2===.5?Math.floor(px):Math.round(px)):innerHeight;
    const sy=visible/h;
    if(!sx||!sy)return;
    const radius=Math.min(h/2,Math.max(16,Number(current.radius)||30));
    root.style.setProperty('--radius',radius+'px');
    const changing=current.pin&&(animating||folding);
    // Keep the 1:1 aspect ratio while the OS allocates or releases space.
    // Avoid re-encoding a PNG mask at every intermediate height.
    if(changing){
      document.body.style.maskImage='none';edgeKey='';
      panel.style.borderRadius=radius+'px';
    }else{
      panel.style.removeProperty('border-radius');
      maskWindow(radius*Math.min(sx,sy),visible);
    }
    panel.style.transform='scale('+sx+','+(changing?sx:sy)+')';
    PulseGlass.invalidate();
  }
  window.addEventListener('resize',scale);
  const transport=$('transport'),slot=$('soundSlot'),pane=panel.querySelector('.pane');
  function settleCompact(compact){
    baseHeight=compact?140:188;
    root.classList.toggle('without-buttons',compact);
    if(compact)window.closeSound();
    panel.style.height=baseHeight+extra+'px';
    scale();
    if(compact&&current.foldTicket)post({command:'folded',ticket:current.foldTicket});
  }
  function finishFold(){
    const job=folding;
    if(!job)return;
    folding=null;
    cancelAnimationFrame(job.frame);
    clearTimeout(job.fallback);
    for(const node of [slot,transport]){
      node.style.removeProperty('opacity');
      node.style.removeProperty('transform');
      node.inert=false;
    }
    for(const node of [panel,pane])node.style.removeProperty('clip-path');
    panel.removeAttribute('data-folding');
    PulseGlass.reveal(null);
    settleCompact(!!current.hideButtons);
  }
  // One clock for the buttons, frosted pane, window clip and glass highlights.
  // Keep the layout fixed while moving the lower edge. A second press reverses
  // from the visible frame, including when a sound drawer was open.
  function animateFold(compact){
    const from=folding?.progress??(compact?1:0),to=compact?0:1;
    if(folding){
      cancelAnimationFrame(folding.frame);
      clearTimeout(folding.fallback);
    }else if(animating)window.settleSound();
    const job=folding={progress:from};
    root.classList.remove('without-buttons');
    panel.dataset.folding='1';
    baseHeight=188;
    const full=baseHeight+extra;
    panel.style.height=full+'px';
    transport.inert=slot.inert=true;
    scale();
    const r=Number(current.radius)||30;
    const duration=(compact?265:340)*Math.max(.35,Math.abs(to-from))/(current.speed/100||1);
    let elapsed=0,previous;
    function draw(p){
      job.progress=p;
      const h=140+(full-140)*p;
      const row=Math.min(1,Math.max(0,((h-140)/48-.16)/.84));
      const drawer=Math.max(0,(h-188)/(extra||1));
      transport.style.opacity=row;
      transport.style.transform='translateY('+(-10*(1-row))+'px) scale('+(0.94+.06*row)+')';
      if(extra){
        slot.style.opacity=drawer;
        slot.style.transform='translateY('+(-12*(1-drawer))+'px)';
      }
      const inset='inset(0 0 '+(full-h)+'px 0 round ';
      panel.style.clipPath=inset+r+'px)';
      pane.style.clipPath=inset+Math.max(6,r-17)+'px)';
      PulseGlass.reveal(h);
    }
    function advance(now){
      if(folding!==job)return;
      if(previous!=null)elapsed+=Math.min(32,now-previous);
      previous=now;
      const t=Math.min(1,elapsed/duration);
      const eased=compact?t*t*(3-2*t):1-(1-t)**3;
      draw(from+(to-from)*eased);
      if(t<1)job.frame=requestAnimationFrame(advance);
      else finishFold();
    }
    draw(from);
    job.frame=requestAnimationFrame(advance);
    job.fallback=setTimeout(()=>{if(folding===job)finishFold()},duration+850);
  }
  const badge=document.createElement('div');
  badge.id='feedbackHud';
  badge.setAttribute('role','status');
  badge.hidden=true;
  $('now').after(badge);
  let presented,markTimer;
  const mark=document.createElement('div');
  mark.id='playbackMark';
  mark.setAttribute('aria-hidden','true');
  mark.hidden=true;
  $('art').append(mark);
  function clearMark(){
    clearTimeout(markTimer);
    mark.hidden=true;
    mark.replaceChildren();
  }
  function playbackMark(event,m){
    const pause=event.kind==='pause';
    const symbol=pause?'<rect x="5" y="4" width="5" height="16" rx="1.7"/><rect x="14" y="4" width="5" height="16" rx="1.7"/>':'<polygon points="7,4.5 19.5,12 7,19.5"/>';
    const duration=Math.min(900,Math.max(400,(m.seconds||3)*520));
    mark.dataset.kind=event.kind;
    mark.style.setProperty('--mark-duration',duration+'ms');
    mark.innerHTML='<i><svg viewBox="0 0 24 24">'+symbol+'</svg></i>';
    mark.hidden=false;
    // Keep the live artwork mounted underneath, even for a slow first decode.
    const tile=mark.firstElementChild;
    // The host reveals the WebView after its first two frames. Do not spend
    // the short notification timer on creating a cold WebView.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(mark.firstElementChild!==tile)return;
      tile.classList.add('visible');
      markTimer=setTimeout(clearMark,m.motion?duration:Math.round(duration*.7));
    }));
  }
  const stamp=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
  function seekBadge(event){
    // Repeated key presses move the playhead without replaying the entrance.
    const reuse=badge.dataset.kind==='seek'&&badge.dataset.key===event.key;
    if(!reuse){
      badge.innerHTML='<i><svg viewBox="0 0 24 24"><polyline points="5,5 12,12 5,19"/><polyline points="13,5 20,12 13,19"/></svg></i><div><strong></strong><span></span><div class="seekRail"><b></b></div></div>';
    }
    badge.dataset.kind='seek';
    badge.dataset.key=event.key;
    badge.dataset.direction=event.forward?'forward':'back';
    const delta=Math.round(event.seconds*10)/10;
    const amount=delta>0?String(delta):'< 0.1';
    const en=PulseLang.code==='en';
    badge.querySelector('strong').textContent=PulseLang.t(event.forward?'Вперёд':'Назад')+' · '+(en?amount:amount.replace('.',','))+(en?' s':' с');
    badge.querySelector('span').textContent=stamp(event.position)+' / '+stamp(event.duration);
    const fill=badge.querySelector('.seekRail b');
    fill.style.transform='scaleX('+event.position/event.duration+')';
    if(reuse&&panel.classList.contains('ui-motion')){
      const icon=badge.querySelector('i');
      icon.getAnimations().forEach(a=>a.cancel());
      icon.animate([{transform:'none'},{transform:'translateX('+(event.forward?3:-3)+'px) scale(.93)'},{transform:'none'}],
        {duration:18500/(Number(current.speed)||100),easing:'ease-out'});
    }
  }
  function feedback(m){
    const event=!m.pin&&m.feedback;
    const playback=event&&(event.kind==='play'||event.kind==='pause');
    badge.hidden=!event||playback;
    panel.classList.toggle('has-feedback',!!event&&!playback);
    if(!event){presented=null;delete badge.dataset.kind;clearMark();return}
    if(event.id===presented&&(playback||m.language===badge.lang))return;
    clearMark();
    badge.lang=m.language;
    presented=event.id;
    if(playback){delete badge.dataset.kind;return playbackMark(event,m)}
    if(event.kind==='seek')return seekBadge(event);
    const off=event.kind==='focus-off',focus=off||event.kind==='focus',added=event.kind==='added';
    badge.dataset.kind=event.kind;
    const path=focus?'M3 12h3l2-7 4 14 3-10 2 3h4':added?'M5 12.5 10 17 20 7':'M5 12H19';
    const slash=off?'<g class="cut"><line pathLength="1" x1="4" y1="20" x2="20" y2="4"/><line pathLength="1" x1="4" y1="20" x2="20" y2="4"/></g>':'';
    badge.innerHTML='<i><svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="'+path+'"/>'+slash+'</svg></i><div><strong></strong><span></span></div>';
    badge.querySelector('strong').textContent=PulseLang.t(focus?'Мягкий звук':added?'Добавлено в мою музыку':'Удалено из моей музыки');
    badge.querySelector('span').textContent=off?PulseLang.t('Фильтр выключен'):focus?event.hz+' '+PulseLang.t('Гц'):m.title;
  }
  // The same meter stays mounted when the notification changes. Only
  // a playback change or a new bar count should restart its animation.
  function renderWave(count,paused){
    count=Number.isInteger(count)?Math.min(16,Math.max(3,count)):8;
    const wave=$('meter');
    if(wave.childElementCount===count&&wave.dataset.paused===String(paused))return;
    wave.dataset.paused=String(paused);
    const profile=[7,15,20,14,11,8,6,4];
    const bars=document.createDocumentFragment();
    for(let i=0;i<count;i++){
      const p=i*(profile.length-1)/(count-1),lo=Math.floor(p);
      const h=Math.round(profile[lo]+(profile[Math.ceil(p)]-profile[lo])*(p-lo));
      const bar=document.createElement('i');
      bar.style.height=h+'px';
      bar.style.setProperty('--quiet',3/h);
      bar.style.setProperty('--phase',[0,.46,.2][i%3]);
      bar.style.setProperty('--order',(paused?count-1-i:i)*7/(count-1));
      bars.append(bar);
    }
    wave.style.width=Math.min(54,count*6-3)+'px';
    wave.style.setProperty('--bar-width',count>11?'2px':'3px');
    wave.replaceChildren(bars);
  }
  function paint(m){
    const was=current;
    current=m;
    if(m.pin){
      const compact=!!m.hideButtons;
      fold.setAttribute('aria-expanded',String(!compact));
      for(const field of ['title','aria-label'])
        PulseLang.label(fold,compact?'Показать кнопки плеера':'Скрыть кнопки плеера',field);
      if(folding&&(!m.motion||was.size!==m.size||was.radius!==m.radius))finishFold();
      if(!was||compact!==!!was.hideButtons){
        if(!was||!m.motion)settleCompact(compact);
        else animateFold(compact);
      }
    }
    if(m.language!==PulseLang.code)PulseLang.set(m.language);
    if(!was||m.key!==was.key||m.cover!==imageURL){
      imageURL=m.cover;clearTimeout(artTimer);
      if(m.cover)artTimer=setTimeout(()=>updateCover([],m.key),420);
      else updateCover([],m.key);
    }
    root.classList.toggle('capsule',!m.pin);
    root.classList.toggle('no-frame',!m.frame);
    panel.classList.toggle('no-blur',!m.blur);
    panel.classList.toggle('fixed-icons',m.iconMotion===false);
    panel.classList.toggle('tilt',m.tilt);
    panel.classList.toggle('motion',m.background);
    panel.classList.toggle('ui-motion',m.motion);
    if(animating&&!m.motion)window.settleSound();
    panel.classList.toggle('paused',m.paused);
    panel.classList.toggle('eco',!m.pin&&m.fps===12);
    panel.style.setProperty('--tint',(m.photoTint??35)/100);
    panel.dataset.speed=m.speed/100;
    panel.dataset.backgroundSpeed=m.backgroundSpeed/100;
    for(const [k,v] of Object.entries({a:m.color,b:m.b,c:m.c,ink:Pulse.mix(m.color,'#ffffff',.42),blur:m.strength*.55+'px',
      opacity:1-m.transparency/100,fade:55000/m.speed+'ms','bg-duration':1000/m.backgroundSpeed+'s'}))panel.style.setProperty('--'+k,v);
    PulseMotion.visuals(m);
    feedback(m);
    if(!m.pin)renderWave(m.islandBars??8,!!m.paused);
    const level=!m.pin&&Number.isInteger(m.volumeNotice);
    panel.classList.toggle('volume-notice',level);
    if(level){
      sound({volume:m.volumeNotice});
      const hud=panel.querySelector('.levelHud');
      hud.querySelector('svg').lastElementChild.setAttribute('d',$('volumeWave').getAttribute('d'));
      hud.querySelector('b').textContent=m.volumeNotice+'%';
      hud.querySelector('i i').style.transform='translateX('+(m.volumeNotice-100)+'%)';
    }
    $('now').hidden=false;
    $('playingState').textContent=PulseLang.t(m.paused?'На паузе':'Сейчас играет');
    $('trackTitle').textContent=m.empty?PulseLang.t(m.title):m.title;
    $('trackArtist').textContent=(m.empty||m.artist==='VK Музыка'?PulseLang.t(m.artist):m.artist);
    const key=[m.theme,m.background,m.color,m.b,m.c,m.custom].join('|');
    scale();render(m);if(m.pin)sound(m);
    if(key!==themeKey){themeKey=key;PulseFX(m.theme,m.background,m.color,m.custom)}
    sleepFX(false);
    if(m.motion&&was&&was.title!==m.title)$('now').animate([{opacity:.3,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:22500/m.speed});
  }
  native.addEventListener('message',e=>{
    const m=e.data;
    if(m.meterOnly){
      if(current&&!current.pin&&!current.preview)renderWave(current.islandBars,!!m.paused);
      return;
    }
    if(m.beat){if(panel.dataset.sleep!=='1')PulseMotion.beat(m.bass,m.hit);return}
    if(m.sleep||m.resetPointer||!m.motion&&m.island){
      PulseGlass.reset();
      if(m.resetPointer){
        panel.dispatchEvent(new Event('pointerleave'));
        for(const node of document.querySelectorAll('#art,#transport button,#foldPlayer'))node.dispatchEvent(new Event('pointerleave'));
        return;
      }
    }
    if(m.reflection){
      PulseGlass.point(m.x/344,m.y/72);
      return;
    }
    if(m.photo){
      if(m.reset)photoParts=[];
      photoParts.push(m.part);
      if(m.end){
        const src=photoParts.join('');photoParts=[];
        const ok=/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
        panel.style.setProperty('--photo',ok?'url("'+src+'")':'none');
        panel.classList.toggle('photo',ok);panel.classList.toggle('gif',ok&&src.startsWith('data:image/gif'));
      }
    }else if(m.art){if(m.cover===imageURL&&m.key===current?.key){clearTimeout(artTimer);updateCover(['data:image/png;base64,'+m.image],m.key)}}
    else if(m.sleep){clearMark();if(folding)finishFold();if(animating)window.settleSound();sleepFX(true)}
    else if(m.rate)panel.classList.toggle('eco',!current?.pin&&m.fps===12);
    else {
      paint(m);
      if(m.presentId)requestAnimationFrame(()=>requestAnimationFrame(()=>post({command:'painted',id:m.presentId})));
    }
  });
  post({command:'ready'});
})();
