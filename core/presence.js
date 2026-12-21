// Сведения о текущем воспроизведении остаются в памяти до включения Rich Presence.
const presence=(()=>{
  const tracks=new Map(),history=[];
  let enabled=false,id='',status='',revision=0,serial=0,attempt=0;
  let port,pending,accepted='',sendAt=0,desired=null,phase=0;
  let expires,pumpTimer,watchdog,retry,linger,refresh,probeTimer,probe=false;
  const interval=1500;
  let secondsClient=false;
  // Discord displays absolute instants on other devices. The browser and the
  // local player must keep using the PC clock, even when it runs fast or slow.
  let correction=0,nextCheck=0,clockJob=null,baseline=null;
  async function clockSample(){
    const before=Date.now();
    const response=await fetch('https://vk.ru/robots.txt?vkp='+crypto.randomUUID(),{
      method:'HEAD',credentials:'omit',cache:'no-store',redirect:'error',
      referrerPolicy:'no-referrer',signal:AbortSignal.timeout(2400)
    });
    const after=Date.now(),stamp=Date.parse(response.headers.get('Date'));
    // HTTP Date has one-second resolution and also exists on error responses.
    if(!Number.isFinite(stamp)||Number(response.headers.get('Age'))>0||
      after<before||after-before>1800)throw Error('clock');
    const diff=stamp+500-(before+after)/2;
    if(Math.abs(diff)>86400000)throw Error('clock');
    return diff;
  }
  function checkClock(){
    if(typeof fetch!=='function'||typeof performance==='undefined')return;
    const now=Date.now(),origin=now-performance.now();
    if(baseline!==null&&Math.abs(origin-baseline)>1800){
      correction=0;nextCheck=0;sendAt=0;
    }
    baseline=origin;
    if(clockJob||now<nextCheck)return;
    nextCheck=now+300000;
    clockJob=(async()=>{
      const a=await clockSample();
      const b=await clockSample();
      if(Math.abs(a-b)>1300||Math.abs(Date.now()-performance.now()-origin)>1500)return;
      const offset=(a+b)/2;
      correction=Math.abs(offset)<1500?0:Math.round(offset/1000)*1000;
      nextCheck=Date.now()+1800000;
    })().catch(()=>{}).finally(()=>{
      clockJob=null;
      if(enabled&&desired)sync();
    });
  }
  const prefs={rpcId:'',rpcEnabled:false,rpcListening:true,rpcTimer:true,rpcCover:true,rpcText:'',rpcTitle:'',rpcCustom:null,rpcImage:'',rpcPause:false};
  function show(value,note=''){
    if(status===value&&!note)return;
    status=value;
    history.unshift(new Date().toLocaleTimeString('ru-RU')+'  '+value+' '+note);
    history.length=Math.min(12,history.length);
    chrome.storage.session.set({rpcStatus:value,rpcHistory:history.slice()});
  }
  function close(){
    clearTimeout(watchdog);clearTimeout(pumpTimer);clearTimeout(refresh);
    clearTimeout(linger);clearTimeout(retry);
    linger=retry=null;
    const old=port;
    port=null;pending=null;accepted='';sendAt=0;
    if(old){
      // Ask the host to clear before disconnecting. Chrome may terminate
      // native hosts without letting them read EOF.
      try{
        old.postMessage({id,clear:true});
        setTimeout(()=>old.disconnect(),350);
      }catch{old.disconnect()}
    }
  }
  function failed(reason,note=''){
    close();
    if(!desired){sync();return;}
    const wait=Math.min(30,2**Math.min(5,++attempt));
    show(reason,(note?note+' · ':'')+'повтор через '+wait+' с');
    retry=setTimeout(()=>{retry=null;pump()},wait*1000);
  }
  // Limit text without splitting surrogate pairs. Never truncate a URL.
  function field(raw,limit=128){
    const text=raw.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,limit).replace(/[\ud800-\udbff]$/,'').trimEnd();
    return text.length===1?text+' ♪':text;
  }
  function imageKey(src){
    if(!src||src.length>512)return '';
    if(/^[\w.-]{1,128}$/.test(src))return src;
    try{
      const u=new URL(src);
      if(u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=512)return u.href;
    }catch{}
    return '';
  }
  function build(track){
    const personal=prefs.rpcCustom??!!prefs.rpcText;
    const format=value=>personal?value.trim().replace(/\{(artist|title|album)\}/g,(_,k)=>track[k]||'').trim():'';
    const title=format(prefs.rpcTitle)||track.title;
    const artist=format(prefs.rpcText)||track.artist||'VK Музыка';
    const base={type:prefs.rpcListening?2:0,details:field(title,track.paused?110:128)+(track.paused?' · На паузе':''),
      state:field(artist)};
    const timed={...base};
    if(prefs.rpcTimer&&!track.paused&&track.start&&track.duration){
      // VK keeps playback in seconds. Discord's activity bar uses Unix ms.
      const start=Math.round(track.start*1000),end=start+track.duration*1000;
      if(start<=Date.now()&&end>Date.now())timed.timestamps={start:start+correction,end:end+correction};
    }
    // Never strip a CDN signature or relay private artwork to another host.
    const sources=personal&&prefs.rpcImage?[prefs.rpcImage]:track.covers;
    const images=prefs.rpcCover?[...new Set(sources.map(imageKey).filter(Boolean))]
      .sort((a,b)=>Number(a.length>256)-Number(b.length>256)).slice(0,2):[];
    const variants=[];
    const add=card=>{
      if(!variants.some(v=>JSON.stringify(v)===JSON.stringify(card)))variants.push(card);
    };
    const cards=images.map(large_image=>({...timed,assets:{large_image}}));
    // Try the same art with a seconds-only client before losing artwork or time.
    for(const card of [...cards,timed]){
      if(!card.timestamps){add(card);continue}
      const {start,end}=card.timestamps;
      const seconds={...card,timestamps:{start:Math.floor(start/1000),end:Math.floor(end/1000)}};
      if(secondsClient){add(seconds);add(card)}
      else{add(card);add(seconds)}
    }
    if(images.length)add({...base,assets:{large_image:images[0]}});
    add(base);
    return {key:JSON.stringify([track.key,track.paused,base,images,!!timed.timestamps]),base,variants};
  }
  function downgrade(sent,reason,note){
    if(!probe&&!sent.test&&desired&&sent.song===desired.key&&sent.phase+1<desired.variants.length){
      phase=sent.phase+1;
      show(reason,note+' · вариант '+(phase+1));
      close();pump();
    }else if(desired&&sent.song!==desired.key){close();pump()}
    else failed(reason,note);
  }
  function connect(){
    let p;
    try{p=chrome.runtime.connectNative('ru.vkpulse.discord')}catch{failed('missing');return}
    port=p;
    show('connecting','попытка '+(attempt+1));
    p.onDisconnect.addListener(()=>{
      const error=chrome.runtime.lastError?.message||'';
      if(port===p)failed(/not found|forbidden|failed to start/i.test(error)?'missing':'offline',error.slice(0,130));
    });
    p.onMessage.addListener(m=>{
      if(port!==p||!pending||(m.request!=null&&m.request!==pending.request))return;
      const sent=pending;
      if(m.status==='live'){
        clearTimeout(watchdog);
        pending=null;accepted=sent.key;attempt=0;
        const kind=sent.test?'Test 60s':sent.art?'Cover'+(m.art===true?' ✓':m.art===false?' missing':''):sent.timed?'Timer':'Text';
        const label=sent.type===2?'Listening':'Playing';
        const echo=Number.isInteger(m.echoType)&&m.echoType!==sent.type?' → '+m.echoType:'';
        const endpoint=Number.isInteger(m.channel)?' · IPC '+m.channel:'';
        const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
        const offset=sent.correction?' · clock '+(sent.correction>0?'+':'')+sent.correction/1000+' s':'';
        const clock=sent.timed?' · '+fmt(Math.max(0,(Date.now()+sent.correction-sent.start)/1000))+'/'+fmt(sent.length)+
          ' · '+(sent.ms?'ms':'s')+(m.timer==='ok'?' ✓':m.timer?' '+m.timer:''):'';
        const note=label+echo+' · '+kind+clock+offset+' · '+(m.checked?'RPC match':'RPC ACK')+endpoint+' · '+(Date.now()-sent.at)+' ms';
        if(desired&&sent.song===desired.key){
          if(!probe&&!sent.test&&phase===sent.phase&&sent.timed){
            if(m.timer==='ok')secondsClient=!sent.ms;
            const wrongUnit=sent.ms?m.timer==='scaled':m.timer==='short';
            if(wrongUnit&&phase%2===0){
              secondsClient=sent.ms;
              phase++;show('connecting',note+' · повтор');pump();return;
            }
          }
          if(sent.art&&m.art===false&&!probe&&phase===sent.phase){
            const next=desired.variants.findIndex((v,i)=>i>phase&&v.assets?.large_image!==sent.art);
            if(next>=0){phase=next;show('rejected',note);pump();return}
          }
          show(sent.test?'testing':sent.art?'live':sent.timed?'timer':'reduced',note);
        }
        // Refresh independently of VK's playback events, including long pauses.
        clearTimeout(refresh);
        refresh=setTimeout(()=>{accepted='';pump()},60000);
        pump();
      }else if(['rejected','offline','timeout'].includes(m.status)){
        const note=(m.stage||'RPC')+(m.code?' · код '+m.code:'');
        if(m.stage!=='handshake'&&(m.status==='rejected'||m.status==='timeout'))downgrade(sent,m.status,note);
        else failed(m.status,note);
      }
    });
  }
  // Only one SET_ACTIVITY in flight. Updates replace the queued card, never
  // its acknowledgement. Album changes and seeks use the newest snapshot.
  function pump(){
    clearTimeout(pumpTimer);
    if(!enabled||!desired||pending||retry||clockJob&&!probe&&!port&&desired.variants[0]?.timestamps)return;
    const activity=probe?desired.base:desired.variants[phase]||desired.base;
    const key=JSON.stringify(activity);
    if(accepted===key)return;
    const delay=sendAt-Date.now();
    if(delay>0){pumpTimer=setTimeout(pump,delay);return}
    if(!port)connect();
    if(!port)return;
    const request=++serial;
    const unit=activity.timestamps?.start>1e11?1:1000;
    pending={request,key,correction:activity.timestamps?correction:0,start:activity.timestamps?.start*unit,
      length:(activity.timestamps?.end-activity.timestamps?.start)*unit/1000,song:desired.key,phase,test:probe,art:activity.assets?.large_image,timed:!!activity.timestamps,ms:activity.timestamps?.start>1e11,type:activity.type,at:Date.now()};
    sendAt=pending.at+interval;
    watchdog=setTimeout(()=>{
      if(pending?.request!==request)return;
      downgrade(pending,'timeout','нет подтверждения RPC');
    },12500);
    try{port.postMessage({id,activity,request})}catch{failed('offline')}
  }
  function setProbe(value){
    clearTimeout(probeTimer);
    probe=value;
    chrome.storage.session.set({rpcProbe:probe});
    if(probe){
      accepted='';
      probeTimer=setTimeout(()=>setProbe(false),60000);
    }
    else {phase=0;accepted=''}
    pump();
  }
  function sync(){
    const track=[...tracks.values()].sort((a,b)=>Number(musicTabs.has(b.tab))-Number(musicTabs.has(a.tab))||
      (musicTabs.get(b.tab)||0)-(musicTabs.get(a.tab)||0))[0]||null;
    listening.update(track);
    clearTimeout(expires);
    if(!enabled)return;
    const end=track&&!track.paused&&track.start&&track.duration?(track.start+track.duration+2)*1000:0;
    if(!track||track.paused&&!prefs.rpcPause||end&&end<=Date.now()){
      desired=null;
      const idle=()=>{
        close();attempt=0;phase=0;
        if(probe)setProbe(false);
        show(track?.paused?'paused':musicTabs.size?'metadata':'idle');
      };
      if(!port)idle();
      else if(!linger)linger=setTimeout(idle,650);
      return;
    }
    clearTimeout(linger);linger=null;
    if(end)expires=setTimeout(sync,end-Date.now());
    if(prefs.rpcTimer&&!probe&&!track.paused&&track.duration&&track.start)checkClock();
    const next=build(track);
    if(next.key!==desired?.key||desired.correction!==correction)phase=0;
    else if(phase&&desired.variants[phase]?.timestamps&&next.variants[phase]?.timestamps){
      // A seek rebuilds the variants. Keep the negotiated time unit.
      const wasMs=desired.variants[phase].timestamps.start>1e11;
      if(wasMs!==(next.variants[phase].timestamps.start>1e11))phase^=1;
    }
    next.correction=correction;
    desired=next;
    pump();
  }
  const saved=new Map();
  function remember(key,value){
    if(typeof value==='boolean'){
      saved.delete(key);saved.set(key,value);
      if(saved.size>256)saved.delete(saved.keys().next().value);
    }
    return saved.get(key)??null;
  }
  function confirm(tab,key,added){
    const t=tracks.get(tab);
    if(!t||!key||key!==t.key)return;
    remember(key,added);
    for(const item of tracks.values())if(item.key===key)item.added=added;
    sync();
  }
  function update(tab,data,paused){
    const clean=x=>typeof x==='string'?Array.from(x.replace(/[\x00-\x1f]/g,' ').trim()).slice(0,120).join(''):'';
    const title=clean(data?.title);
    if((!musicTabs.has(tab)&&!paused)||!title)tracks.delete(tab);
    else{
      const artist=clean(data.artist),album=clean(data.album);
      const artistId=/^[\w.-]{1,90}$/.test(data.artistId||'')&&!/^\.+$/.test(data.artistId)?data.artistId:'';
      const fullId=/^-?\d{1,15}_\d{1,15}$/.test(data.fullId)?data.fullId:'';
      const covers=[];
      for(const src of (Array.isArray(data.covers)?data.covers.slice(0,5):[data.cover]))try{
        const u=new URL(src);
        if(u.protocol==='https:' && !u.username && !u.password && !u.port &&
           /(^|\.)(userapi\.com|vkuseraudio\.net|vkuserphoto\.ru|vk-cdn\.net|vkuseraudio\.ru|vkusercdn\.ru)$/i.test(u.hostname)
           && u.href.length<=1800 && !/token|access_key/i.test(u.search))covers.push(u.href);
      }catch{}
      const now=Date.now()/1000;
      const start=Number.isFinite(data.start)&&data.start<=now+1&&data.start>now-86400?Math.min(data.start,now):0;
      const duration=Number.isInteger(data.duration)&&data.duration>0&&data.duration<=86400?data.duration:0;
      const key=fullId||JSON.stringify([title,artist]);
      const foregroundCopy=[...tracks.values()].some(t=>t.key===key&&t.tab!==tab&&musicTabs.has(t.tab));
      const added=remember(key,paused&&foregroundCopy?null:data.added);
      for(const item of tracks.values())if(item.key===key)item.added=added;
      tracks.set(tab,{tab,key,added,volume:Number.isInteger(data.volume)?Math.max(0,Math.min(100,data.volume)):null,position:Math.max(0,Math.min(duration,Number(data.position)||0)),title,artist,fullId,cover:covers[0]||"",covers,start,duration,artistId,album,paused:!!paused});
    }
    sync();
  }
  async function configure(){
    const seq=++revision;
    const settings=await chrome.storage.local.get(prefs);
    if(seq!==revision)return;
    close();desired=null;phase=0;attempt=0;setProbe(false);
    Object.assign(prefs,settings);id=prefs.rpcId;
    enabled=prefs.rpcEnabled===true&&/^\d{17,20}$/.test(id);
    show(enabled?'idle':'off');
    sync();
    if(enabled)await resumeIcons();
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!Object.keys(prefs).some(k=>changes[k]))return;
    if(changes.rpcEnabled||changes.rpcId||changes.rpcListening||!enabled){configure();return}
    phase=0;
    // Preserve the live Discord connection when just editing the card.
    for(const k of Object.keys(prefs))if(changes[k])prefs[k]=changes[k].newValue??(k==='rpcCustom'?null:'');
    sync();
  });
  chrome.runtime.onMessage.addListener((m,sender)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(m.type==='rpc-retry')configure();
    if(m.type==='rpc-probe'&&enabled&&desired&&sender.url?.split('#')[0]===chrome.runtime.getURL('ui/popup.html'))setProbe(!probe);
  });
  return {update,configure,confirm,track:tab=>tracks.get(tab),key:tab=>tracks.get(tab)?.key};
})();
