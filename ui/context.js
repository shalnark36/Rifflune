// Chrome can invalidate a page between any two calls, including before a Promise exists.
globalThis.PulseContext=(()=>{
  let expired=false;
  function expire(){
    if(expired)return;
    expired=true;
    document.documentElement.inert=true;
    document.documentElement.hidden=true;
    if(top===window){
      window.close();
      return;
    }
    const key=location.hash.slice(1);
    if(/^[a-f0-9-]{36}$/.test(key))parent?.postMessage({key,event:'invalidate'},'*');
  }
  function live(){
    if(expired)return false;
    try{if(globalThis.chrome?.runtime?.id)return true}catch{}
    expire();
    return false;
  }
  function invalid(error){
    if(/extension context invalidated/i.test(error?.message||String(error))){
      expire();
      return true;
    }
    return !live();
  }
  function sync(fn,fallback){
    if(!live())return fallback;
    try{return fn()}catch(error){
      if(!invalid(error))throw error;
      return fallback;
    }
  }
  async function call(fn,fallback){
    try{return await sync(fn,fallback)}catch(error){
      if(!invalid(error))throw error;
      return fallback;
    }
  }
  // Logging must be safe even if it is invoked by window.onerror itself.
  function message(data){
    return call(()=>chrome.runtime.sendMessage(data),false).catch(()=>false);
  }
  function storage(area){
    return {
      get:keys=>call(()=>chrome.storage[area].get(keys),
        keys&&typeof keys==='object'&&!Array.isArray(keys)?{...keys}:{}),
      set:values=>call(()=>chrome.storage[area].set(values)),
      remove:keys=>call(()=>chrome.storage[area].remove(keys))
    };
  }
  function watch(listener){
    sync(()=>chrome.storage.onChanged.addListener((changes,area)=>{
      if(live())listener(changes,area);
    }));
  }
  window.addEventListener('focus',live);
  document.addEventListener('visibilitychange',live);
  return {get expired(){return expired},live,invalid,sync,call,message,watch,
    local:storage('local'),session:storage('session')};
})();
