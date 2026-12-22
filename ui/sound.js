// Same transport in the Chrome panel and the WebView2 player.
globalThis.PulseSound=($,send,resize=()=>{})=>{
  const panel=$('glass'),eq=$('equalizer'),volume=$('volume'),toggle=$('eqActive'),hint=$('eqHint');
  const emit=(command,data)=>send({type:'control',command,...data});
  const cutoff=$('cutoff'),hz=$('hzValue'),focusNote=$('focusNote');
  let draggingHz=false;
  function showHz(){
    PulseLang.label(hz,cutoff.value+' Гц');
    cutoff.style.setProperty('--pos',(cutoff.valueAsNumber-200)/58+'%');
  }
  cutoff.oninput=()=>{draggingHz=true;showHz()};
  cutoff.onchange=()=>{
    draggingHz=false;showHz();
    if(native)emit('cutoff',{position:cutoff.valueAsNumber});
    else PulseContext.local.set({cutoff:cutoff.valueAsNumber});
  };
  cutoff.onpointercancel=()=>{draggingHz=false};
  cutoff.ondblclick=()=>{cutoff.value=800;cutoff.onchange()};
  showHz();
  const presets={'Сброс':[0,0,0,0,0,0,0,0],'Бас':[6,4,2,0,-1,0,1,1],'Вокал':[-3,-2,0,2,3,4,2,0],
    'Рок':[4,3,0,-2,-1,2,4,3],'Ночь':[-5,-2,1,3,2,0,-2,-4]};
  const entries=[[$('eqButton'),eq],[$('volumeButton'),$('volumeDrawer')]];
  const slot=$('soundSlot'),native=!!window.chrome?.webview;
  let selected=null,running=[],revision=0,fallback,frameId,visibleHeight=null;
  const pane=native?panel.querySelector('.pane'):null;
  function cancel(){
    revision++;
    clearTimeout(fallback);
    cancelAnimationFrame(frameId);
    for(const a of running)a.cancel();
    running=[];
    panel.removeAttribute('data-drawer');
    if(visibleHeight!==null){
      visibleHeight=null;
      PulseGlass.reveal(null);
    }
  }
  function mount(target,reserve=false){
    for(const [button,box] of entries){
      box.hidden=box!==target;
      button.setAttribute('aria-expanded',String(box===target));
    }
    return resize(target?target.offsetHeight:0,reserve);
  }
  function finish(){cancel();mount(selected)}
  window.settleSound=finish;
  if(native)window.closeSound=()=>{selected=null;finish()};
  $('uiMotion')?.addEventListener('change',finish);
  if(!native)window.restoreSound=id=>{
    selected=entries.find(([,box])=>box.id===id)?.[1]||null;
    finish();
  };
  function drawer(target){
    const from=visibleHeight??slot.getBoundingClientRect().height;
    const visible=entries.find(([,box])=>!box.hidden)?.[1];
    cancel();
    selected=target;
    if(target===$('volumeDrawer'))hidePreview();
    if(!native)window.rememberPanel?.({drawer:target?.id||''});
    if(!panel.classList.contains('ui-motion')||(!target&&!visible)){mount(target);return}
    const opening=!!target,box=target||visible;
    const rate=Number(panel.dataset.speed)||1;
    const duration=(opening?(box===eq?345:280):native?245:215)/rate;
    const easing=opening?'cubic-bezier(.23,.64,.27,1)':'cubic-bezier(.36,.03,.24,1)';
    const token=revision;
    panel.dataset.drawer='1';
    const animate=(node,frames,opts={})=>{
      const a=node.animate(frames,{duration,easing,fill:'both',...opts});
      if(native){a.pause();a.currentTime=0}
      running.push(a);
      return a;
    };
    if(opening)mount(box,true);else resize(0,true);
    if(!opening)for(const [btn] of entries)btn.setAttribute('aria-expanded','false');
    const button=entries.find(([,el])=>el===box)[0];
    button.setAttribute('aria-expanded',String(opening));
    animate(button,[{transform:'scale(.9)'},{transform:'scale(1.04)',offset:.6},{transform:'none'}]);
    const folded={opacity:0,transform:'translateY(-5px) scale(.96,.91)'};
    const normal={opacity:1,transform:'none'};
    box.style.transformOrigin=(box===eq?'21%':'79%')+' top';
    // The slot owns the flow. Keyboard rows and their glass move together.
    animate(box,opening?[folded,normal]:[normal,folded]);
    const to=opening?box.offsetHeight:0;
    let end;
    if(native){
      // A single, fixed backing surface. Clip the shell and frosted layer
      // together, without laying out the player or resizing the blur per frame.
      const peak=Math.max(from,to);
      panel.style.height=(188+peak)+'px';
      const r=parseFloat(document.documentElement.style.getPropertyValue('--radius'))||30;
      const clips=radius=>[from,to].map(v=>({clipPath:'inset(0px 0px '+(peak-v)+'px 0px round '+radius+'px)'}));
      end=animate(panel,clips(r));
      animate(pane,clips(Math.max(6,r-17)));
      visibleHeight=from;
      PulseGlass.reveal(188+from);
    }else end=animate(slot,[{height:from+'px'},{height:to+'px'}]);
    if(opening&&!native){
      const parts=box===eq?[...$('bands').children,$('activeFilter')]:[volume,$('volumeValue')];
      parts.forEach((node,i)=>animate(node,[{opacity:0,transform:'translateY(7px)'},normal],
        {delay:(25+i*12)/rate,duration:duration*.63}));
    }
    const done=()=>{if(token===revision)finish()};
    if(native){
      // WebView2 can briefly stall while the transparent host grows.
      // Keep glass and clipped surfaces on one clock, with bounded deltas.
      let elapsed=0,previous;
      const advance=now=>{
        if(token!==revision)return;
        if(previous!==undefined)elapsed+=Math.min(22,Math.max(0,now-previous));
        previous=now;
        const time=Math.min(duration,elapsed);
        for(const a of running)a.currentTime=time;
        const t=end.effect.getComputedTiming().progress??0;
        visibleHeight=from+(to-from)*t;
        PulseGlass.reveal(188+visibleHeight);
        if(time<duration)frameId=requestAnimationFrame(advance);
        else done();
      };
      frameId=requestAnimationFrame(advance);
      fallback=setTimeout(done,Math.ceil(duration)+1100);
    }else{
      fallback=setTimeout(done,Math.ceil(duration)+55);
      end.finished.then(done,()=>{});
    }
  }
  for(const [btn,box] of entries)btn.onclick=()=>drawer(selected===box?null:box);
  let hold=0,volumeHold=0,remember=30,pending=false;
  function showVolume(n){
    volume.value=n;
    if(n>0)remember=n;
    volume.style.setProperty('--pos',n+'%');
    $('volumeValue').value=n+'%';
    const wave=n===0?'M16 9l6 6m-6 0 6-6':n<50?'M16 8.5a5 5 0 0 1 0 7':'M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.2 9.2 0 0 1 0 13';
    for(const id of ['volumeWave','muteWave'])$(id).setAttribute('d',wave);
    $('mute').setAttribute('aria-pressed',String(n===0));
  }
  let timeout,lastVolume=-1,wheelStep=5,carry=0,wheelAt=0;
  const setVolume=immediate=>{
    const n=volume.valueAsNumber;
    showVolume(n);volumeHold=Date.now()+320;
    const flush=()=>{timeout=null;if(lastVolume!==volume.valueAsNumber){lastVolume=volume.valueAsNumber;emit('volume',{position:lastVolume})}};
    if(immediate){clearTimeout(timeout);flush()}
    else timeout??=setTimeout(flush,54);
  };
  const indicator=document.createElement('div'),end=document.createElement('b');
  const bar=document.createElement('i'),fill=document.createElement('i');
  indicator.className='levelHud';indicator.setAttribute('role','status');
  bar.append(fill);
  const speaker=$('volumeButton').querySelector('svg').cloneNode(true);
  speaker.querySelector('[id]').removeAttribute('id');
  indicator.append(speaker,bar,end);
  const metadata=$('now').lastElementChild;
  metadata.append(indicator);
  let fade,lastTick=-Infinity;
  function hidePreview(){
    clearTimeout(fade);
    metadata.classList.remove('show-volume');
    indicator.classList.remove('shown');
  }
  // Restore seeking immediately on pointer or keyboard interaction.
  for(const name of ['pointerenter','focus','pointerdown','input'])$('seek').addEventListener(name,hidePreview);
  function preview(to){
    speaker.lastElementChild.setAttribute('d',$('volumeWave').getAttribute('d'));
    end.textContent=to+'%';
    fill.style.transform='translateX('+(to-100)+'%)';
    metadata.classList.add('show-volume');
    indicator.classList.add('shown');
    clearTimeout(fade);
    fade=setTimeout(hidePreview,1100);
  }
  function wheel(e){
    if(e.ctrlKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    e.preventDefault();
    const now=performance.now();
    if(now-wheelAt>180||carry*e.deltaY<0)carry=0;
    wheelAt=now;
    // One conventional wheel notch is one configured step. Accumulate touchpad deltas.
    let ticks=Math.sign(e.deltaY);
    if(!e.deltaMode&&Math.abs(e.deltaY)<40){
      carry+=e.deltaY;ticks=Math.trunc(carry/40);carry-=ticks*40;
    }else carry=0;
    if(!ticks)return;
    const input=$('step');
    const step=input&&!input.disabled?input.valueAsNumber:wheelStep;
    const next=Math.max(0,Math.min(100,volume.valueAsNumber-ticks*step));
    const from=volume.valueAsNumber;
    if(next!==from){
      volume.value=next;
      // Send the first tick immediately and coalesce bursts to the latest
      // absolute level. Never feed an intermediate echo back into the burst.
      setVolume(now-lastTick>55);
      lastTick=now;
    }
    if(selected!==$('volumeDrawer'))preview(next);
  }
  for(const id of ['volumeButton','mute','volume'])$(id).addEventListener('wheel',wheel,{passive:false});
  volume.oninput=()=>setVolume(false);
  volume.onchange=()=>setVolume(true);
  $('mute').onclick=()=>{volume.value=volume.valueAsNumber?0:remember;setVolume(true)};
  let values=presets['Сброс'].slice();
  const inputs=[60,125,250,500,1000,2000,4000,8000].map((hz,index)=>{
    const label=document.createElement('label'),value=document.createElement('span'),slider=document.createElement('input');
    slider.type='range';slider.min=-12;slider.max=12;slider.step=1;slider.value=0;
    PulseLang.label(slider,hz+' Гц','aria-label');
    label.append(value,slider,hz<1000?String(hz):hz/1000+'k');
    $('bands').append(label);
    slider.oninput=()=>{values[index]=slider.valueAsNumber;commit(false)};
    slider.onchange=()=>commit(true);
    slider.ondblclick=()=>{values[index]=0;commit(true)};
    return {slider,value};
  });
  const chips=Object.entries(presets).map(([name,bands])=>{
    const chip=document.createElement('button');
    PulseLang.label(chip,name);
    chip.onclick=()=>{values=bands.slice();commit(true)};
    $('presets').append(chip);
    return {chip,bands};
  });
  function paint(){
    inputs.forEach(({slider,value},i)=>{
      const db=values[i];
      slider.value=db;
      value.textContent=(db>0?'+':'')+db;
      slider.setAttribute('aria-valuetext',db+' dB');
      slider.style.setProperty('--db',100*(db+12)/24+'%');
    });
    for(const {chip,bands} of chips)chip.setAttribute('aria-pressed',String(values.every((v,i)=>v===bands[i])));
    $('eqButton').classList.toggle('running',toggle.checked);
  }
  function warn(error){
    hint.hidden=!error;
    PulseLang.label(hint,error?'Открой Rifflune на вкладке с музыкой и включи эквалайзер там.':'');
    if(!eq.hidden&&selected===eq&&!running.length)resize(eq.offsetHeight);
  }
  toggle.onchange=async()=>{
    pending=true;toggle.disabled=true;
    const active=toggle.checked;
    warn(false);
    try{
      const ok=await emit('eq-toggle',{active});
      if(ok===false){toggle.checked=false;warn(true)}
    }finally{toggle.disabled=false;pending=false;paint()}
  };
  let timer;
  function commit(final){
    hold=Date.now()+350;
    paint();
    const flush=()=>{timer=null;emit('eq-bands',{bands:values.slice()})};
    if(final){clearTimeout(timer);flush()}else timer??=setTimeout(flush,72);
  }
  paint();
  const soft=$('softToggle');
  soft.onchange=async()=>{
    const active=soft.checked;
    soft.disabled=true;
    try{
      if(await emit('focus-toggle',{active})===false){
        soft.checked=!active;focusNote.hidden=false;
        PulseLang.label(focusNote,'Открой активную вкладку VK с музыкой');
      }else focusNote.hidden=true;
    }finally{soft.disabled=false}
  };
  return data=>{
    if(typeof data?.focusOn==='boolean')soft.checked=data.focusOn;
    if(!data)return;
    if(Number.isInteger(data.cutoff)&&!draggingHz){
      cutoff.value=data.cutoff;showHz();
    }
    if(typeof data.focusError==='string'){
      focusNote.hidden=!data.focusError;
      PulseLang.label(focusNote,data.focusError);
    }
    if(Number.isInteger(data.volumeStep))wheelStep=Math.max(1,Math.min(20,data.volumeStep));
    if(Number.isInteger(data.volume)&&Date.now()>volumeHold&&!volume.matches(':active')&&!timeout){
      if(indicator.classList.contains('shown')&&data.volume!==volume.valueAsNumber)hidePreview();
      lastVolume=data.volume;showVolume(data.volume);
    }
    if(typeof data.eqOn==='boolean'&&!pending)toggle.checked=data.eqOn;
    if(data.eqError!=null)warn(!!data.eqError);
    if(Array.isArray(data.eqBands)&&data.eqBands.length===8&&Date.now()>hold&&!$('bands').querySelector(':active'))values=data.eqBands.slice();
    paint();
  };
};
