globalThis.PulseStudio=async($,glass,apply)=>{
  const settings=await PulseContext.local.get({audioReactive:null,islandBrowser:false,dynamicLight:false,colorFade:true,glassDepth:100,refraction:100,reflection:100,
    logoShape:'soft',logoBars:'auto',barColor:'#ffffff',logoBeat:'wave',iconMotion:true,floatSize:100,islandDuration:3,islandSize:100,islandBars:8,islandSeek:true,islandTrack:true,islandLibrary:true,islandFocus:true,artGlint:true,islandPause:true,islandVolume:true,islandBottom:false,backgroundSpeed:null,speed:100,radius:30,strength:14,transparency:8,eco:false,animatedCover:true,islandEnabled:true,statsEnabled:true,rpcListening:true,rpcCover:true,rpcTimer:true,rpcPause:false,rpcText:'',rpcTitle:'',rpcImage:'',rpcCustom:null});
  settings.backgroundSpeed??=100;
  if(settings.radius<16){settings.radius=30;PulseContext.local.set({radius:30})}
  const session=await PulseContext.session.get(['reactiveTab','nowTrack','islandError','rpcHistory','statsError','rpcStatus','rpcProbe']);
  const root=document.documentElement;
  const eventKeys=Array.from($('islandEvents').querySelectorAll('input'),input=>input.id);
  function paint(){
    glass.dataset.speed=settings.speed/100;
    glass.dataset.backgroundSpeed=settings.backgroundSpeed/100;
    glass.style.setProperty('--bg-duration',1000/settings.backgroundSpeed+'s');
    root.style.setProperty('--radius',settings.radius+'px');
    glass.style.setProperty('--blur',settings.strength*.55+'px');
    glass.style.setProperty('--opacity',1-settings.transparency/100);
    glass.style.setProperty('--fade',55000/settings.speed+'ms');
    glass.classList.toggle('eco',settings.eco&&document.hidden);
    glass.classList.toggle('fixed-icons',!settings.iconMotion);
    glass.classList.toggle('tilt',settings.animatedCover);
    PulseLang.label($('playerOptions').querySelector('summary span'),settings.floatSize+'%');
    PulseLang.label($('islandOptions').querySelector('summary span'),settings.islandEnabled?settings.islandSize+'%':'Выкл.');
    $('surfaceOptions').querySelector('summary span').textContent=settings.radius+' px';
    PulseLang.label($('motionOptions').querySelector('summary span'),$('uiMotion').checked?settings.speed+'%':'Выкл.');
    $('backgroundSpeed').disabled=!$('motion').checked;
    $('strength').disabled=$('strength').parentElement.hidden=!$('glassBlur').checked;
    $('themeSliders').hidden=!$('motion').checked;
    $('motionSliders').hidden=!$('uiMotion').checked;
    $('islandSliders').hidden=!settings.islandEnabled;
    $('islandEvents').hidden=$('islandBrowser').parentElement.hidden=$('islandBottom').parentElement.hidden=$('islandTest').hidden=!settings.islandEnabled;
    $('eventCount').textContent=eventKeys.filter(key=>settings[key]).length+' / '+eventKeys.length;
    $('speed').disabled=$('iconMotion').disabled=$('animatedCover').disabled=$('artGlint').disabled=!$('uiMotion').checked;
    for(const id of ['glassDepth','refraction','reflection'])$(id).parentElement.hidden=!$('windowFrame').checked;
    $('barColor').parentElement.hidden=settings.logoBars!=='custom';
    $('motionHint').hidden=$('motion').checked||!($('audioReactive').checked);
    $('colorFade').disabled=!$('uiMotion').checked;
    apply(settings);
  }
  for(const [key,name,min,max,unit] of [
    ['floatSize','Масштаб',60,100,'%'],['islandDuration','Показ',1,10,' с'],['islandSize','Размер',60,135,'%'],['islandBars','Полоски волны',3,16,''],['strength','Сила размытия',0,40,'px'],['transparency','Прозрачность',0,65,'%'],
    ['glassDepth','Толщина',50,175,'%'],['refraction','Преломление',0,200,'%'],['reflection','Блики',0,180,'%'],
    ['radius','Скругление',16,42,'px'],['speed','Скорость меню',50,200,'%'],['backgroundSpeed','Скорость фона',25,200,'%']]){
    const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
    input.type='range';input.min=min;input.max=max;input.value=settings[key];input.id=key;
    PulseLang.label(out,input.value+unit);
    input.oninput=()=>{settings[key]=Number(input.value);PulseLang.label(out,input.value+unit);paint()};
    input.onchange=()=>PulseContext.local.set({[key]:Number(input.value)});
    const dest=key.startsWith('island')?'islandSliders':key==='floatSize'?'playerSliders':
      key==='backgroundSpeed'?'themeSliders':key==='speed'?'motionSliders':'adjust';
    const caption=document.createTextNode('');
    PulseLang.label(caption,name);
    label.append(caption,input,out);$(dest).append(label);
  }
  for(const key of ['artGlint','dynamicLight','colorFade','iconMotion',...eventKeys,'islandBrowser','islandBottom','animatedCover','eco','statsEnabled','islandEnabled','rpcTimer','rpcCover','rpcPause']){
    const el=$(key);
    el.checked=settings[key];
    el.onchange=()=>{settings[key]=el.checked;paint();PulseContext.local.set({[key]:el.checked})};
  }
  $('windowFrame').addEventListener('change',paint);
  for(const key of ['logoShape','logoBars','barColor','logoBeat']){
    const el=$(key);
    el.value=settings[key];
    el.oninput=()=>{settings[key]=el.value;paint()};
    el.onchange=()=>{el.oninput();PulseContext.local.set({[key]:el.value})};
  }
  const reactive=$('audioReactive'),hintMeter=$('meterHint');
  let linked=Number.isInteger(session.reactiveTab);
  reactive.checked=settings.audioReactive??linked;
  if(linked&&settings.audioReactive===null)PulseContext.local.set({audioReactive:true});
  let stream;
  function listen(){
    $('motionHint').hidden=$('motion').checked||!(reactive.checked);
    if(!reactive.checked){stream?.disconnect();stream=null;PulseMotion.beat(0,0);return}
    if(!stream)stream=PulseContext.sync(()=>chrome.runtime.connect?.({name:'visual-meter'}));
  }
  PulseContext.sync(()=>chrome.runtime.onMessage?.addListener((m,s)=>{
    if(reactive.checked&&m.type==='visual-beat'&&s.url===chrome.runtime.getURL('core/focus.html'))
      PulseMotion.beat(m.bass,m.hit);
  }));
  let request=0;
  function refreshBeat(){
    listen();
    hintMeter.hidden=!reactive.checked||linked||!$('motion').checked;
    if(!hintMeter.hidden)PulseLang.label(hintMeter,'Нет звука вкладки. Открой VK с музыкой и снова нажми значок Rifflune.');
  }
  async function connectBeat(restore){
    const token=++request;
    const active=reactive.checked;
    listen();
    const ok=await PulseContext.message({type:'reactive',active,restore});
    if(token!==request)return;
    linked=ok&&active;
    refreshBeat();
  }
  PulseContext.watch((c,area)=>{
    if(area==='session'&&c.reactiveTab){
      linked=Number.isInteger(c.reactiveTab.newValue);
      refreshBeat();
    }
    if(area==='local'&&c.audioReactive){
      reactive.checked=!!c.audioReactive.newValue;
      refreshBeat();
    }
    if(area==='local'&&(c.theme||c.motion||c.themeMotion)){
      refreshBeat();
      if(reactive.checked&&!linked&&$('motion').checked)connectBeat(true);
    }
  });
  reactive.onchange=()=>connectBeat(false);
  if(reactive.checked&&!linked&&$('motion').checked)connectBeat(true);
  else refreshBeat();
  document.addEventListener('visibilitychange',()=>glass.classList.toggle('eco',settings.eco&&document.hidden));
  paint();
  const styles=$('styles'),view=$('styleViews'),pages=[$('swatches'),$('tuning')];
  const memory=window.panelMemory;
  let page=memory.style===1?1:0,animations=[];
  function finishStyles(){
    for(const a of animations)a.cancel();
    animations=[];
    pages.forEach((p,i)=>{
      p.hidden=i!==page;p.inert=false;p.classList.remove('leaving');
    });
  }
  window.finishStyles=finishStyles;
  finishStyles();
  [...styles.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===page)));
  [...styles.children].forEach((btn,i)=>btn.onclick=()=>{
    if(page===i)return;
    finishStyles();
    finishGroups();
    const previous=pages[page],next=pages[i];
    page=i;
    window.rememberPanel({style:i});
    [...styles.children].forEach(el=>el.setAttribute('aria-pressed',String(btn===el)));
    previous.inert=true;previous.classList.add('leaving');next.hidden=false;
    if(!i){
      const grid=$('themes'),theme=grid.querySelector('[aria-pressed=true]');
      if(theme)grid.scrollTop=theme.offsetTop-grid.offsetTop-90;
    }
    if(!$('uiMotion').checked){finishStyles();return}
    animations=PulseMotion.slide(previous,next,i?1:-1,settings.speed/100);
    const enter=animations[0];
    enter.finished.then(()=>{if(animations[0]===enter)finishStyles()},()=>{});
  });
  $('rpcFormat').value=settings.rpcListening?'music':'game';
  $('rpcFormat').onchange=()=>PulseContext.local.set({rpcListening:$('rpcFormat').value==='music'});
  const custom=$('rpcCustom'),hint=$('rpcHint');
  custom.checked=settings.rpcCustom??!!settings.rpcText;
  $('rpcFields').hidden=!custom.checked;
  custom.onchange=()=>{
    $('rpcFields').hidden=!custom.checked;
    PulseContext.local.set({rpcCustom:custom.checked});
  };
  $('rpcUpload').onclick=()=>PulseContext.call(()=>chrome.tabs.create({url:'https://discord.com/developers/applications/select/rich-presence/assets'}));
  const applyRPC=async()=>{
    const values={};
    for(const k of ['rpcTitle','rpcText','rpcImage'])values[k]=$(k).value.trim();
    const src=values.rpcImage;
    if(src&&!/^[\w.-]{1,128}$/.test(src)){
      try{
        const u=new URL(src);
        if(u.protocol!=='https:'||u.username||u.password||u.href.length>512)throw Error();
        values.rpcImage=u.href;
      }catch{PulseLang.label(hint,'Нужна прямая HTTPS-ссылка или ключ картинки Discord.');return}
    }else values.rpcImage=src.toLowerCase();
    await PulseContext.local.set(values);
    PulseLang.label(hint,'Сохранено');
  };
  for(const k of ['rpcTitle','rpcText','rpcImage']){
    $(k).value=settings[k];
    $(k).oninput=()=>{PulseLang.label(hint,'')};
    $(k).onkeydown=e=>{if(e.key==='Enter')applyRPC()};
  }
  $('rpcApply').onclick=applyRPC;
  if(settings.rpcImage)PulseLang.label(hint,'Своя обложка сохранена');
  $('rpcPick').onclick=async()=>{
    const url=PulseContext.sync(()=>chrome.runtime.getURL('ui/artwork.html'));
    if(!url)return;
    try{
      await PulseContext.local.set({rpcTitle:$('rpcTitle').value.trim(),rpcText:$('rpcText').value.trim()});
      await PulseContext.call(()=>chrome.windows.create({url,type:'popup',width:430,height:680,focused:true}));
    }catch{PulseContext.call(()=>chrome.tabs.create({url}))}
  };
  $('rpcClear').onclick=async()=>{
    $('rpcImage').value='';
    await PulseContext.local.set({rpcImage:'',rpcLastUpload:null});
    PulseLang.label(hint,'Используется обложка VK');
  };
  PulseContext.watch((changes,area)=>{
    if(area!=='local'||!changes.rpcImage)return;
    $('rpcImage').value=changes.rpcImage.newValue||'';
    PulseLang.label(hint,$('rpcImage').value?'Своя обложка сохранена':'Используется обложка VK');
  });
  $('rpcProbe').onclick=()=>PulseContext.message({type:'rpc-probe'});
  $('retry').onclick=()=>PulseContext.message({type:'rpc-retry'});
  const area=$('tuning'),groups=[...area.querySelectorAll('details.group')],picker=$('islandEvents');
  let expanded=memory.group===undefined?groups.find(g=>g.open):groups.find(g=>g.id===memory.group);
  let folds=[],scrollFrame=0;
  const bodyOf=item=>item.querySelector(':scope > .groupBody,:scope > .eventList');
  function stopScroll(){cancelAnimationFrame(scrollFrame);scrollFrame=0}
  area.addEventListener('wheel',stopScroll,{passive:true});
  area.addEventListener('touchstart',stopScroll,{passive:true});
  function finishGroups(){
    stopScroll();
    for(const a of folds)a.cancel();
    folds=[];
    delete glass.dataset.fold;
    for(const item of [...groups,picker]){
      if(item!==picker)item.open=item===expanded;
      else if(item.hasAttribute('data-closing'))item.open=false;
      item.removeAttribute('data-closing');
      bodyOf(item).inert=false;
    }
  }
  window.finishDesign=()=>{finishStyles();finishGroups()};
  finishGroups();
  // Measure both layouts synchronously. A second click starts at the
  // currently visible height and opacity, even mid-way through a reversal.
  for(const item of [...groups,picker])item.querySelector('summary').onclick=e=>{
    e.preventDefault();
    finishStyles();
    const nested=item===picker;
    const opening=nested?!picker.open||picker.hasAttribute('data-closing'):expanded!==item;
    const scroll=area.scrollTop;
    const before=(nested?[...groups,picker]:groups).map(el=>{
      const body=bodyOf(el),style=getComputedStyle(body);
      return {el,body,h:el.offsetHeight,opacity:el.open?Number(style.opacity):0,
        transform:el.open?style.transform:'translateY(-6px) scale(.985)'};
    });
    if(!nested){
      expanded=opening?item:null;
      window.rememberPanel({group:expanded?.id||''});
    }
    finishGroups();
    if(nested)picker.open=opening;
    const limit=area.clientHeight;
    const focus=nested&&!opening?$('islandOptions'):item;
    const top=area.scrollTop+focus.getBoundingClientRect().top-area.getBoundingClientRect().top;
    const bottom=top+focus.offsetHeight;
    const target=Math.max(0,Math.min(area.scrollHeight-limit,
      top<scroll||focus.offsetHeight>limit?top:Math.max(scroll,bottom-limit)));
    if(!$('uiMotion').checked){area.scrollTop=target;return}
    const opts={duration:(opening?34000:24500)/settings.speed,
      easing:opening?'cubic-bezier(.23,.64,.27,1)':'cubic-bezier(.36,.03,.24,1)',fill:'both'};
    const changes=before.map(row=>({...row,to:row.el.offsetHeight,open:row.el.open}));
    for(const {el,body,h,to,opacity,transform,open} of changes){
      if(Math.abs(to-h)<1&&opacity===Number(open))continue;
      el.open=true;
      el.toggleAttribute('data-closing',!open);
      body.inert=!open;
      folds.push(el.animate([{height:h+'px'},{height:to+'px'}],opts));
      if(!nested||el===picker)folds.push(body.animate([{opacity,transform},
        {opacity:open?1:0,transform:open?'none':'translateY(-5px) scale(.985)'}],opts));
    }
    const first=folds[0];
    if(!first){area.scrollTop=target;return}
    glass.dataset.fold='1';
    area.scrollTop=scroll;
    if(target!==scroll){
      const follow=()=>{
        if(folds[0]!==first)return;
        const t=first.effect.getComputedTiming().progress??0;
        area.scrollTop=scroll+(target-scroll)*t;
        scrollFrame=requestAnimationFrame(follow);
      };
      scrollFrame=requestAnimationFrame(follow);
    }
    first.finished.then(()=>{
      if(folds[0]!==first)return;
      const follow=!!scrollFrame;
      finishGroups();
      if(follow)area.scrollTop=target;
    },()=>{});
  };
  $('uiMotion').addEventListener('change',()=>{finishStyles();finishGroups();paint()});
  $('glassBlur').addEventListener('change',paint);
  $('motion').addEventListener('change',paint);
  const renderPlayer=await pulsePlayer($);
  const updateCover=PulseMotion.artwork($);
  function refresh(){
    const t=session.nowTrack;
    renderPlayer(t);
    $('now').hidden=!t;
    if(t){
      $('trackTitle').textContent=t.title;
      $('trackArtist').textContent=t.artist||PulseLang.t('VK Музыка');
      PulseLang.label($('playingState'),t.paused?'На паузе':'Сейчас играет');
      updateCover(t.covers?.length?t.covers:[t.cover].filter(Boolean),t.key);
    }else updateCover([]);
    $('rpcProbe').hidden=!session.rpcProbe&&!['live','timer','reduced'].includes(session.rpcStatus);
    PulseLang.label($('rpcProbe'),session.rpcProbe?'Завершить тест':'Только текст на 60 секунд');
    const labels={timer:'Трек с таймером',testing:'Тест · только текст',reduced:'Только текст',paused:'Пауза',off:'Выключено',idle:'Жду музыку',metadata:'Жду сведения от VK',connecting:'Подключение',live:'Клиент Discord принял трек',timeout:'Нет ответа',rejected:'Запрос отклонён',missing:'Модуль недоступен',offline:'Нет соединения'};
    $('attempts').textContent=(session.rpcHistory||[]).map(line=>PulseLang.log(line.replace(/  (\w+) /,(_,k)=>'  '+PulseLang.t(labels[k]||k)+' '))).join('\n')||PulseLang.t('Подключений пока нет');
    $('islandError').hidden=!session.islandError;
    PulseLang.label($('islandError'),session.islandError||'');
    $('statsError').hidden=!session.statsError&&settings.statsEnabled;
    PulseLang.label($('statsError'),session.statsError?'Не удалось сохранить данные. Проверь свободное место в Chrome.':'Запись статистики выключена');
  }
  PulseMotion.cover($);
  PulseContext.watch((changes,area)=>{
    if(area==='session'){
      for(const k of ['nowTrack','rpcHistory','islandError','statsError','rpcProbe','rpcStatus'])if(changes[k])session[k]=changes[k].newValue;
      refresh();
    }
    if(area==='local'&&changes.statsEnabled){settings.statsEnabled=changes.statsEnabled.newValue;$('statsEnabled').checked=settings.statsEnabled;refresh()}
    if(area==='local'&&!$('stats').hidden&&Object.keys(changes).some(k=>k.startsWith('day:')||k==='recentTracks'))refreshStats(changes);
  });
  refresh();
  PulseStats($,glass,memory);
  document.addEventListener('pulse-language',()=>{
    refresh();
    if(!$('stats').hidden)refreshStats();
  });
};
