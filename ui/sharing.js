globalThis.installSharing=($,sessionKey)=>{
  const panel=$('shareBox'),field=$('shareKey'),action=$('shareAction'),status=$('shareStatus');
  const label=PulseLang.label;
  let pending=false,revision=0,reset;
  const exp=$('exportPrefs'),imp=$('importPrefs'),caption=exp.lastChild;
  imp.onclick=()=>{
    if(pending)return;
    ++revision;
    panel.hidden=!panel.hidden;
    imp.setAttribute('aria-expanded',String(!panel.hidden));
    field.value='';action.disabled=true;
    label(action,'Применить');label(status,'');
    if(panel.hidden)return;
    field.focus({preventScroll:true});
    requestAnimationFrame(()=>{
      const list=$('settingsList');
      list.scrollTop+=Math.max(0,panel.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom+10);
    });
  };
  exp.onclick=async()=>{
    if(pending)return;
    const rev=++revision;
    panel.hidden=true;imp.setAttribute('aria-expanded','false');
    clearTimeout(reset);
    try{
      const data=await chrome.storage.local.get({...RiffProfiles.defaults,smartPause:false,
        uiMotion:!matchMedia('(prefers-reduced-motion: reduce)').matches});
      if(rev!==revision)return;
      const key=RiffProfiles.encode(data);
      try{await navigator.clipboard.writeText(key)}
      catch{
        const temp=document.createElement('textarea');
        temp.style.cssText='position:fixed;left:-9999px;opacity:0';
        temp.value=key;document.body.append(temp);
        try{temp.select();if(!document.execCommand('copy'))throw Error()}finally{temp.remove()}
      }
      label(caption,'Скопировано');
    }catch{label(caption,'Не удалось скопировать')}
    reset=setTimeout(()=>label(caption,'Экспорт'),1800);
  };
  field.oninput=()=>{
    action.disabled=true;
    if(!field.value.trim()){label(status,'');return}
    try{
      RiffProfiles.decode(field.value);
      label(status,'');
      action.disabled=false;
    }catch{label(status,'Ключ повреждён или версия не поддерживается.')}
  };
  action.onclick=async()=>{
    if(pending||panel.hidden)return;
    let data;
    try{data=RiffProfiles.decode(field.value)}catch{field.oninput();return}
    pending=true;action.disabled=true;field.readOnly=true;
    $('importPrefs').disabled=$('exportPrefs').disabled=true;
    let saved=false;
    try{
      const skipped=data.smartPause&&!await chrome.permissions.contains(RiffProfiles.youtube);
      if(skipped)delete data.smartPause;
      await chrome.storage.local.set(data);
      saved=true;
      label(status,skipped?'Готово. Для умной паузы дай доступ к YouTube в настройках.':'Настройки применены');
      await new Promise(resolve=>setTimeout(resolve,skipped?2200:550));
      // The embedded panel consumes its one-time session key on each load.
      if(sessionKey)await chrome.storage.session.set({[sessionKey]:Date.now()});
      location.reload();
    }catch{
      label(status,saved?'Настройки сохранены. Открой панель заново.':'Ошибка сохранения. Попробуй ещё раз.');
      field.readOnly=false;pending=action.disabled=false;
      $('importPrefs').disabled=$('exportPrefs').disabled=false;
    }
  };
};
