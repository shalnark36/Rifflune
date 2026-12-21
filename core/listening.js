// Одна активная вкладка. Промежутки сна компьютера не входят в статистику.
const listening=(()=>{
  let current=null,key='',last=0,entry;
  let queue=Promise.resolve(),version=0;
  const options={statsEnabled:true};
  let failed=false;
  const ready=chrome.storage.local.get(options).then(p=>Object.assign(options,p));
  const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  async function record(t,now,rev){
    await ready;
    const id=t?JSON.stringify([t.artist,t.title]):'';
    const live=t&&!t.paused;
    if(rev!==version)return;
    if(!options.statsEnabled){entry=null;last=0;key='';return}
    const elapsed=last&&now-last<65000?Math.max(0,now-last):0;
    const changed=live&&(id!==key||!entry||(!last&&now-entry.seen>30*60*1000));
    // Pause/resume also changes start. Only count a replay near the beginning.
    const loop=live&&last&&entry&&entry.id===id&&t.start&&entry.start&&t.duration>0&&
      t.start-entry.start>=t.duration-2&&entry.ms+elapsed>=t.duration*850&&now/1000-t.start<15;
    last=live?now:0;
    if(!elapsed&&!changed&&!loop)return;
    const d=new Date(now),date=day(d);
    const storeKey='day:'+date;
    const start=now-elapsed;
    const keys=[storeKey];
    const prior='day:'+day(new Date(start));
    if(prior!==storeKey)keys.push(prior);
    if(changed||loop)keys.push('recentTracks');
    const data=await chrome.storage.local.get(keys);
    if(rev!==version)return;
    const write={};
    const bucket=k=>write[k]??=data[k]||{hours:Array(24).fill(0),songs:{}};
    const row=(i,k=storeKey)=>bucket(k).songs[i]??={plays:0,ms:0,skips:0};
    if(entry&&elapsed){
      // A heartbeat can straddle an hour or midnight. Use wall time, not track position.
      for(let pos=start;pos<now;){
        const part=new Date(pos),k='day:'+day(part);
        const next=Math.min(now,pos+3600000-part.getMinutes()*60000-part.getSeconds()*1000-part.getMilliseconds());
        bucket(k).hours[part.getHours()]+=next-pos;
        row(entry.id,k).ms+=next-pos;
        pos=next;
      }
      entry.ms+=elapsed;entry.seen=now;
    }
    if(changed||loop){
      if(entry&&changed&&entry.ms<30000&&entry.ms<entry.duration*500&&now-entry.seen<4500)row(entry.id).skips++;
      entry={id,ms:0,start:t.start,duration:t.duration,seen:now};key=id;
      row(id).plays++;
      write.recentTracks=[{title:t.title,artist:t.artist,time:now},...(data.recentTracks||[])].slice(0,100);
    }
    if(Object.keys(write).some(k=>k.startsWith('day:')&&!data[k])){
        const cutoff=new Date(d);cutoff.setDate(d.getDate()-366);
        const keys=chrome.storage.local.getKeys?await chrome.storage.local.getKeys():Object.keys(await chrome.storage.local.get(null));
        const expired=keys.filter(k=>k.startsWith('day:')&&k<'day:'+day(cutoff));
        if(expired.length)await chrome.storage.local.remove(expired);
    }
    if(rev!==version)return;
    await chrome.storage.local.set(write);
    if(failed){failed=false;await chrome.storage.session.remove('statsError')}
  }
  function update(t){
    windowsPlayer.update(t);
    const stamp=JSON.stringify(t);
    if(current===null||stamp!==JSON.stringify(current)){
      current=t?{...t}:null;
      chrome.storage.session.set({nowTrack:t});
    }
    const now=Date.now();
    const rev=version,sample=t?{...t}:null;
    queue=queue.then(()=>{if(rev===version)return record(sample,now,rev)}).catch(()=>{
      failed=true;entry=null;last=0;key='';
      return chrome.storage.session.set({statsError:true});
    });
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    for(const k of Object.keys(options))if(changes[k])options[k]=changes[k].newValue;
    if(changes.statsEnabled){version++;last=0;entry=null;key='';update(current)}
  });
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(m.type!=='stats-reset'||s.url?.split('#')[0]!==chrome.runtime.getURL('ui/popup.html'))return;
    version++;
    queue=queue.then(async()=>{
      last=0;entry=null;key='';
      const keys=Object.keys(await chrome.storage.local.get(null));
      await chrome.storage.local.remove(keys.filter(k=>k.startsWith('day:')||k==='recentTracks'));
      await chrome.storage.session.remove('statsError');
      reply(true);
    }).catch(()=>reply(false));
    return true;
  });
  return {update};
})();
