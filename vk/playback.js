// Обрабатываем только сообщения локального плеера.
(()=>{
  const key=Symbol.for('vk-pulse.playback');
  if(globalThis[key])return;
  const controller=new AbortController();
  const {signal}=controller;
  let playing=false,volume=0;
  let track=null,paused=false,previous=null;
  const timer=setInterval(()=>{if(live()&&playing&&track)send()},12000);
  function stop(){
    if(signal.aborted)return;
    controller.abort();
    clearInterval(timer);
    delete globalThis[key];
  }
  function live(){
    if(signal.aborted)return false;
    try{if(globalThis.chrome?.runtime?.id)return true}catch{}
    stop();
    return false;
  }
  function snapshot(){
    return {playing,volume,paused,track:playing?track:paused?previous:null};
  }
  async function send(){
    if(!live())return;
    try{await chrome.runtime.sendMessage({type:'music-state',...snapshot()})}
    catch(error){
      if(/extension context invalidated/i.test(error?.message)||!live())stop();
      // A transient worker restart is retried on the next state or heartbeat.
    }
  }
  if(!live())return;
  try{
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if(message.type==='get-music-state'&&live())reply(snapshot());
    });
  }catch(error){
    stop();
    if(!/extension context invalidated/i.test(error?.message))throw error;
    return;
  }
  globalThis[key]=true;
  document.addEventListener('vkpulse:track',e=>{
    if(typeof e.detail!=='string'||e.detail.length>16384)return;
    try{track=JSON.parse(e.detail)}catch{return}
    if(!track){previous=null;if(playing||paused)send();return}
    previous=track;
    if(track&&Number.isInteger(track.volume))volume=track.volume;
    if(playing&&track&&!Object.hasOwn(track,"position"))send();
    if(paused&&track&&Object.hasOwn(track,"position"))send();
  },{signal});
  function update(level){
    if(!Number.isInteger(level)||level< -2||level>100)return;
    const active=level>=0,next=active?level:level===-1?(previous?.volume??volume):0;
    const pause=level===-1&&!!previous;
    if(playing===active&&volume===next&&paused===pause)return;
    paused=pause;
    playing=active;volume=next;
    send();
  }
  document.addEventListener('vkpulse:state',e=>update(e.detail),{signal});
  window.addEventListener('pagehide',()=>update(-2),{signal});
  window.addEventListener('pageshow',()=>{
    if(live())document.dispatchEvent(new Event('vkpulse:request'));
  },{signal});
  document.dispatchEvent(new Event('vkpulse:request'));
})();
