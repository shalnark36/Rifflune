importScripts('common.js','profiles.js','remote.js','listening.js','presence.js','smart.js');

// Один цикл обновления на все вкладки. Изображения кадров кэшируются по цвету темы.
const musicTabs=new Map();
let musicVolume=0,musicActive=false;
const frameCache=new Map();
const frameCount=24;
let logoPrefs={},accent,iconTimer,painting=false,pending=false,lastFrame,themeRevision=0;
function iconFrame(index){
  if(frameCache.has(index))return frameCache.get(index);
  const imageData={};
  for(const size of [16,20,24,32,40,48,64]){
    const canvas=new OffscreenCanvas(size,size);
    Pulse.toolbar(canvas,accent,index<0?null:index*2*Math.PI/frameCount,musicVolume,logoPrefs);
    imageData[size]=canvas.getContext('2d').getImageData(0,0,size,size);
  }
  frameCache.set(index,imageData);
  return imageData;
}
async function renderIcon(){
  if(!accent)return;
  if(painting){pending=true;return}
  const index=musicTabs.size&&logoPrefs.logoBeat!=='still'?Math.floor(Date.now()/100)%frameCount:-1;
  if(lastFrame===index)return;
  painting=true;lastFrame=index;
  try{await chrome.action.setIcon({imageData:iconFrame(index)})}
  catch(error){lastFrame=undefined;console.warn('Rifflune',error)}
  finally{
    painting=false;
    if(pending){pending=false;renderIcon()}
  }
}
async function recolor(){
  const rev=++themeRevision;
  const {theme,custom,themeColors,autoColor,...logo}=await chrome.storage.local.get(['theme','custom','themeColors','autoColor','logoBeat','logoShape','logoBars','barColor']);
  if(rev!==themeRevision)return;
  logoPrefs=logo;
  [accent]=Pulse.colors(theme,custom,themeColors,autoColor);
  frameCache.clear();
  lastFrame=undefined;
  await renderIcon();
}
// VK briefly pauses or empties the previous audio element while loading
// another track. Hold these snapshots per tab, before any UI receives them.
const playbackChanges=new Map();
function expectPlayback(tabId,command){
  const skip=command==='next_track'||command==='prev_track';
  if(!skip&&command!=='play_pause'&&command!=='smart_pause'&&command!=='smart_resume')return;
  const state=playbackChanges.get(tabId)||{};
  state.skip=skip;
  state.pause=command==='smart_pause'||command==='play_pause'&&musicTabs.has(tabId);
  state.until=Date.now()+(skip?1600:900);
  playbackChanges.set(tabId,state);
}
function musicState(tabId,playing,level=100,track=null,paused=false,closed=false){
  polls.delete(tabId);
  const state=playbackChanges.get(tabId)||{};
  const now=Date.now();
  const pending=state.pending;
  clearTimeout(pending?.timer);
  state.pending=null;
  const expected=state.until>now;
  const current=presence.track(tabId);
  const changed=track?.title&&current&&(track.fullId&&current.fullId?
    track.fullId!==current.fullId:track.title!==current.title||track.artist!==current.artist);
  const stopped=!track?.title||!playing;
  if(!closed&&stopped&&musicTabs.has(tabId)&&current&&!(expected&&!state.skip&&paused)){
    const nearEnd=track?.duration>0&&track.position>=track.duration-1;
    const transition=changed||nearEnd||track?.loading||!track?.title||!playing&&!paused;
    const since=pending?.since??now;
    // Repeated snapshots must not keep pushing the confirmation time back.
    const until=Math.max(pending?.until||0,since+(transition?1200:280),
      expected&&state.skip?state.until:0);
    const job=state.pending={since,until};
    playbackChanges.set(tabId,state);
    job.timer=setTimeout(()=>{
      if(state.pending!==job)return;
      playbackChanges.delete(tabId);
      publishPlayback(tabId,playing,level,track,paused);
    },Math.max(0,until-now));
    return;
  }
  if(closed||!expected||paused||(!state.skip&&!state.pause)||changed)playbackChanges.delete(tabId);
  publishPlayback(tabId,playing,level,track,paused);
}
function publishPlayback(tabId,playing,level,track,paused){
  const next=Number.isFinite(level)?Math.min(100,Math.max(0,Math.round(level))):100;
  if(playing)musicTabs.set(tabId,next);
  else musicTabs.delete(tabId);
  presence.update(tabId,track,paused);
  smart.update();
  const active=musicTabs.size>0;
  const volume=active?Math.max(...musicTabs.values()):0;
  if(volume===musicVolume && active===musicActive)return;
  musicActive=active;
  musicVolume=volume;
  lastFrame=undefined;
  frameCache.clear();
  if(volume>0 && iconTimer===undefined)iconTimer=setInterval(renderIcon,100);
  if(!volume){clearInterval(iconTimer);iconTimer=undefined}
  chrome.storage.session.set({musicPlaying:active,musicVolume:volume});
  renderIcon();
}
chrome.runtime.onMessage.addListener((message,sender)=>{
  if(message.type==='music-state' && sender.tab?.id!=null && sender.frameId===0 &&
    /^https:\/\/(?:[\w-]+\.)*vk\.(?:com|ru)\//i.test(sender.url||'')){
    musicState(sender.tab.id,message.playing===true,message.volume,message.track,message.paused);
  }
});
chrome.tabs.onRemoved.addListener(id=>musicState(id,false,0,null,false,true));
chrome.tabs.onUpdated.addListener((id,changes,tab)=>{
  if(changes.status==='loading'||changes.discarded)musicState(id,false,0,null,false,true);
  if(changes.status==='complete'||changes.audible!==undefined){
    if(changes.status==='complete'&&isVK(tab))resumeTab(tab).catch(console.warn);
    else if(musicTabs.has(id)||isVK(tab))checkTab(id).catch(console.warn);
  }
});
function isVK(tab){
  return !tab?.discarded&&/^https:\/\/(?:[\w-]+\.)*vk\.(?:com|ru)\//i.test(tab?.url||'');
}
// Ignore poll replies overtaken by a fresh media event or navigation.
const polls=new Map();
async function checkTab(id){
  const request={};
  polls.set(id,request);
  let reply;
  try{reply=await chrome.tabs.sendMessage(id,{type:'get-music-state'},{frameId:0})}
  catch{if(polls.get(id)===request)polls.delete(id);return false}
  if(polls.get(id)!==request)return true;
  polls.delete(id);
  if(typeof reply?.playing!=='boolean')return false;
  musicState(id,reply.playing,reply.volume,reply.track,reply.paused);
  return true;
}
// An extension reload leaves existing VK documents open, but disconnects
// their isolated listeners. A service-worker wakeup alone needs no injection.
const reconnects=new Map();
async function reconnect(tab){
  const id=tab.id;
  if(!isVK(tab)||await checkTab(id)||tab.status!=='complete')return;
  try{
    const [page]=await chrome.scripting.executeScript({
      target:{tabId:id},world:'MAIN',
      func:()=>/^https:\/\/(?:[\w-]+\.)*vk\.(?:com|ru)\//i.test(location.href)
        ? Boolean(window[Symbol.for('vk-pulse.media')]) : null
    });
    if(!page?.documentId||typeof page.result!=='boolean')return;
    // Pin both injections to the checked document even during navigation.
    const target={tabId:id,documentIds:[page.documentId]};
    if(!page.result)await chrome.scripting.executeScript({
      target,world:'MAIN',files:['vk/library.js','vk/player.js']
    });
    await chrome.scripting.executeScript({
      target,world:'ISOLATED',files:['vk/ads.js','vk/playback.js']
    });
    await checkTab(id);
  }catch(error){
    // Navigation or closing the tab can race with the two calls above.
    logPulse('Восстановление связи с VK · '+errorType(error));
  }
}
function resumeTab(tab){
  if(!reconnects.has(tab.id)){
    reconnects.set(tab.id,reconnect(tab).finally(()=>reconnects.delete(tab.id)));
  }
  return reconnects.get(tab.id);
}
async function resumeIcons(){
  const tabs=await chrome.tabs.query({url:chrome.runtime.getManifest().content_scripts[0].matches});
  await Promise.all(tabs.map(resumeTab));
  await chrome.storage.session.set({musicPlaying:musicTabs.size>0,musicVolume});
}
resumeIcons().catch(console.warn);
presence.configure().catch(console.warn);
// Seed only a new installation. Never overwrite an existing profile on reload.
chrome.runtime.onInstalled.addListener(async ({reason})=>{
  if(reason==='install'){
    const defaults={...RiffProfiles.defaults};
    // Keep the OS reduced motion preference until the user chooses a setting.
    delete defaults.uiMotion;
    if(!await chrome.permissions.contains(RiffProfiles.youtube))delete defaults.smartPause;
    const existing=await chrome.storage.local.get(Object.keys(defaults));
    for(const key of Object.keys(existing))delete defaults[key];
    await chrome.storage.local.set(defaults);
  }
  recolor();chrome.action.setBadgeText({text:''});chrome.action.setTitle({title:'Rifflune'})});
chrome.runtime.onStartup.addListener(recolor);
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && (changes.theme||changes.autoColor||changes.custom||changes.logoBeat||changes.logoBars||changes.barColor||changes.logoShape||changes.themeColors))recolor();
});
recolor().catch(console.warn);

function togglePanel(src,key,onlyOpen=false){
  if(!/^https:\/\/(?:[\w-]+\.)*vk\.(?:ru|com)\//i.test(location.href))return 'skipped';
  if(globalThis.vkPulseClose){
    if(onlyOpen)return 'opened';
    globalThis.vkPulseClose();
    return 'closed';
  }
  const host=document.createElement('div');
  host.style.cssText='all:initial!important;position:fixed!important;top:10px!important;right:12px!important;width:min(394px,calc(100vw - 24px))!important;max-height:calc(100dvh - 20px)!important;display:block!important;z-index:2147483647!important;overflow:visible!important;';
  const shadow=host.attachShadow({mode:'closed'});
  const frame=document.createElement('iframe');
  frame.title='Rifflune';
  frame.allow='clipboard-write';
  frame.style.cssText='display:block;width:100%;height:1px;max-height:calc(100dvh - 20px);border:none;background:transparent;border-radius:30px';
  frame.src=src+'#'+key;
  const shell=document.createElement('div');
  shell.style.cssText='opacity:0;transform-origin:92% 0;overflow:hidden;border-radius:30px;box-shadow:0 16px 55px #0006;backdrop-filter:blur(28px) saturate(165%)';
  shell.append(frame);
  shadow.append(shell);
  return new Promise(resolve=>{
    let speed=1,timer,ready=false,closing=false,motion=false,entrance;
    // The host belongs to the VK document, not the iframe. Clean it up even
    // when Chrome destroys the iframe before it can notify its parent.
    const monitor=setInterval(()=>{
      try{
        if(host.isConnected&&globalThis.chrome?.runtime?.id&&chrome.runtime.getURL(''))return;
      }catch{}
      close(true);
    },800);
    function sendLimit(){
      frame.contentWindow?.postMessage({event:'panel-limit',key,height:window.innerHeight-20},new URL(src).origin);
    }
    window.addEventListener('resize',sendLimit);
    function finish(){
      window.removeEventListener('resize',sendLimit);
      clearTimeout(timer);
      host.remove();
      if(globalThis.vkPulseClose===close)delete globalThis.vkPulseClose;
      resolve('closed');
    }
    function close(immediate=false){
      if(closing)return;
      closing=true;
      clearInterval(monitor);
      clearTimeout(timer);
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('keydown',escape,true);
      window.removeEventListener('message',received);
      window.removeEventListener('pagehide',close);
      if(immediate===true || !motion || !ready || document.hidden || !host.isConnected)return finish();
      const style=getComputedStyle(shell);
      const from={opacity:style.opacity,transform:style.transform};
      entrance?.cancel();
      const exit=shell.animate([from,{opacity:0,transform:'translate(6px,-10px) scale(.93)'}],
        {duration:165/speed,easing:'cubic-bezier(.4,0,.8,.55)',fill:'forwards'});
      exit.finished.then(finish,finish);
      timer=setTimeout(finish,450);
    }
    function outside(e){if(!e.composedPath().includes(host))close()}
    function escape(e){if(e.key==='Escape')close()}
    function received(e){
      if(e.source!==frame.contentWindow || e.origin!==new URL(src).origin || e.data?.key!==key)return;
      if(e.data.event==='invalidate')return close(true);
      motion=e.data.motion===true;
      speed=Math.min(2,Math.max(.5,e.data.speed||1));
      shell.style.borderRadius=frame.style.borderRadius=Math.max(0,Math.min(42,e.data.radius??30))+'px';
      const blur=e.data.blur===false?'none':'blur('+Math.min(40,Math.max(0,e.data.strength??28))+'px) saturate(165%)';
      if(shell.style.backdropFilter!==blur)shell.style.backdropFilter=blur;
      if(!motion)entrance?.cancel();
      if(e.data.event==='close')return close();
      if(e.data.event==='size' && e.data.height>0){
        clearTimeout(timer);
        frame.style.height=Math.ceil(e.data.height)+'px';
        if(ready)return;
        ready=true;
        sendLimit();
        shell.style.opacity='1';
        if(motion)entrance=shell.animate([
          {opacity:0,transform:'translate(6px,-12px) scale(.91)'},
          {opacity:1,transform:'translate(0,1px) scale(1.007)',offset:.74},
          {opacity:1,transform:'none'}
        ],{duration:320/speed,easing:'cubic-bezier(.18,.75,.24,1)'});
        resolve('opened');
      }
    }
    globalThis.vkPulseClose=close;
    window.addEventListener('message',received);
    window.addEventListener('pagehide',close);
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('keydown',escape,true);
    timer=setTimeout(()=>{resolve('fallback');close()},3500);
    document.documentElement.append(host);
  });
}
// Route toolbar clicks to VK only. Never inject the player into the source tab.
async function playerTab(source){
  if(isVK(source))return source;
  const tabs=await chrome.tabs.query({url:chrome.runtime.getManifest().content_scripts[0].matches});
  const candidates=tabs.filter(t=>isVK(t)&&!!t.incognito===!!source.incognito);
  if(!candidates.length)return chrome.tabs.create({windowId:source.windowId,url:'https://vk.ru/audio',active:true});
  const {lastPlayer}=await chrome.storage.local.get('lastPlayer');
  const rank=t=>16*Number(musicTabs.has(t.id))+8*Number(!!t.audible)+4*Number(t.id===lastPlayer)+
    2*Number(t.windowId===source.windowId)+Number(/\/audios?(?:\d|\/|\?|$)/.test(t.url));
  const [tab]=candidates.sort((a,b)=>rank(b)-rank(a)||(b.lastAccessed||0)-(a.lastAccessed||0));
  const selected=await chrome.tabs.update(tab.id,{active:true});
  if(tab.windowId!==source.windowId){
    const win=await chrome.windows.get(tab.windowId);
    if(win.state==='minimized')await chrome.windows.update(tab.windowId,{state:'normal'});
    await chrome.windows.update(tab.windowId,{focused:true});
  }
  return selected;
}
async function openPlayer(source){
  const selected=await playerTab(source);
  const id=selected.id;
  for(let n=0;n<80;n++){
    const tab=await chrome.tabs.get(id);
    if(!tab.active||tab.discarded||tab.url&&tab.url!=='about:blank'&&!isVK(tab))return;
    if(isVK(tab)&&tab.status==='complete'){
      const key=crypto.randomUUID();
      try{
        await chrome.storage.session.set({[key]:Date.now()});
        const [frame]=await chrome.scripting.executeScript({target:{tabId:id},func:togglePanel,
          args:[chrome.runtime.getURL('ui/popup.html'),key,source.id!==id]});
        if(frame?.result==='fallback')logPulse('Панель VK не ответила');
      }finally{await chrome.storage.session.remove(key)}
      return;
    }
    await new Promise(resolve=>setTimeout(resolve,150));
  }
}
let openingPanel=false;
chrome.action.onClicked.addListener(async tab=>{
  if(openingPanel)return;
  openingPanel=true;
  try{await openPlayer(tab)}
  catch(error){logPulse('Открытие панели VK · '+errorType(error))}
  finally{openingPanel=false}
});

let journal=Promise.resolve();
function logPulse(text){
  journal=journal.catch(()=>{}).then(async()=>{
    const {developer}=await chrome.storage.local.get('developer');
    if(!developer)return;
    const {events=[]}=await chrome.storage.session.get('events');
    const stamp=new Date().toLocaleTimeString('ru-RU',{hour12:false});
    await chrome.storage.session.set({events:[...events,stamp+'  '+text.slice(0,900)].slice(-100)});
  });
  return journal;
}
function errorType(error){
  if(/access contents|cannot access/i.test(error?.message))return 'Нет доступа к вкладке';
  if(/no tab|frame.*removed/i.test(error?.message))return 'Вкладка закрыта';
  return ['TypeError','RangeError','ReferenceError','SyntaxError','SecurityError','NotAllowedError'].includes(error?.name)?error.name:'Ошибка';
}
self.addEventListener('error',e=>logPulse('Фоновый скрипт · '+errorType(e.error)+' · строка '+e.lineno));
self.addEventListener('unhandledrejection',e=>logPulse('Фоновая задача · '+errorType(e.reason)));
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.url?.split('#')[0]!==chrome.runtime.getURL('ui/popup.html'))return;
  if(msg.type==='dev-log' && typeof msg.text==='string')logPulse('Панель · '+msg.text.slice(0,130));
  if(msg.type==='probe'){
    (async()=>{
      const keys=await chrome.commands.getAll();
      const add=keys.find(k=>k.name==='6_add_track');
      await logPulse('Проверка без добавления · '+(add?.shortcut || 'Клавиша не назначена'));
      await dispatch('probe');
    })().then(()=>reply(true)).catch(e=>{logPulse('Проверка · '+errorType(e));reply(false)});
    return true;
  }
});
async function syncAds(){
  const {blockAds}=await chrome.storage.local.get({blockAds:true});
  await chrome.declarativeNetRequest.updateEnabledRulesets(blockAds ?
    {enableRulesetIds:['ads']} : {disableRulesetIds:['ads']});
}
chrome.runtime.onInstalled.addListener(syncAds);
chrome.runtime.onStartup.addListener(syncAds);
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && changes.blockAds) syncAds();
});

// Последовательная обработка сохраняет каждый шаг при удержании клавиши.
let queue = Promise.resolve();
let lastToggle=0,lastLibraryKey;
const adding=new Set();
function runShortcut(name,tab){
  if(name==="8_toggle_player")return windowsPlayer.toggleFloating();
  if(name==="7_toggle_focus")return focusShortcut(tab);
  logPulse('Получена команда · '+name);
  enqueueCommand(name.replace(/^\d+_/,''),undefined,['6_add_track','9_seek_backward','10_seek_forward'].includes(name)?windowsPlayer.target():undefined);
}
chrome.commands.onCommand.addListener(runShortcut);
function enqueueCommand(command,position,targetId,expected){
  if(['play_pause','prev_track','next_track'].includes(command))smart.manual();
  const add=command==='add_track';
  const songKey=add?(expected||presence.key(targetId)||'unknown'):null;
  if(add){
    const now=Date.now(),repeat=lastLibraryKey===songKey&&now-lastToggle<650;
    lastToggle=now;lastLibraryKey=songKey;
    if(adding.has(songKey)||repeat){logPulse('Быстрый повтор пропущен');return}
    adding.add(songKey);
  }
  queue = queue.then(() => dispatch(command,position,targetId,expected))
    .catch(error => logPulse('Команда · '+errorType(error))).finally(()=>{if(add)adding.delete(songKey)});
  return queue;
}

async function dispatch(command,position,targetId,expected) {
  if(command==='seek'&&!Number.isFinite(position))return;
  const [{volumeStep, seekStep, lastPlayer,developer}, tabs] = await Promise.all([
    chrome.storage.local.get({volumeStep: 5, seekStep: 5, lastPlayer: -1, developer:false}),
    chrome.tabs.query({url: chrome.runtime.getManifest().content_scripts[0].matches})
  ]);
  const relativeSeek=command==='seek_backward'||command==='seek_forward';
  const step = relativeSeek ? (Number.isInteger(seekStep)&&seekStep>=1&&seekStep<=60?seekStep:5)
    : Number.isInteger(volumeStep) && volumeStep >= 1 && volumeStep <= 20 ? volumeStep : 5;
  const score = tab => (tab.audible ? 8 : 0) + (tab.id === lastPlayer ? 4 : 0)
    + (tab.active ? 2 : 0) + Number(new URL(tab.url).hostname.endsWith('.ru'));
  const candidates = tabs.filter(t => t.url && !t.discarded&&(targetId==null||t.id===targetId)).sort((a,b) => score(b) - score(a));
  if(developer)logPulse(command+' · вкладок VK: '+candidates.length);
  for (const tab of candidates) {
    let result;
    const trackKey=command==='add_track'||relativeSeek?presence.key(tab.id):null;
    expectPlayback(tab.id,command);
    try {
      [{result}] = await chrome.scripting.executeScript({
        target: {tabId: tab.id}, world: 'MAIN', func: control, args: expected?[command,step,developer,position??null,expected]:['seek','volume'].includes(command)?[command,step,developer,position]:[command,step,developer]
      });
    } catch (error) {
      logPulse(command+' · выполнение скрипта · '+errorType(error));
      continue;
    }
    if(relativeSeek&&result?.code==='ok'){
      windowsPlayer.seek(tab.id,trackKey,command,step,result.seek);
      if(!developer)result=result.code;
    }
    if(developer){
      const detail=result?.detail || '';
      result=result?.code;
      if(developer)await logPulse(command+' · '+(tab.audible?'звук':tab.active?'активная':'фоновая')+' · '+(result||'нет ответа')+'\n'+detail);
    }
    if(command.startsWith('smart_'))return result==='ok';
    if(command==='probe'){
      if(result==='missing')continue;
      return;
    }
    if(command==='add_track'&&['added','removed'].includes(result)){
      windowsPlayer.library?.(expected||trackKey,result==='added');
      presence.confirm(tab.id,expected||trackKey,result==='added');
      result='ok';
    }
    if (result === 'ok') {
      if (lastPlayer !== tab.id) await chrome.storage.local.set({lastPlayer: tab.id});
      await chrome.action.setBadgeText({text: ''});
      await chrome.action.setTitle({title: 'Rifflune'});
      return;
    }
    if(result==='unconfirmed' || result==='no-add'){
      await chrome.action.setBadgeText({text:''});
      await chrome.action.setTitle({title:result==='unconfirmed'?'VK не подтвердил изменение. Проверьте «Мою музыку».':'Откройте список с текущим треком в VK и повторите команду.'});
      return;
    }
    if (result === 'failed' || tab.audible) break;
  }
  if(command.startsWith('smart_'))return false;
  if(command==='probe')return;
  await chrome.action.setBadgeText({text: '!'});
  await chrome.action.setTitle({title: candidates.length ?
    'Rifflune • Команда недоступна. Обновите вкладку VK.' : 'Rifflune • Откройте VK и запустите трек'});
}

// Функция выполняется в контексте самой страницы, без замыканий.
async function control(command,step,dev=false,position,expected) {
  const notes=[];
  const trace=s=>{if(dev)notes.push(s)};
  let code,seek=null;
  try {code=await run()}catch(error){
    code='failed';
    trace('Исключение · '+(['TypeError','ReferenceError','SyntaxError','RangeError'].includes(error.name)?error.name:'Error'));
  }
  return dev||seek?{code,seek,detail:notes.join(' · ')}:code;
  async function run(){
  const safe = fn => {try {return fn()} catch {}};
  const p = safe(()=>window[Symbol.for('vk-pulse.library')]?.current().p) || safe(()=>window.getAudioPlayer()) || window.ap;
  const read = key => safe(()=>typeof p?.[key]==='function' ? p[key]() : p?.[key]);
  const all = (sel,root=document)=>Array.from(root.querySelectorAll(sel));
  const first = sel=>document.querySelector(sel);
  const recent = window[Symbol.for('vk-pulse.media')]?.media;
  const audio = recent&&!recent.ended?recent:all('audio').find(a=>!a.paused && !a.ended)||recent;
  const current = read('getCurrentAudio') || p?._currentAudio;
  if(command==='seek'||command==='seek_backward'||command==='seek_forward'){
    // Read the live playhead inside the serialized command, including on pause.
    const delta=command==='seek'?0:command==='seek_forward'?step:-step;
    const length=[read('getDuration'),current?.duration,current?.[5]].map(Number).find(v=>v>0&&v<=86400);
    const mediaLength=audio?.duration;
    const validMedia=Number.isFinite(mediaLength)&&mediaLength>0&&!audio.ended;
    const api=length&&typeof p?.setCurrentProgress==='function';
    // A segment can have its own shorter timeline. Seek in full-track units then.
    if(validMedia&&(!api||Math.abs(mediaLength-length)<2)){
      const from=audio.currentTime;
      const target=delta?from+delta:position;
      if(!Number.isFinite(target))return 'missing';
      const dest=Math.max(0,Math.min(target,mediaLength-.05));
      if(delta)seek={position:dest,duration:mediaLength,change:dest-from};
      audio.currentTime=dest;
      return 'ok';
    }
    if(!api)return 'missing';
    let target=position;
    if(delta){
      const progress=read('getCurrentProgress'),seconds=read('getCurrentTime');
      const from=Number.isFinite(progress)&&progress>=0&&progress<=1?progress*length:
        Number.isFinite(seconds)?seconds:progress;
      if(!Number.isFinite(from)||from<0||from>length)return 'missing';
      target=from+delta;
    }
    if(!Number.isFinite(target))return 'missing';
    const dest=Math.max(0,Math.min(target,length-.05));
    if(p.setCurrentProgress(dest/length)===false)return 'failed';
    if(delta)seek={position:dest,duration:length,change:dest-(target-delta)};
    return 'ok';
  }
  const roots = all('.top_audio_player,.audio_page_player,.audio_layer_player,.audio_page_player_wrap,[class*="AudioPlayer__controls"],[class*="AudioPlayerControls"],[class*="MusicPlayerControls"],[class*="AudioPlayerSnippet"],[class*="AudioPlayerMini"],[class*="AudioPlayerBar"],[class*="PlayerControls__"],[data-testid="music_player"],[class*="MusicPlayer__controls"],[data-testid="audio_player"],[class*="AudioPlayerHeader"],[class*="AudioPlayerBlock"],[class*="TopAudioPlayer"]');
  const label = el=>['aria-label','title','data-title','data-tooltip-text','data-testid'].map(k=>el.getAttribute(k)||'').join(' ')+' '+el.textContent.trim().slice(0,70);
  const controls = roots.flatMap(r=>all('button,[role=button],[aria-label],[data-testid]',r));
  const find = (re,list=controls)=>list.find(el=>re.test(label(el)));
  const click = el=>{el.click();return 'ok'};
  const playing = read('isPlaying') ?? (audio ? !audio.paused : undefined);
  trace('API '+(p?'есть':'нет')+' · трек '+(current?'есть':'нет')+' · аудио '+(audio?'есть':'нет')+' · панелей '+roots.length);
  if (command!=='probe' && command!=='add_track' && !audio && !current && !playing && !roots.length && typeof p?.getCurrentAudio==='function'
      && !first('.top_audio_player_title,.audio_page_player_title,.top_audio_player_play,.audio_page_player_play')) return 'missing';
  try {
    if(command==='vol_up'||command==='vol_down'||command==='volume'){
      const slider=first('.top_audio_player_volume [aria-valuenow],.audio_page_player_volume [aria-valuenow],[role="slider"][aria-label*="громк" i],input[type=range][aria-label*="громк" i]');
      const fill=first('.top_audio_player_volume .slider_amount,.audio_page_player_volume .slider_amount,.audio_page_player_volume .slider_amount_wrap .slider_amount');
      let shown;
      if(slider){
        const val=Number(slider.getAttribute('aria-valuenow') ?? slider.value);
        const max=Number(slider.getAttribute('aria-valuemax') || slider.max || 100);
        if(Number.isFinite(val) && max>0) shown=val/max;
      } else if(fill?.style.width.endsWith('%')) shown=parseFloat(fill.style.width)/100;
      const api=typeof p?.setVolume==='function';
      const raw=[read('getVolume'),p?._userVolume,p?.volume,audio?.volume].find(Number.isFinite);
      const muted=read('isMuted')===true || p?._muted===true || p?.muted===true || audio?.muted || audio?.volume===0 || raw===0;
      if(!api && !audio) return 'missing';
      // Шаг применяется к шкале интерфейса. Амплитуда VK меняется нелинейно.
      let power=2.2;
      if(shown>0 && shown<0.98 && raw>0 && raw<1){
        const measured=Math.log(raw)/Math.log(shown);
        if(measured>=0.9 && measured<=4) power=measured;
      }
      const mediaState=window[Symbol.for('vk-pulse.media')];
      const saved=mediaState?.lastLevel;
      const level=(audio?.paused||mediaState?.resume?.until>Date.now())&&Number.isInteger(saved)?saved:muted?0:Math.round(100*(shown??Math.pow(raw,1/power)));
      if(!Number.isFinite(level)) return 'missing';
      const target=Math.min(100,Math.max(0,command==='volume'?Math.round(position):level+(command==='vol_up'?step:-step)));
      if(target===level&&!(target===0&&audio?.paused&&raw>0))return 'ok';
      const set=async n=>{
        const amplitude=(n/100)**power;
        if(api) await p.setVolume(amplitude);
        else audio.volume=amplitude;
      };
      await set(target);
      if(target>0 && muted){
        if(audio && (audio.muted || audio.volume===0)){audio.volume=(target/100)**power;audio.muted=false}
        if(read('isMuted')===true || p?._muted===true || p?.muted===true){
          const restore=p.unmute ?? p.unMute ?? p.toggleMute;
          if(typeof restore==='function'){await restore.call(p);await set(target)}
        }
      }
      // Учитываем варианты плеера с другой кривой по обратной связи ползунка.
      if(api && fill && target>0 && target<100 && fill.style.width.endsWith('%')){
        const actual=parseFloat(fill.style.width)/100;
        if(actual>0 && actual<1 && actual!==shown && Math.round(actual*100)!==target){
          const adjusted=power*Math.log(target/100)/Math.log(actual);
          if(adjusted>=0.9 && adjusted<=4){power=adjusted;await set(target)}
        }
      }
      if(mediaState){
        mediaState.resume=null;mediaState.fadeAt=0;mediaState.lastLevel=target;mediaState.explicitZero=target===0;
        mediaState.requested={level:target,until:Date.now()+320};
      }
      document.dispatchEvent(new Event('vkpulse:refresh'));
      return 'ok';
    }
    if(command==='add_track'||command==='probe'){
      const library=window[Symbol.for('vk-pulse.library')];
      if(!library){trace('Обнови вкладку VK');return 'no-add'}
      return library.toggle(command==='probe',expected,trace);
    }
    if(command==='smart_pause'||command==='smart_resume'){
      const lib=window[Symbol.for('vk-pulse.library')];
      if(!expected||lib?.current().key!==expected||!audio||audio.ended)return 'stale';
      if(command==='smart_pause'?audio.paused:!audio.paused)return 'stale';
      const action=command==='smart_pause'?'pause':'play';
      if(typeof p?.[action]==='function'){
        if(await p[action]()===false)return 'failed';
      }else await audio[action]();
      return 'ok';
    }
    const [selector,re,methods]={
      play_pause:['.top_audio_player_play,.audio_page_player_play,.audio_page_player_ctrl_play,.audio_layer_player_play,.top_audio_player_btn_play,[data-testid="music_player_play"],[data-testid="audio_player_play"],[data-testid="audio_player_pause"]',/пауза|приостановить|продолжить воспроизведение|воспроизвести|\bplay\b|\bpause\b/i,['togglePlayPause','togglePause','playPause','togglePlay','playpause']],
      prev_track:['.top_audio_player_prev,.audio_page_player_prev,[data-testid="audio_player_prev"]',/предыдущий трек|previous track/i,['playPrev','prev','previous']],
      next_track:['.top_audio_player_next,.audio_page_player_next,[data-testid="audio_player_next"]',/следующий трек|next track/i,['playNext','next']]
    }[command];
    if(command==='play_pause' && typeof playing==='boolean'){
      const action=playing?'pause':'play';
      if(typeof p?.[action]==='function' && (playing || current || audio)){
        try{if(await p[action]()!==false)return 'ok'}catch{}
      }
    }
    const button=first(selector)||find(re);
    if(button)return click(button);
    if(command==='play_pause' && playing===false && typeof p?.resume==='function'){
      if(await p.resume()!==false)return 'ok';
    }
    for(const key of methods)if(typeof p?.[key]==='function'){
      try{if(await p[key]()!==false)return 'ok'}catch{}
    }
    if(command==='play_pause' && audio){
      if(audio.paused)await audio.play();else audio.pause();
      return 'ok';
    }
    return 'missing';
  }catch(error){throw error}
  }
}
