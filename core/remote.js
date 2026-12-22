// Управление из панели и двух окон Windows. События сайта не принимаются.
const windowsPlayer=(()=>{
  let port,lastSong='',lastPaused=false,track,signature='',hide,ready=false;
  let focusOn=false,eqOn=false,eqError=false;
  const settings={islandBrowser:false,islandSeek:true,islandTrack:true,islandLibrary:true,islandFocus:true,artGlint:true,dynamicLight:false,colorFade:true,glassDepth:100,reflection:100,refraction:100,cutoff:800,hideButtons:false,autoColor:false,islandVolume:true,photoTint:35,volumeStep:5,eqBands:[0,0,0,0,0,0,0,0],language:"ru",floatSize:100,iconMotion:true,islandEnabled:true,islandDuration:3,islandBottom:false,glassBlur:true,strength:14,animatedCover:true,islandPause:true,
    islandSize:100,islandBars:8,motion:true,themeMotion:{},backgroundSpeed:100,eco:false,theme:'Лагуна',themeColors:{},speed:100,radius:30,windowFrame:true,uiMotion:true,transparency:8};
  let floating=false,noticeUntil=0,artKey='',artPromise;
  async function artwork(urls){
    for(const url of urls){
      let bitmap;
      try{
        const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4500)});
        if(!response.ok||Number(response.headers.get('content-length'))>6000000)continue;
        const blob=await response.blob();
        if(blob.size>6000000||!/^image\/(jpeg|webp|png|avif|gif)/i.test(blob.type))continue;
        bitmap=await createImageBitmap(blob,{resizeWidth:240,resizeHeight:240,resizeQuality:'high'});
        const canvas=new OffscreenCanvas(240,240);
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(bitmap,0,0);
        const palette=Pulse.coverPalette(ctx.getImageData(0,0,240,240).data);
        const png=await canvas.convertToBlob({type:'image/png'});
        const arr=new Uint8Array(await png.arrayBuffer());
        let binary='';
        for(let i=0;i<arr.length;i+=8192)binary+=String.fromCharCode(...arr.subarray(i,i+8192));
        return {image:btoa(binary),palette};
      }catch{}finally{bitmap?.close()}
    }
    return '';
  }
  const adaptive='По обложке';
  let paletteKey,artFailed=0,paletteRevision=0,paletteTimer;
  function loadArt(urls){
    const key=JSON.stringify(urls);
    if(artKey!==key||artFailed&&Date.now()-artFailed>30000){
      artKey=key;artFailed=0;
      artPromise=artwork(urls).then(result=>{
        if(!result&&artKey===key){artFailed=Date.now();paletteKey=null}
        return result;
      });
    }
    return artPromise;
  }
  const artUrls=()=>track?.covers?.length?track.covers:track?.cover?[track.cover]:[];
  function applyPalette(colors){
    Pulse.setCover(colors);
    chrome.storage.session.set({coverPalette:colors});
    if(typeof recolor==='function')recolor();
    if(floating)show(true);
    if(noticeUntil>Date.now())show(false,previewing,noticeLevel,true);
  }
  function syncPalette(){
    if(!settings.dynamicLight&&!settings.autoColor&&settings.theme!==adaptive){
      if(paletteKey!=null||Pulse.hasCover?.()){
        ++paletteRevision;
        clearTimeout(paletteTimer);
        paletteKey=null;Pulse.setCover(null);
        chrome.storage.session.remove('coverPalette');
      }
      return;
    }
    const urls=artUrls(),key=JSON.stringify(urls);
    if(paletteKey===key||artFailed&&artKey===key&&Date.now()-artFailed<30000)return;
    const revision=++paletteRevision;
    clearTimeout(paletteTimer);
    paletteKey=key;
    if(!urls.length){applyPalette(null);return}
    // Match the cover crossfade. A stalled image must not leave the previous
    // song's colours on the new track or overwrite a later successful load.
    if(Pulse.hasCover())paletteTimer=setTimeout(()=>{
      if(revision===paletteRevision)applyPalette(null);
    },420);
    loadArt(urls).then(result=>{
      if(revision!==paletteRevision)return;
      clearTimeout(paletteTimer);
      applyPalette(result?.palette||null);
    });
  }
  let sentTo=null,version=0;
  async function sendBackground(dest){
    if(sentTo===dest||!dest)return;
    sentTo=dest;
    const rev=++version;
    try{
      const {backgroundImage}=await chrome.storage.local.get('backgroundImage');
      let photo=backgroundImage;
      if(photo==='gif'){
        const blob=await new Promise((resolve,reject)=>{
          const db=indexedDB.open('vk-pulse-backgrounds',1);
          db.onerror=()=>reject(db.error);
          db.onsuccess=()=>{
            const conn=db.result;
            if(!conn.objectStoreNames.contains('images')){conn.close();return resolve(null)}
            const op=conn.transaction('images').objectStore('images').get('gif');
            op.onsuccess=()=>{conn.close();resolve(op.result)};
            op.onerror=()=>{conn.close();reject(op.error)};
          };
        });
        if(blob){
          const bytes=new Uint8Array(await blob.arrayBuffer());
          let body='';
          for(let i=0;i<bytes.length;i+=24576)body+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
          photo='data:image/gif;base64,'+body;
        }
      }
      if(!/^data:image\/(gif|jpeg|png|webp);base64,/i.test(photo||''))photo='';
      const length=196608;
      for(let i=0;i<Math.max(1,photo.length);i+=length){
        if(rev!==version||port!==dest)return;
        dest.postMessage({photo:true,reset:i===0,part:photo.slice(i,i+length),end:i+length>=photo.length});
        if(i+length<photo.length)await new Promise(r=>setTimeout(r,4));
      }
    }catch{sentTo=null}
  }

  const deliveredArt=new Map();
  function close(){
    clearTimeout(hide);
    const p=port;port=null;p?.disconnect();
  }
  function toggle(value){
    floating=value;
    chrome.storage.session.set({floating:value});
    syncFilter();
    if(value){show(true);resumeBeat().catch(()=>{})}
    else if(port)port.postMessage({closeFloat:true});
  }
  const blocked=()=>foreground&&!settings.islandBrowser;
  let foreground=true,minimized=false,previewing=false,rev=0;
  async function refreshWindow(){
    const token=++rev;
    try{
      const [wins,tab]=await Promise.all([chrome.windows.getAll(),track?.tab!=null?chrome.tabs.get(track.tab).catch(()=>null):null]);
      if(token!==rev)return;
      foreground=wins.some(w=>w.focused&&w.state!=='minimized');
      const was=minimized;
      minimized=tab?wins.some(w=>w.id===tab.windowId&&w.state==='minimized'):wins.length>0&&wins.every(w=>w.state==='minimized');
      if(blocked()&&!previewing&&noticeUntil>Date.now()){port?.postMessage({hideIsland:true});noticeUntil=0}
      if(was!==minimized&&port&&noticeUntil>Date.now())port.postMessage({rate:true,fps:settings.eco&&minimized?12:60});
    }catch{foreground=true}
  }
  async function notify(song,paused,event){
    await refreshWindow();
    if(blocked()||!settings.islandEnabled||!settings[event]||lastSong!==song||lastPaused!==paused)return;
    if(event==='islandPause'){
      feedback={kind:paused?'pause':'play',key:track.key,id:++feedbackId};
      show(false,false,null,true);
    }else show();
  }
  let feedback=null,feedbackId=0,previousLibrary,previousKey,requestId=0;
  const isFocus=kind=>kind==='focus'||kind==='focus-off';
  const allowed=kind=>settings.islandEnabled&&(kind==='play'||kind==='pause'?settings.islandPause:kind==='seek'?settings.islandSeek:isFocus(kind)?settings.islandFocus:settings.islandLibrary);
  async function signal(kind,key,extra){
    if(!ready||!allowed(kind))return;
    const id=++requestId;
    await refreshWindow();
    if(id!==requestId||blocked()||!allowed(kind))return;
    if(key&&key!==track?.key||kind==='seek'&&extra?.tab!==track?.tab)return;
    feedback={kind,key,id:++feedbackId,hz:settings.cutoff,...extra};
    show(false,false,null,true);
  }
  function seek(tab,key,command,step,point){
    if(!key||tab!==track?.tab||key!==track.key||!point)return;
    const {position,duration,change}=point;
    if(!Number.isFinite(duration)||duration<=0||duration>86400||!Number.isFinite(position)||
       position<0||position>duration||!Number.isFinite(change)||Math.abs(change)<.001)return;
    const forward=command==='seek_forward';
    if(forward!==(change>0))return;
    signal('seek',key,{tab,forward,seconds:Math.min(step,Math.abs(change)),position,duration});
  }
  function library(key,added){
    if(!key||key!==track?.key||typeof added!=='boolean')return;
    if(previousKey===key&&previousLibrary===added)return;
    previousKey=key;previousLibrary=added;
    signal(added?'added':'removed',key);
  }
  let noticeLevel=null,levelTimer,volumeRevision=0;
  // Match echoes from the WebView's exact volume commands. A subsequent
  // hardware shortcut or a change on the VK page still gets its own HUD.
  const localLevels=new Map();
  function localVolume(level){
    if(!track||!Number.isInteger(level)||level<0||level>100)return;
    const now=Date.now();
    for(const [n,v] of localLevels)if(v.until<now)localLevels.delete(n);
    localLevels.set(level,{tab:track.tab,key:track.key,until:now+1500});
    clearTimeout(levelTimer);levelTimer=null;volumeRevision++;
    if(noticeLevel!==null&&noticeUntil>now){
      port?.postMessage({hideIsland:true});noticeUntil=0;noticeLevel=null;
    }
  }
  function volumeChanged(t){
    const local=localLevels.get(t.volume);
    localLevels.delete(t.volume);
    if(local&&local.tab===t.tab&&local.key===t.key&&Date.now()<local.until)return;
    if(levelTimer)return;
    const revision=++volumeRevision;
    levelTimer=setTimeout(async()=>{
      levelTimer=null;
      await refreshWindow();
      if(revision===volumeRevision&&track?.tab===t.tab&&track?.key===t.key&&Number.isInteger(track.volume)&&track.paused===t.paused&&settings.islandEnabled&&settings.islandVolume&&!blocked())
        show(false,false,track.volume);
    },65);
  }
  function show(pin=false,preview=false,level=null,retain=false){
    if(!pin&&!preview&&blocked())return;
    if(!pin&&!retain)feedback=null;
    if(!pin&&feedback&&!isFocus(feedback.kind)&&feedback.key!==track?.key)feedback=null;
    if(!pin){previewing=preview;noticeLevel=level}
    if(!track&&!preview&&!pin&&!feedback)return;
    const t=track||{title:preview?'Rifflune':'Включи музыку в VK',artist:preview?'Предпросмотр':'Ожидание трека',paused:true};
    const [color,b,c]=Pulse.colors(settings.theme,null,settings.themeColors,settings.autoColor);
    const name=settings.theme===adaptive?'Туман':Pulse.old[settings.theme]||settings.theme;
    const payload={feedback:pin?null:feedback,islandBars:settings.islandBars,
      cutoff:settings.cutoff,artGlint:settings.artGlint,
      glassDepth:settings.glassDepth,reflectionPower:settings.reflection,refraction:settings.refraction,
      colorFade:settings.colorFade,dynamicLight:settings.dynamicLight,
      artAccent:settings.dynamicLight&&Pulse.hasCover?.()?Pulse.palettes[adaptive][0]:null,
      hideButtons:pin&&settings.hideButtons,photoTint:settings.photoTint,volumeStep:settings.volumeStep,focusOn,eqOn,eqError,eqBands:settings.eqBands,language:settings.language,empty:!track,island:true,pin,preview,key:t.key,volume:t.volume,added:t.added,theme:name,background:settings.themeMotion[name]??settings.motion,
      custom:(settings.autoColor||settings.theme===adaptive)||!!settings.themeColors[name],blur:settings.glassBlur,strength:settings.strength,tilt:settings.animatedCover,
      fps:!pin&&settings.eco&&minimized?12:60,backgroundSpeed:settings.backgroundSpeed??100,title:t.title,artist:t.artist||'VK Музыка',color,b,c,
      cover:t.cover||'',frame:settings.windowFrame!==false,motion:!!settings.uiMotion,
      paused:!!t.paused&&!preview,start:t.start||0,duration:t.duration||0,position:t.position||0,
      volumeNotice:level,seconds:level===null?settings.islandDuration:1.35,bottom:settings.islandBottom,iconMotion:settings.iconMotion,size:pin?settings.floatSize:settings.islandSize,
      speed:settings.speed,radius:settings.radius,transparency:settings.transparency};
    if(!port){
      deliveredArt.clear();
      const p=port=chrome.runtime.connectNative('ru.vkpulse.discord');
      let shown=false,renderError=false;
      p.onDisconnect.addListener(()=>{
        const error=chrome.runtime.lastError;
        if(port!==p)return;
        port=null;
        if(!renderError&&(error||!shown))chrome.storage.session.set({islandError:/forbidden/i.test(error?.message||'')?'ID расширения не совпадает. Запусти Rifflune Setup.cmd и вставь ID из chrome://extensions.':'Нет связи с модулем Windows. Закрой браузеры и запусти Rifflune Setup.cmd из папки расширения.'});
        if(floating)toggle(false);
      });
      p.onMessage.addListener(m=>{
        if(port!==p)return;
        if(m.status==='render-error'){
          renderError=true;
          chrome.storage.session.set({islandError:'Ошибка WebView2. Проверь Microsoft Edge WebView2 Runtime и повтори установку модуля.'});
        }
        if(m.status==='shown'){shown=true;renderError=false;chrome.storage.session.set({islandError:''})}
        if(m.status==='closed'){floating=false;syncFilter();chrome.storage.session.set({floating:false});if(!settings.islandEnabled)close()}
        if(m.command&&floating){
          if(m.command==='compact'&&typeof m.active==='boolean'){
            chrome.storage.local.set({hideButtons:m.active}).catch(()=>show(true));
            return;
          }
          if(m.command==='focus-toggle'){focusShortcut(null,m.active).then(()=>show(true));return}
          if(m.command==='volume')localVolume(m.position);
          remoteCommand(m);
        }
      });
    }
    clearTimeout(hide);
    const opening=!pin&&noticeUntil<=Date.now();
    if(!pin)noticeUntil=Date.now()+payload.seconds*1000;
    if(opening)syncFilter();
    port.postMessage(payload);
    sendBackground(port);
    const token=JSON.stringify([t.key,payload.cover]);
    if(!payload.cover)deliveredArt.delete(pin);
    if(payload.cover&&deliveredArt.get(pin)!==token){
      const p=port,src=payload.cover;
      const urls=t.covers?.length?t.covers:[src];
      loadArt(urls).then(result=>{
        if(p!==port||!result||track?.key!==t.key||track?.cover!==src||deliveredArt.get(pin)===token)return;
        deliveredArt.set(pin,token);
        p.postMessage({art:true,pin,key:t.key,cover:src,image:result.image});
      }).catch(()=>{});
    }
    if(!floating)hide=setTimeout(close,300000);
  }
  function update(t){
    const tabChanged=track?.tab!==t?.tab;
    if(tabChanged||track?.key!==t?.key||track?.paused!==t?.paused){
      localLevels.clear();clearTimeout(levelTimer);levelTimer=null;volumeRevision++;
    }
    if(ready&&settings.islandEnabled&&settings.islandVolume&&track&&t&&track.key===t.key&&track.paused===t.paused&&
       Number.isInteger(track.volume)&&Number.isInteger(t.volume)&&track.volume!==t.volume)volumeChanged(t);
    if(t&&track?.key===t.key&&!tabChanged&&typeof previousLibrary==='boolean')library(t.key,t.added);
    else {previousKey=t?.key;previousLibrary=t?.added}
    track=t;
    if(tabChanged)refreshWindow();
    if(!ready)return;
    syncPalette();
    const song=t?JSON.stringify([t.fullId,t.title,t.artist]):'';
    const pause=!!t?.paused;
    const event=song!==lastSong?(!pause&&'islandTrack'):(pause!==lastPaused&&'islandPause');
    if(song&&settings.islandEnabled&&event&&settings[event]){
      notify(song,pause,event);
    }else if(port&&!previewing&&noticeUntil>Date.now()&&song!==lastSong&&!settings.islandTrack&&!isFocus(feedback?.kind)&&noticeLevel===null){
      // Never leave the previous song visible when track alerts are disabled.
      port.postMessage({hideIsland:true});noticeUntil=0;feedback=null;
    }else if(port&&!previewing&&noticeUntil>Date.now()&&(!song||pause)!==(!lastSong||lastPaused)){
      // With pause notifications disabled, update the visible wave in place.
      // Do not open a new island or reset its dismissal timer.
      port.postMessage({meterOnly:true,paused:!song||pause});
    }
    lastSong=song;lastPaused=pause;
    if(floating&&JSON.stringify(t)!==signature)show(true);
    signature=JSON.stringify(t);
  }
  const initialized=Promise.all([chrome.storage.local.get(settings),chrome.storage.session.get(['floating','focusTab','eqTab','eqError'])]).then(([prefs,s])=>{
    Object.assign(settings,prefs);ready=true;focusOn=Number.isInteger(s.focusTab);eqOn=Number.isInteger(s.eqTab);eqError=!!s.eqError;floating=!!s.floating;update(track);
    if(floating&&!track)show(true);
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='session'&&(changes.focusTab||changes.eqTab||changes.eqError)){
      if(changes.focusTab)focusOn=Number.isInteger(changes.focusTab.newValue);
      if(changes.eqTab)eqOn=Number.isInteger(changes.eqTab.newValue);
      if(changes.eqError)eqError=!!changes.eqError.newValue;
      if(floating)show(true);
    }
    if(area!=='local')return;
    if(changes.backgroundImage){
      sentTo=null;
      if(port)sendBackground(port);
    }
    let dirty=false;
    for(const key of Object.keys(settings))if(changes[key]){settings[key]=changes[key].newValue;dirty=true}
    if(!dirty)return;
    if(changes.islandBrowser)refreshWindow();
    syncPalette();
    if(floating)show(true);
    if(feedback&&!allowed(feedback.kind)){
      if(Date.now()<noticeUntil)port?.postMessage({hideIsland:true});
      noticeUntil=0;feedback=null;
    }else if(!settings.islandVolume&&noticeLevel!==null&&Date.now()<noticeUntil){
      port?.postMessage({hideIsland:true});noticeUntil=0;noticeLevel=null;
    }else if(settings.islandEnabled&&Date.now()<noticeUntil)show(false,previewing,noticeLevel,true);
    if(!settings.islandEnabled&&port)port.postMessage({hideIsland:true});
    if(!settings.islandEnabled&&!floating)close();
  });
  async function toggleFloating(){await initialized;toggle(!floating)}
  function animationEnabled(){
    const name=settings.theme===adaptive?'Туман':Pulse.old[settings.theme]||settings.theme;
    return settings.themeMotion[name]??settings.motion;
  }
  function beat(m){
    if(port&&(floating||noticeUntil>Date.now())&&(!track||track.tab===m.tab))
      port.postMessage({beat:true,bass:m.bass,hit:m.hit});
  }
  return {update,library,seek,signal,beat,animationEnabled,visible:()=>floating||noticeUntil>Date.now(),toggle,toggleFloating,refreshWindow,refreshPlayer:()=>{if(floating)show(true)},preview:()=>show(false,true),target:()=>track?.tab};
})();
function remoteCommand({command,position,key,bands,active}){
  if(command==='cutoff'){
    if(Number.isInteger(position)&&position>=200&&position<=6000&&position%50===0)
      return chrome.storage.local.set({cutoff:position});
    return;
  }
  if(command==='eq-bands'&&Array.isArray(bands)&&bands.length===8&&bands.every(v=>Number.isInteger(v)&&Math.abs(v)<=12)){
    return chrome.storage.local.set({eqBands:bands});
  }
  if(command==='eq-toggle'&&typeof active==='boolean')return toggleEQ(active);
  if(!['play_pause','prev_track','next_track','seek','add_track','volume'].includes(command))return;
  if(command==='seek'&&(!Number.isFinite(position)||position<0||position>86400))return;
  if(command==='volume'&&(!Number.isInteger(position)||position<0||position>100))return;
  enqueueCommand(command,position,windowsPlayer.target(),command==='add_track'&&typeof key==='string'?key:undefined);
}
let checkRevision=0,focusPending=false;
const audioTabs=['focusTab','eqTab','reactiveTab'];
// The preference survives browser restarts. A capture belongs to a single VK tab.
async function resumeBeat(senderTab){
  const {audioReactive}=await chrome.storage.local.get('audioReactive');
  if(!audioReactive)return false;
  const tab=windowsPlayer.target()??senderTab;
  if(!Number.isInteger(tab))return false;
  return filterTab(true,tab,'reactiveTab');
}
let meters=0;
chrome.runtime.onConnect?.addListener(port=>{
  if(port.name!=='visual-meter'||port.sender?.url?.split('#')[0]!==chrome.runtime.getURL('ui/popup.html'))return;
  meters++;syncFilter();
  port.onDisconnect.addListener(()=>{meters--;syncFilter()});
});
async function optionsFor(tab,focus,eq,reactive){
  const prefs=await chrome.storage.local.get({cutoff:800,eqBands:Array(8).fill(0)});
  return {target:'filter',reactive:!!reactive&&windowsPlayer.animationEnabled()&&(meters>0||windowsPlayer.visible()),tab,hz:prefs.cutoff,enabled:focus,bands:eq?prefs.eqBands:null};
}
async function syncFilter(){
  const rev=++checkRevision;
  const {focusTab,eqTab,reactiveTab}=await chrome.storage.session.get(audioTabs);
  const tab=eqTab??focusTab??reactiveTab;
  if(!Number.isInteger(tab))return;
  try{
    const options=await optionsFor(tab,tab===focusTab,tab===eqTab,tab===reactiveTab);
    if(rev!==checkRevision)return;
    const applied=await chrome.runtime.sendMessage({...options,adjust:true});
    if(rev===checkRevision&&applied&&options.enabled&&focusPending){
      focusPending=false;
      windowsPlayer.signal('focus');
    }
  }catch{}
}
function refreshWindows(){windowsPlayer.refreshWindow();syncFilter()}
chrome.windows.onFocusChanged.addListener(refreshWindows);
chrome.windows.onBoundsChanged.addListener(refreshWindows);
chrome.windows.onRemoved.addListener(refreshWindows);
chrome.tabs.onAttached.addListener(refreshWindows);
chrome.storage.onChanged.addListener((c,area)=>{if(area==='local'&&(c.cutoff||c.eqBands||c.theme||c.motion||c.themeMotion))syncFilter()});
chrome.runtime.onMessage.addListener((m,s)=>{
  if(m.type==='visual-beat'&&s.url===chrome.runtime.getURL('core/focus.html'))windowsPlayer.beat(m);
  if(m.type==='sync-filter'&&s.url===chrome.runtime.getURL('core/focus.html'))syncFilter();
});

let focusQueue=Promise.resolve();
function focusShortcut(tab,requested){
  focusQueue=focusQueue.then(async()=>{
    const {focusTab}=await chrome.storage.session.get('focusTab');
    const on=typeof requested==="boolean"?requested:!Number.isInteger(focusTab);
    if(on===Number.isInteger(focusTab))return true;
    let id=focusTab;
    if(on){
      const candidates=await chrome.tabs.query({active:true,url:chrome.runtime.getManifest().content_scripts[0].matches});
      const player=windowsPlayer.target();
      const selected=Number.isInteger(player)?candidates.find(t=>t.id===player):
        candidates.find(t=>t.audible)||candidates.find(t=>t.id===tab?.id)||candidates[0];
      id=selected?.id;
    }
    const ok=await filterTab(on,id);
    focusPending=ok&&on;
    if(focusPending)await syncFilter();
    else if(ok&&!on)await windowsPlayer.signal('focus-off');
    const title=ok?'Мягкий звук · '+(on?'включён':'выключен'):'Открой вкладку VK с музыкой и повтори сочетание';
    logPulse(title);
    await chrome.action.setTitle({title:'Rifflune · '+title});
    await chrome.storage.session.set({focusError:ok?'':title});return ok;
  }).catch(()=>{logPulse('Мягкий звук · ошибка переключения');return false});
  return focusQueue;
}
// Soft sound and the equalizer share one tab capture and one audio graph.
let filterQueue=Promise.resolve();
function filterTab(active,tab,kind='focusTab'){
  const task=filterQueue.then(()=>setFilter(active,tab,kind));
  filterQueue=task.catch(()=>false);
  return task;
}
async function toggleEQ(active){
  let tab=windowsPlayer.target();
  if(active&&!Number.isInteger(tab)){
    const list=await chrome.tabs.query({active:true,url:chrome.runtime.getManifest().content_scripts[0].matches});
    tab=(list.find(t=>t.audible)||list[0])?.id;
  }
  const ok=await filterTab(active,tab,'eqTab');
  await chrome.storage.session.set({eqError:!ok});
  if(!ok)windowsPlayer.refreshPlayer();
  return ok;
}
async function setFilter(active,tab,kind){
  const state=await chrome.storage.session.get(audioTabs);
  if(active&&kind==='reactiveTab'&&!(await chrome.storage.local.get('audioReactive')).audioReactive)return false;
  const current=state.eqTab??state.focusTab??state.reactiveTab;
  if(active&&(!Number.isInteger(tab)||(Number.isInteger(current)&&current!==tab)))return false;
  const offscreen=chrome.runtime.getURL('core/focus.html');
  const exists=async()=>!!(await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[offscreen]})).length;
  try{
    if(!active){
      if(kind==='both'&&current!==tab)return true;
      if(kind==='both'||kind==='focusTab')focusPending=false;
      for(const field of audioTabs)if(field===kind||kind==='both'){
        await chrome.storage.session.remove(field);delete state[field];
      }
      if(Number.isInteger(state.focusTab??state.eqTab??state.reactiveTab))await syncFilter();
      else if(await exists())await chrome.offscreen.closeDocument();
      return true;
    }
    if(current===tab&&await exists()){
      await chrome.storage.session.set({[kind]:tab});await syncFilter();return true;
    }
    const target=await chrome.tabs.get(tab);
    if(!target.active||!/^https:\/\/([\w-]+\.)*vk\.(ru|com)\//i.test(target.url||''))return false;
    if(!await exists())await chrome.offscreen.createDocument({
      url:offscreen,reasons:['USER_MEDIA'],justification:'Эквалайзер, Мягкий звук и визуализация звука вкладки VK'});
    const id=await chrome.tabCapture.getMediaStreamId({targetTabId:tab});
    const options=await optionsFor(tab,kind==='focusTab',kind==='eqTab',kind==='reactiveTab');
    if(!await chrome.runtime.sendMessage({...options,id}))throw Error();
    await chrome.storage.session.set({[kind]:tab,focusError:'',eqError:false});
    await syncFilter();return true;
  }catch{
    await chrome.offscreen.closeDocument().catch(()=>{});
    for(const k of audioTabs)await chrome.storage.session.remove(k);
    return false;
  }
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(s.url===chrome.runtime.getURL('core/focus.html')&&m.type==='filter-ended'){
    filterTab(false,m.tab,'both');return;
  }
  if(s.url?.split('#')[0]!==chrome.runtime.getURL('ui/popup.html'))return;
  if(m.type==='control'){
    if(m.command==='focus-toggle'){focusShortcut(s.tab,m.active).then(reply,()=>reply(false));return true}
    if(m.command==='eq-toggle'){toggleEQ(!!m.active).then(reply,()=>reply(false));return true}
    remoteCommand(m);
  }
  if(m.type==='floating')windowsPlayer.toggle(!!m.active);
  if(m.type==='preview-island')windowsPlayer.preview();
  if(m.type==='reactive'){
    const action=m.restore?resumeBeat(s.tab?.id):
      chrome.storage.local.set({audioReactive:!!m.active}).then(()=>m.active?
        resumeBeat(s.tab?.id):filterTab(false,null,'reactiveTab'));
    action.then(reply,()=>reply(false));return true;
  }
  if(m.type==='focus'){
    filterTab(m.active,windowsPlayer.target()??s.tab?.id).then(ok=>{
      focusPending=ok&&m.active;
      if(focusPending)syncFilter();
      else if(ok&&!m.active)windowsPlayer.signal('focus-off');
      reply(ok);
    },()=>reply(false));return true;
  }
});
function stopFocus(tab){
  chrome.storage.session.get(audioTabs).then(s=>{if((s.eqTab??s.focusTab??s.reactiveTab)===tab)filterTab(false,tab,'both')});
}
// Keep the tab's existing capture through VK navigation. Tear it down
// immediately on a known non-VK URL, a discarded tab, or a real stream end.
chrome.tabs.onUpdated.addListener((id,changes,tab)=>{
  const url=changes.url||tab?.url;
  if(changes.discarded||changes.status==='complete'&&!url||url&&!/^https:\/\/(?:[\w-]+\.)*vk\.(ru|com)\//i.test(url)){stopFocus(id);return}
  if(changes.status==='complete'&&url)syncFilter();
});
chrome.tabs.onRemoved.addListener(stopFocus);
