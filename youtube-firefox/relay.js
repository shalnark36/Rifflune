// No URL, title, video ID or audio is forwarded to the native host.
const videos=new Set();
let host,retry;
function sync(){
  clearTimeout(retry);
  if(!videos.size){const old=host;host=null;old?.disconnect();return}
  if(host)return;
  const p=host=chrome.runtime.connectNative('ru.vkpulse.youtube');
  p.onDisconnect.addListener(()=>{
    void chrome.runtime.lastError;
    if(host===p){host=null;retry=setTimeout(sync,5000)}
  });
  p.postMessage({playing:true});
}
chrome.runtime.onConnect.addListener(p=>{
  if(p.name!=='youtube-playing'||p.sender.frameId!==0||!/^https:\/\/(www|m)\.youtube\.com\//.test(p.sender.url||''))return p.disconnect();
  videos.add(p);p.onDisconnect.addListener(()=>{videos.delete(p);sync()});
  sync();
});
