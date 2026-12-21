// VK может воспроизводить треки через Audio, не вставленный в DOM.
(() => {
  const key = Symbol.for('vk-pulse.media');
  if (window[key]) return;
  const state = window[key] = {};
  let lastTrack='',previousStart=0,previousKey='';
  const library=window[Symbol.for('vk-pulse.library')];
  let artOwner='',lastSources=new Set(),inherited=new Set(),lastAlbum='';
  const normalize=value=>library.decode(value).trim().toLowerCase();
  const urlsOf=entries=>[...new Set(entries.flatMap(item=>typeof item==='string'?item.split(/,\s*(?=(?:https:)?\/\/)/i).reverse():[])
    .map(url=>url.trim().replace(/^\/\//,'https://').replace(/&amp;/g,'&'))
    .filter(url=>/^https:\/\//i.test(url)&&url.length<=1800&&!/\/(?:audio|music|album|cover)[_-](?:placeholder|default|empty)(?:[._?/-]|$)/i.test(url)))];
  function artwork(key,a,meta,title,artist){
    const album=normalize(a?.album?.id||a?.album?.title||a?.album?.name||'');
    const thumb=a?.album?.thumb||a?.thumb;
    const primary=urlsOf([a?.coverUrl,a?.cover_url,a?.cover?.url,a?.[14],thumb?.photo_600,thumb?.photo_300,thumb?.photo_270,thumb?.photo_135]);
    const matched=normalize(meta?.title)===normalize(title)&&(!artist||!meta?.artist||normalize(meta.artist)===normalize(artist));
    const session=matched?urlsOf([...(meta.artwork||[])].reverse().map(v=>v.src)):[];
    if(artOwner!==key){
      inherited=album&&album===lastAlbum?new Set():lastSources;
      artOwner=key;lastSources=new Set();lastAlbum=album;
    }
    // A media session can retain the previous image after updating the title.
    // An explicit artwork field on the new VK track is authoritative, including
    // shared covers on consecutive tracks of an album.
    const empty=a&&((Array.isArray(a)&&14 in a&&!a[14])||
      Object.hasOwn(a,'coverUrl')&&!a.coverUrl||Object.hasOwn(a,'cover_url')&&!a.cover_url);
    const candidates=primary.length?primary:empty?[]:session.filter(src=>!inherited.has(src));
    for(const src of [...primary,...session])lastSources.add(src);
    return candidates.slice(0,5);
  }
  // VK can play a stream from a fresh audio element after a seek. In that
  // case currentTime counts from the new segment and VK knows the offset.
  let sample=null,lastPosition=0;
  function playbackPosition(p,audio,duration,key){
    const read=method=>{
      try{
        const value=p?.[method]?.();
        return value==null||value===''?NaN:Number(value);
      }catch{return NaN}
    };
    const valid=v=>Number.isFinite(v)&&v>=0&&(!duration||v<=duration+.5);
    const progress=read('getCurrentProgress');
    const seconds=read('getCurrentTime');
    const api=progress>=0&&progress<=1&&duration>0?progress*duration:
      valid(seconds)?seconds:progress>1&&valid(progress)?progress:NaN;
    const media=audio?.currentTime;
    const now=Date.now()/1000;
    if(sample?.key!==key)sample=null;
    if(!sample||now-sample.at>=.55){
      const delta=sample?now-sample.at:0;
      const advancing=sample&&api>sample.api&&Math.abs(api-sample.api-delta)<.65;
      const moved=sample&&Math.abs(media-sample.media)>.35;
      const trust=!!(advancing||sample?.trust&&(!moved||api!==sample.api));
      sample={at:now,api,media,key,trust};
    }
    if(!valid(media))return api;
    if(!audio.seeking&&valid(api)&&api>0&&Math.abs(media-api)>1.5&&
       (sample.trust||media===0&&previousStart))return api;
    return media;
  }
  function metadata(audio){
    const current=library.current();
    const {p,a,id:fullId,title,artist}=current;
    const m=navigator.mediaSession?.metadata;
    const decode=value=>library.decode(value).slice(0,128);
    if(!title)return null;
    const key=[fullId,title,artist].join('|');
    const covers=artwork(key,a,m,title,artist);
    const length=[a?.duration,a?.[5],audio?.duration].map(Number).find(n=>n>0&&n<=86400);
    const duration=Math.round(length||0);
    const pos=playbackPosition(p,audio,duration,key);
    const now=Date.now()/1000;
    let start=Number.isFinite(pos)?Math.round((now-pos)*1000)/1000:0;
    const same=previousKey===key;
    if(same&&previousStart&&!audio?.paused&&!audio?.seeking&&
       (!start||Math.abs(start-previousStart)<.45||pos===0&&now<previousStart+duration))start=previousStart;
    lastPosition=Number.isFinite(pos)?pos:same?lastPosition:0;
    previousStart=start;previousKey=key;
    const album=decode(a?.album?.title||a?.album?.name||'');
    const artistId=a?.main_artists?.[0]?.domain||a?.main_artists?.[0]?.id||a?.artists?.[0]?.domain||'';
    let added=null;
    try{added=library.inspect(current).value}catch{}
    return {title,artist,added,album,artistId:String(artistId).slice(0,90),fullId,cover:covers[0]||'',covers,duration,start};
  }
  let lastState,endedKey,switchUntil=0;
  function report(force=false){
    let audio=state.media;
    let active=false,reported,playerMuted=false,playerVolume,level=Math.pow(audio?.volume??1,1/2.2);
    try{
      const snapshot=audio&&library.current();
      const p=snapshot?.p||window.ap;
      reported=typeof p?.isPlaying==='function'?p.isPlaying():p?.isPlaying;
      if(audio?.ended&&reported===true&&snapshot?.key&&endedKey&&snapshot.key!==endedKey)audio=null;
      active=audio ? (!audio.paused && !audio.ended && audio.readyState>=2) : reported===true;
      const vkLevel=typeof p?.getVolume==='function'?p.getVolume():p?._userVolume;
      const mute=typeof p?.isMuted==='function'?p.isMuted():p?.isMuted;
      playerVolume=[vkLevel,p?._userVolume,p?.volume].find(Number.isFinite);
      if(Number.isFinite(playerVolume))level=Math.pow(Math.max(0,playerVolume),1/2.2);
      playerMuted=!!mute||p?._muted===true||p?.muted===true;
    }catch{active=!!audio && !audio.paused && !audio.ended}
    const slider=document.querySelector('.top_audio_player_volume [aria-valuenow],.audio_page_player_volume [aria-valuenow],[role="slider"][aria-label*="громк" i],input[type=range][aria-label*="громк" i]');
    let shown=slider&&Number(slider.getAttribute('aria-valuenow')??slider.value)/Number(slider.getAttribute('aria-valuemax')||slider.max||100);
    if(!slider&&audio){
      const fill=document.querySelector('.top_audio_player_volume .slider_amount,.audio_page_player_volume .slider_amount');
      if(fill?.style.width.endsWith('%'))shown=parseFloat(fill.style.width)/100;
    }
    const paused=audio?.paused&&!audio.ended;
    // VK can ramp the media element to silence on pause. Its gain is not
    // necessarily the user's setting. Explicit zero and mute still win.
    if(Number.isFinite(shown)&&shown>=0&&shown<=1)level=shown;
    if(playerMuted||audio?.muted||(!paused&&audio?.volume===0))level=0;
    level=Math.round(Math.min(1,Math.max(0,level))*100);
    const now=Date.now();
    const requested=state.requested;
    if(paused){
      state.wasPaused=true;
      state.resume=null;
    }else if(active&&state.wasPaused){
      state.wasPaused=false;
      if(state.lastLevel>0&&!state.explicitZero){
        // VK ramps the output on resume. Keep the last slider value until
        // gain recovers, but always read back a real mute after the ramp.
        state.resume={level:state.lastLevel,until:now+460};
        clearTimeout(state.resumeTimer);
        state.resumeTimer=setTimeout(()=>{if(state.media===audio)report()},475);
      }
    }
    if(requested&&now<requested.until)level=requested.level;
    else if(active&&state.resume){
      if(now<state.resume.until&&level<state.resume.level&&!state.explicitZero)level=state.resume.level;
      else state.resume=null;
    }
    else if(paused&&level===0&&!state.explicitZero&&!playerMuted){
      // A paused VK element may also be temporarily muted during its fade.
      // Keep zero for a genuine user mute made before pausing.
      if(audio.volume===0||playerVolume===0||audio.muted){
        level=state.lastLevel??0;
      }
    }
    if(level>0)state.explicitZero=false;
    if(active&&level>state.lastLevel)state.fadeAt=0;
    if(active&&level<state.lastLevel&&!audio?.muted&&!playerMuted&&(!state.fadeAt||Date.now()-state.fadeAt>600)){
      state.beforeFade=state.lastLevel;state.fadeAt=Date.now();
    }
    if(active||paused)state.lastLevel=level;
    let track=null;
    if(active||audio?.paused&&!audio.ended)try{
      track=metadata(audio);
      if(track)track.volume=level;
      if(track&&!active){
        track.position=lastPosition;track.start=0;
        if(Date.now()<switchUntil||reported===true||audio.readyState<2||audio.seeking)track.loading=true;
      }
    }catch{}
    const serialized=JSON.stringify(track);
    if(force||serialized!==lastTrack){
      lastTrack=serialized;
      document.dispatchEvent(new CustomEvent('vkpulse:track',{detail:serialized}));
    }
    const status=active?level:audio?.paused&&!audio.ended&&!audio.error?-1:-2;
    if(!force&&lastState===status)return;
    lastState=status;
    document.dispatchEvent(new CustomEvent('vkpulse:state',{detail:status}));
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest?.('button,[role=button],[aria-label],[title]');
    const label=button?.getAttribute('aria-label')||button?.title||'';
    if(e.target.closest?.('.top_audio_player_next,.top_audio_player_prev,.audio_page_player_next,.audio_page_player_prev,[data-testid="audio_player_prev"],[data-testid="audio_player_next"]')||
       /следующий трек|предыдущий трек|next track|previous track/i.test(label))switchUntil=Date.now()+1400;
    if(e.target.closest?.('button,[role=button],a,[tabindex]')?.querySelector('.vkuiIcon--add_24,.vkuiIcon--done_outline_24')){
      setTimeout(()=>report(),90);setTimeout(()=>report(),420);
    }
  },true);
  const watched=new WeakSet();
  function track(audio){
    if(!(audio instanceof HTMLAudioElement) || (Number.isFinite(audio.duration)&&audio.duration<=15&&!window.ap))return;
    if(state.media&&state.media!==audio&&!state.media.paused&&!state.media.ended&&audio.muted)return;
    if(state.media!==audio){
      // A replacement media element can be used to resume the same track.
      let same=false;
      if(state.wasPaused&&previousKey)try{
        const item=library.current();
        same=previousKey===[item.id,item.title,item.artist].join('|');
      }catch{}
      if(!same){state.wasPaused=false;state.lastLevel=state.requested=undefined;state.explicitZero=false}
      state.resume=null;state.fadeAt=0;
    }
    state.media=audio;endedKey=null;
    for(const delay of [100,350])setTimeout(()=>{if(state.media===audio)report()},delay);
    if(!watched.has(audio)){
      watched.add(audio);
      for(const name of ['pause','ended','emptied','error','playing','volumechange','seeked','loadedmetadata']){
        audio.addEventListener(name,()=>{
          if(state.media!==audio)return;
          if(name==='pause'&&!audio.volume&&state.beforeFade>0&&!state.explicitZero&&Date.now()-state.fadeAt<600){
            state.lastLevel=state.beforeFade;
          }
          if(name==='ended'){endedKey=previousKey.split('|')[0]||library.current().key;state.wasPaused=false;state.resume=null}
          if(name==='playing'){endedKey=null;switchUntil=0}
          if(name==='seeked'||name==='playing'||name==='pause')previousStart=0;
          if(name==='seeked')sample=null;
          if(name==='volumechange'&&!audio.paused&&audio.volume===0&&!audio.muted&&!state.explicitZero){
            // Let the accompanying pause event settle before reporting zero.
            clearTimeout(state.fadeTimer);
            state.fadeTimer=setTimeout(()=>report(),110);
            return;
          }
          report();
        });
      }
    }
    report();
  }
  document.addEventListener('playing',event=>track(event.target),true);
  document.addEventListener('vkpulse:request',()=>report(true));
  document.addEventListener('visibilitychange',()=>report());
  document.addEventListener('vkpulse:refresh',()=>report());
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(...args) {
    if (this instanceof HTMLAudioElement) {
      watch();
      this.addEventListener('playing', () => {
        track(this);
      }, {once:true});
    }
    return Reflect.apply(play,this,args);
  };

  const enabled = () => document.documentElement?.hasAttribute('data-vkpulse-block');
  const hooked = new WeakSet();
  function skip(ad) {
    if (!enabled()) return;
    try { Promise.resolve(ad.skip()).catch(()=>{}); } catch {}
  }
  function watch() {
    if (!enabled()) return;
    try {
      const player = window.ap || (document.querySelector('.top_audio_player,.audio_page_player,[data-testid="audio_player"]') && window.getAudioPlayer?.());
      const ad = player?.ads?._adman;
      if (!ad || typeof ad.skip !== 'function' || hooked.has(ad)) return;
      const start = ad.start;
      if (typeof start === 'function') {
        ad.start = function(...args) {
          const result = Reflect.apply(start,this,args);
          if (enabled()) setTimeout(()=>skip(this),100);
          return result;
        };
        hooked.add(ad);
      }
      if (player.ads.isPlaying?.() || ad.isPlaying?.() || ad.started === true) skip(ad);
    } catch {}
  }
  setInterval(()=>{watch();report()},750);
  document.addEventListener('play',watch,true);
})();
