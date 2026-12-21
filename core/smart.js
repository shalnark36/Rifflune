// An automatic resume is allowed only for a pause made here, on the same VK tab and song.
const smart=(()=>{
  const matches=['https://www.youtube.com/*','https://m.youtube.com/*'];
  const sources=new Set();
  let on=false,other=false,port,retry,lease,busy=false,scheduled,rev=0;
  let overridden=false,hadVideo=false;
  const active=()=>on&&(other||sources.size>0);
  function schedule(ms=40){
    clearTimeout(scheduled);
    scheduled=setTimeout(run,ms);
  }
  async function run(){
    if(busy)return;
    const video=active();
    if(video!==hadVideo){
      overridden=false;hadVideo=video;
      chrome.storage.session.set({youtubeActive:video});
    }
    const t=lease&&presence.track(lease.tab);
    if(lease&&(!t||t.key!==lease.key||(!t.paused&&musicTabs.has(t.tab)&&Date.now()-lease.time>900))){
      lease=null;overridden=video;
    }
    if(!video){
      const prev=lease;
      if(!prev)return;
      if(!t?.paused&&Date.now()-prev.time<900){schedule(200);return}
      lease=null;
      if(!t?.paused||musicTabs.size)return;
      busy=true;
      try{await enqueueCommand('smart_resume',undefined,t.tab,t.key)}
      finally{busy=false;if(active())schedule()}
      return;
    }
    if(overridden||lease)return;
    const song=presence.track(windowsPlayer.target());
    if(!song||song.paused||!musicTabs.has(song.tab))return;
    busy=true;
    try{
      const changed=await enqueueCommand('smart_pause',undefined,song.tab,song.key);
      if(changed&&!overridden)lease={key:song.key,tab:song.tab,time:Date.now()};
      else overridden=true;
    }finally{busy=false;schedule(180)}
  }
  function manual(){if(active()||lease){overridden=true;lease=null}}
  function attach(){
    if(!on||port)return;
    const p=port=chrome.runtime.connectNative('ru.vkpulse.youtube');
    p.onMessage.addListener(m=>{
      if(port!==p||typeof m.playing!=='boolean')return;
      other=m.playing;chrome.storage.session.set({youtubeBridge:true});schedule();
    });
    p.onDisconnect.addListener(()=>{
      void chrome.runtime.lastError;
      if(port!==p)return;
      port=null;other=false;schedule(500);
      chrome.storage.session.set({youtubeBridge:false});
      retry=setTimeout(attach,30000);
    });
    p.postMessage({listen:true});
  }
  chrome.runtime.onConnect.addListener(p=>{
    if(p.name!=='youtube-playing')return;
    if(p.sender.frameId!==0||!/^https:\/\/(www|m)\.youtube\.com\//.test(p.sender.url||''))return p.disconnect();
    sources.add(p);
    p.onDisconnect.addListener(()=>{sources.delete(p);schedule(300)});
    schedule();
  });
  async function configure(){
    const token=++rev;
    const {smartPause}=await chrome.storage.local.get({smartPause:false});
    const allowed=smartPause&&await chrome.permissions.contains({origins:matches});
    if(token!==rev)return;
    on=!!allowed;
    clearTimeout(retry);
    if(!on){
      const old=port;port=null;old?.disconnect();other=false;
      chrome.storage.session.set({youtubeActive:false,youtubeBridge:false});
      if(smartPause)chrome.storage.local.set({smartPause:false});
    }else attach();
    schedule();
    const id='pulse-youtube';
    const list=await chrome.scripting.getRegisteredContentScripts({ids:[id]});
    if(token!==rev)return;
    if(!on){if(list.length)await chrome.scripting.unregisterContentScripts({ids:[id]});return}
    const js=['youtube/watch.js'];
    if(!list.length)await chrome.scripting.registerContentScripts([{id,matches,js,runAt:'document_start'}]);
    for(const tab of await chrome.tabs.query({url:matches})){
      if(on&&!tab.discarded)chrome.scripting.executeScript({target:{tabId:tab.id},files:js}).catch(()=>{});
    }
  }
  function reload(){configure().catch(()=>logPulse('YouTube · проверь доступ к сайту'))}
  chrome.storage.onChanged.addListener((c,area)=>{if(area==='local'&&c.smartPause)reload()});
  chrome.permissions.onRemoved.addListener(reload);
  reload();
  return {manual,update(){if(on||lease)schedule()}};
})();
