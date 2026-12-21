(async()=>{
  const key=Symbol.for('vk-pulse.ad-style');
  if(globalThis[key])return;
  const style=document.querySelector('style[data-vkpulse-style]')||document.createElement('style');
  style.setAttribute('data-vkpulse-style','');
  style.textContent = `
  #ads_left, #ads_left_empty, .ads_left, .trg-b-banner-block, .ads_ad_box,
  .audio_subscribe_promo, .audio_promo, .ads_ad_wrap, .ads_ad_box2,
  [data-testid="ads_banner"], [data-testid="ad_banner"], [data-ad-slot],
  [class*="AudioAdBanner"], [class*="MusicAdBanner"], .feed_row:has(.ads_mark),
  iframe[src*="//ad.mail.ru/"], iframe[src*="//adman.mail.ru/"]{display:none!important}`;
  function configure(enabled) {
    if (enabled) (document.head || document.documentElement).append(style);
    else style.remove();
    document.documentElement.toggleAttribute('data-vkpulse-block',enabled);
  }
  try{
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area==='local'&&changes.blockAds)configure(changes.blockAds.newValue!==false);
    });
    globalThis[key]=true;
    const {blockAds}=await chrome.storage.local.get({blockAds:true});
    if(chrome.runtime?.id)configure(blockAds);
  }catch(error){
    if(!/extension context invalidated/i.test(error?.message))throw error;
  }
})();
