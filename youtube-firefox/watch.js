// Isolated world. A connected port means that the main YouTube video is playing.
(()=>{
  if(globalThis.vkPulseWatch){globalThis.vkPulseWatch();return}
  let port,timer,away=false;
  const live=new WeakSet();
  function active(){
    if(away||!/^\/(?:watch|shorts\/|live\/|embed\/)/.test(location.pathname))return false;
    return [...document.querySelectorAll('video.html5-main-video,#movie_player video,ytm-player video')].some(v=>
      !v.paused&&!v.ended&&!v.error&&(live.has(v)||v.readyState>=2)&&!v.closest('[hidden],[aria-hidden=true]'));
  }
  function stop(){
    clearTimeout(timer);
    const old=port;port=null;old?.disconnect();
  }
  function check(){
    clearTimeout(timer);
    if(!chrome.runtime?.id)return stop();
    if(!active()){if(port)timer=setTimeout(()=>{if(!active())stop()},220);return}
    if(port)return;
    const c=port=chrome.runtime.connect({name:'youtube-playing'});
    c.onDisconnect.addListener(()=>{
      void chrome.runtime.lastError;
      if(c===port){port=null;if(active()&&chrome.runtime?.id)timer=setTimeout(check,1800)}
    });
  }
  globalThis.vkPulseWatch=check;
  for(const name of ['playing','pause','ended','error','emptied','yt-navigate-finish','yt-page-data-updated','visibilitychange']){
    document.addEventListener(name,e=>{
      if(e.target instanceof HTMLVideoElement){
        if(name==='playing')live.add(e.target);else live.delete(e.target);
      }
      check();
    },true);
  }
  window.addEventListener('pagehide',()=>{away=true;stop()});
  window.addEventListener('pageshow',()=>{away=false;check()});
  if(chrome.runtime.getManifest().name==='Rifflune'){
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area==='local'&&changes.smartPause){away=!changes.smartPause.newValue;if(away)stop();else check()}
    });
  }
  setInterval(()=>{if(port)check()},3000);
  check();
})();
