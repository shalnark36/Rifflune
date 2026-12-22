globalThis.pulsePlayer=async $=>{
  const pin=$('floatPlayer');
  const send=PulseContext.message;
  const render=PulseMotion.player($,send);
  const sound=PulseSound($,send);
  const prefs=await PulseContext.local.get({cutoff:800,eqBands:Array(8).fill(0),smartPause:false});
  const audio=await PulseContext.session.get(['focusTab','eqTab','eqError','youtubeActive','youtubeBridge']);
  sound({focusOn:Number.isInteger(audio.focusTab),cutoff:prefs.cutoff,eqBands:prefs.eqBands,eqOn:Number.isInteger(audio.eqTab),eqError:!!audio.eqError});
  const smart=$('smartPause'),status=$('smartStatus');
  function showSmart(){
    status.hidden=!smart.checked;
    PulseLang.label(status,audio.youtubeActive?'YouTube воспроизводит видео':audio.youtubeBridge?'Ожидание YouTube · модуль Windows подключён':'Ожидание YouTube в Chrome');
  }
  smart.checked=prefs.smartPause;
  showSmart();
  smart.onchange=async()=>{
    try{
      if(smart.checked&&!await PulseContext.call(()=>chrome.permissions.request({origins:['https://www.youtube.com/*','https://m.youtube.com/*']})))throw Error();
      await PulseContext.local.set({smartPause:smart.checked});showSmart();
    }catch{
      smart.checked=false;status.hidden=false;
      PulseLang.label(status,'Нужен доступ к YouTube. Открой настройки расширения и разреши доступ.');
    }
  };
  const setPinned=value=>pin.setAttribute('aria-pressed',String(!!value));
  pin.onclick=()=>send({type:'floating',active:pin.getAttribute('aria-pressed')!=='true'});
  $('islandTest').onclick=()=>send({type:'preview-island'});
  const state=await PulseContext.session.get(['floating','focusError']);
  function showError(text){sound({focusError:text||''})}
  showError(state.focusError);
  setPinned(state.floating);
  PulseContext.watch((c,area)=>{
    if(area==='local'&&c.cutoff)sound({cutoff:c.cutoff.newValue??800});
    if(area==='local'&&c.eqBands)sound({eqBands:c.eqBands.newValue});
    if(area==='local'&&c.smartPause){smart.checked=!!c.smartPause.newValue;showSmart()}
    if(area!=='session')return;
    if(c.focusTab)sound({focusOn:Number.isInteger(c.focusTab.newValue)});
    if(c.eqTab)sound({eqOn:Number.isInteger(c.eqTab.newValue)});
    if(c.eqError)sound({eqError:!!c.eqError.newValue});
    if(c.youtubeBridge||c.youtubeActive){
      for(const field of ['youtubeBridge','youtubeActive'])if(c[field])audio[field]=c[field].newValue;
      showSmart();
    }
    if(c.focusError)showError(c.focusError.newValue);
    if(c.floating)setPinned(c.floating.newValue);
  });
  return t=>{render(t);sound(t)};
};
